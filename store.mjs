import { quoteCurrencies } from './quote-currencies.mjs';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, createHash } from 'node:crypto';

export const token = () => randomBytes(32).toString('hex');
export const digest = value => createHash('sha256').update(value).digest('hex');
function field(value, limit = 1000) {
  if (typeof value !== 'string' || !value.trim() || value.length > limit) throw Error('Invalid field');
  return value.trim();
}
function quoteCents(data) {
  if (!Object.hasOwn(data, 'price')) {
    if (/^\d{1,9}$/.test(data.cents)) return Number(data.cents);
    throw Error('Invalid price in cents');
  }
  const match = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(data.price);
  if (!match || Object.hasOwn(data, 'cents')) throw Error('Invalid quote price');
  return Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0'));
}
export function openStore(file) {
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS engagements(id INTEGER PRIMARY KEY,title TEXT NOT NULL,scope TEXT NOT NULL,client TEXT NOT NULL UNIQUE,accepted TEXT);
    CREATE TABLE IF NOT EXISTS requests(id INTEGER PRIMARY KEY,engagement INTEGER NOT NULL REFERENCES engagements,text TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'requested',cents INTEGER);
    CREATE TABLE IF NOT EXISTS request_replies(
      id INTEGER PRIMARY KEY, request INTEGER NOT NULL REFERENCES requests(id),
      actor TEXT NOT NULL CHECK(actor IN ('owner','client')), body TEXT NOT NULL,
      created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE INDEX IF NOT EXISTS replies_by_request ON request_replies(request,id);
    CREATE TABLE IF NOT EXISTS quote_currencies(request INTEGER PRIMARY KEY REFERENCES requests(id), currency TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS quote_deliverables(request INTEGER PRIMARY KEY REFERENCES requests(id), description TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS quote_approvals(request INTEGER PRIMARY KEY REFERENCES requests(id), approved_at TEXT NOT NULL);
    CREATE TRIGGER IF NOT EXISTS record_quote_approval AFTER UPDATE OF status ON requests
    WHEN OLD.status='quoted' AND NEW.status='approved' BEGIN
      INSERT INTO quote_approvals VALUES(NEW.id,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
    END;
    CREATE TABLE IF NOT EXISTS quote_dates(request INTEGER PRIMARY KEY REFERENCES requests(id), delivery_date TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS notes(id INTEGER PRIMARY KEY,engagement INTEGER NOT NULL REFERENCES engagements,kind TEXT NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL,created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS history(id INTEGER PRIMARY KEY,engagement INTEGER NOT NULL REFERENCES engagements,actor TEXT NOT NULL,action TEXT NOT NULL,created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);`);
  // Older databases have no per-request dates. Begin recording on the next real transition.
  db.exec(`CREATE TABLE IF NOT EXISTS request_activity (
      request INTEGER PRIMARY KEY REFERENCES requests(id), changed_at TEXT NOT NULL
    );
    CREATE TRIGGER IF NOT EXISTS record_request_creation AFTER INSERT ON requests BEGIN
      INSERT INTO request_activity VALUES(NEW.id,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
    END;
    CREATE TRIGGER IF NOT EXISTS record_request_transition AFTER UPDATE OF status ON requests
    WHEN NEW.status <> OLD.status BEGIN
      INSERT INTO request_activity VALUES(NEW.id,strftime('%Y-%m-%dT%H:%M:%fZ','now'))
      ON CONFLICT(request) DO UPDATE SET changed_at=excluded.changed_at;
    END;`);
  function reportInput(id) {
    if (!db.prepare('SELECT id FROM engagements WHERE id=?').get(id)) throw Error('Unknown engagement');
    const requests = db.prepare(`SELECT r.id, r.text AS description,
      CASE r.status WHEN 'delivered' THEN 'completed' ELSE r.status END AS status,
      a.changed_at AS updatedAt
      FROM requests r LEFT JOIN request_activity a ON a.request=r.id
      WHERE r.engagement=? ORDER BY r.id`).all(id);
    return {version:1, engagements:[{id,requests}]};
  }
  function create(data) {
    const key = token();
    const id = db.prepare('INSERT INTO engagements(title,scope,client) VALUES(?,?,?)')
      .run(field(data.title,160),field(data.scope,12000),digest(key)).lastInsertRowid;
    return {id:Number(id),key};
  }
  function replaceClientKey(id) {
    const key=token();
    db.exec('BEGIN IMMEDIATE');
    try {
      const result=db.prepare('UPDATE engagements SET client=? WHERE id=?').run(digest(key),id);
      if(result.changes!==1) throw Error('Unknown engagement');
      db.prepare("INSERT INTO history(engagement,actor,action) VALUES(?,'owner','replace client key')").run(id);
      db.exec('COMMIT');
      return key;
    } catch(error) {db.exec('ROLLBACK');throw error;}
  }
  function list() {return db.prepare('SELECT id,title,scope,accepted FROM engagements ORDER BY id').all();}
  function ownerRequests() {
    return db.prepare(`SELECT r.id, r.engagement, r.text, r.status, e.title
      FROM requests r JOIN engagements e ON e.id = r.engagement
      WHERE r.status IN ('requested', 'approved', 'in progress')
      ORDER BY r.id`).all();
  }
  function load(id) {
    const engagement = db.prepare('SELECT id,title,scope,accepted FROM engagements WHERE id=?').get(id);
    if (!engagement) throw Error('Unknown engagement');
    const requests = db.prepare(`SELECT r.*, a.changed_at AS updatedAt, approval.approved_at AS approvedAt, q.delivery_date AS quotedDeliveryDate, d.description AS quotedDeliverable,
      CASE WHEN r.cents IS NOT NULL THEN COALESCE(c.currency,'USD') END AS currency
      FROM requests r LEFT JOIN request_activity a ON a.request=r.id
      LEFT JOIN quote_currencies c ON c.request=r.id
      LEFT JOIN quote_deliverables d ON d.request=r.id
      LEFT JOIN quote_approvals approval ON approval.request=r.id
      LEFT JOIN quote_dates q ON q.request=r.id
      WHERE r.engagement=? ORDER BY r.id`).all(id);
    const byRequest=new Map(requests.map(request=>{
      request.replies=[];
      return [request.id,request.replies];
    }));
    const replies=db.prepare(`SELECT m.request,m.actor,m.body,m.created FROM requests r
      JOIN request_replies m ON m.request=r.id WHERE r.engagement=? ORDER BY m.id`).all(id);
    for(const reply of replies) byRequest.get(reply.request).push(reply);
    return {...engagement,requests,...Object.fromEntries(['notes','history'].map(table =>
      [table,db.prepare('SELECT * FROM '+table+' WHERE engagement=? ORDER BY id').all(id)]))};
  }
  function exportEngagements() {
    // All engagement, request, note and history records must describe the same snapshot.
    db.exec('BEGIN');
    try {
      const engagements = list().map(({id}) => load(id));
      db.exec('COMMIT');
      return {version:1, engagements};
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  function apply(id,actor,action,data) {
    db.exec('BEGIN IMMEDIATE');
    try {
      let result;
      if (action==='accept' && actor==='client')
        result=db.prepare('UPDATE engagements SET accepted=CURRENT_TIMESTAMP WHERE id=? AND accepted IS NULL').run(id);
      else if(action==='request' && actor==='client')
        result=db.prepare('INSERT INTO requests(engagement,text) VALUES(?,?)').run(id,field(data.text));
      else if(action==='reply' && ['owner','client'].includes(actor))
        result=db.prepare(`INSERT INTO request_replies(request,actor,body)
          SELECT id,?,? FROM requests WHERE id=? AND engagement=?`).run(actor,field(data.body,4000),data.request,id);
      else if(['document','report'].includes(action) && actor==='owner')
        result=db.prepare('INSERT INTO notes(engagement,kind,title,body) VALUES(?,?,?,?)').run(id,action,field(data.title,160),field(data.body,16000));
      else {
        const transitions={quote:['owner','requested','quoted'],approve:['client','quoted','approved'],start:['owner','approved','in progress'],deliver:['owner','in progress','delivered']};
        const transition=Object.hasOwn(transitions,action) && transitions[action];
        if (!transition || transition[0]!==actor) throw Error('Action unavailable');
        result=db.prepare('UPDATE requests SET status=?,cents=COALESCE(?,cents) WHERE id=? AND engagement=? AND status=?')
          .run(transition[2],action==='quote'?quoteCents(data):null,data.request,id,transition[1]);
      }
      if(result.changes!==1) throw Error('Action unavailable');
      if(action==='quote' && Object.hasOwn(data,'currency')) {
        if (!quoteCurrencies.includes(data.currency)) throw Error('Unsupported quote currency');
        db.prepare('INSERT INTO quote_currencies(request,currency) VALUES(?,?)').run(data.request,data.currency);
      }
      if(action==='quote' && data.deliverable?.trim()) {
        db.prepare('INSERT INTO quote_deliverables(request,description) VALUES(?,?)')
          .run(data.request,field(data.deliverable,2000));
      }
      if(action==='quote' && data.deliveryDate) {
        const date = data.deliveryDate;
        const instant = Date.parse(date+'T00:00:00Z');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(instant) ||
            new Date(instant).toISOString().slice(0,10)!==date) throw Error('Invalid delivery date');
        db.prepare('INSERT INTO quote_dates(request,delivery_date) VALUES(?,?)').run(data.request,date);
      }
      db.prepare('INSERT INTO history(engagement,actor,action) VALUES(?,?,?)').run(id,actor,action);
      db.exec('COMMIT');
      if (action==='request') return Number(result.lastInsertRowid);
      if (['reply','quote','approve','start','deliver'].includes(action)) return Number(data.request);
    } catch(error) {db.exec('ROLLBACK');throw error;}
  }
  return {db,create,replaceClientKey,list,ownerRequests,load,apply,reportInput,exportEngagements,client:key=>db.prepare('SELECT id FROM engagements WHERE client=?').get(digest(key))?.id};
}
