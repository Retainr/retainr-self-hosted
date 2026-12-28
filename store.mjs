import { DatabaseSync } from 'node:sqlite';
import { randomBytes, createHash } from 'node:crypto';

export const token = () => randomBytes(32).toString('hex');
export const digest = value => createHash('sha256').update(value).digest('hex');
function field(value, limit = 1000) {
  if (typeof value !== 'string' || !value.trim() || value.length > limit) throw Error('Invalid field');
  return value.trim();
}
export function openStore(file) {
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS engagements(id INTEGER PRIMARY KEY,title TEXT NOT NULL,scope TEXT NOT NULL,client TEXT NOT NULL UNIQUE,accepted TEXT);
    CREATE TABLE IF NOT EXISTS requests(id INTEGER PRIMARY KEY,engagement INTEGER NOT NULL REFERENCES engagements,text TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'requested',cents INTEGER);
    CREATE TABLE IF NOT EXISTS notes(id INTEGER PRIMARY KEY,engagement INTEGER NOT NULL REFERENCES engagements,kind TEXT NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL,created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS history(id INTEGER PRIMARY KEY,engagement INTEGER NOT NULL REFERENCES engagements,actor TEXT NOT NULL,action TEXT NOT NULL,created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);`);
  function create(data) {
    const key = token();
    const id = db.prepare('INSERT INTO engagements(title,scope,client) VALUES(?,?,?)')
      .run(field(data.title,160),field(data.scope,12000),digest(key)).lastInsertRowid;
    return {id:Number(id),key};
  }
  function list() {return db.prepare('SELECT id,title,scope,accepted FROM engagements ORDER BY id').all();}
  function load(id) {
    const engagement = db.prepare('SELECT id,title,scope,accepted FROM engagements WHERE id=?').get(id);
    if (!engagement) throw Error('Unknown engagement');
    return {...engagement,...Object.fromEntries(['requests','notes','history'].map(table =>
      [table,db.prepare('SELECT * FROM '+table+' WHERE engagement=? ORDER BY id').all(id)]))};
  }
  function apply(id,actor,action,data) {
    db.exec('BEGIN IMMEDIATE');
    try {
      let result;
      if (action==='accept' && actor==='client')
        result=db.prepare('UPDATE engagements SET accepted=CURRENT_TIMESTAMP WHERE id=? AND accepted IS NULL').run(id);
      else if(action==='request' && actor==='client')
        result=db.prepare('INSERT INTO requests(engagement,text) VALUES(?,?)').run(id,field(data.text));
      else if(['document','report'].includes(action) && actor==='owner')
        result=db.prepare('INSERT INTO notes(engagement,kind,title,body) VALUES(?,?,?,?)').run(id,action,field(data.title,160),field(data.body,16000));
      else {
        const transitions={quote:['owner','requested','quoted'],approve:['client','quoted','approved'],start:['owner','approved','in progress'],deliver:['owner','in progress','delivered']};
        const transition=Object.hasOwn(transitions,action) && transitions[action];
        if (!transition || transition[0]!==actor) throw Error('Action unavailable');
        if(action==='quote' && !/^\d{1,9}$/.test(data.cents)) throw Error('Enter a USD price in cents');
        result=db.prepare('UPDATE requests SET status=?,cents=COALESCE(?,cents) WHERE id=? AND engagement=? AND status=?')
          .run(transition[2],action==='quote'?Number(data.cents):null,data.request,id,transition[1]);
      }
      if(result.changes!==1) throw Error('Action unavailable');
      db.prepare('INSERT INTO history(engagement,actor,action) VALUES(?,?,?)').run(id,actor,action);
      db.exec('COMMIT');
    } catch(error) {db.exec('ROLLBACK');throw error;}
  }
  return {db,create,list,load,apply,client:key=>db.prepare('SELECT id FROM engagements WHERE client=?').get(digest(key))?.id};
}
