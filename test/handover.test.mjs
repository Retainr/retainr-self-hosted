import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { initialize,server } from '../app.mjs';
test('two private engagements, quotes, delivery and recovery',async t=>{
 const root=mkdtempSync(join(tmpdir(),'retainr-')), dir=join(root,'state');
 t.after(()=>rmSync(root,{force:true,recursive:true}));
 const ctx=initialize(dir),origin='http://localhost:8184',app=server(ctx,origin);
 await new Promise(r=>app.listen(0,'127.0.0.1',r));
 t.after(async()=>{await new Promise(r=>app.close(r));ctx.store.db.close();});
 const base='http://127.0.0.1:'+app.address().port;
 const post=(path,data,cookie='',source=origin)=>fetch(base+path,{method:'POST',redirect:'manual',headers:{origin:source,cookie},body:new URLSearchParams(data)});
 const login=async(key)=>(await post('/login',{key})).headers.get('set-cookie').split(';')[0];
 const owner=await login(`  ${ctx.owner}\n`);
 const readPage=async(path,cookie)=>(await fetch(base+path,{headers:{cookie}})).text();
 assert.match(await readPage('/',owner),/Start with one website/);
 const create=async(title)=>(await (await post('/create',{title,scope:'One hour per month'},owner)).text()).match(/<pre>([0-9a-f]{64})</)[1];
 const clientKey=await create('First'),client=await login(clientKey),other=await login(await create('Second'));
 assert.equal((await post('/e/1/request',{text:'Update footer'},other)).status,404);
 assert.equal((await post('/e/1/request',{text:'Update footer'},client,'https://other.example')).status,403);
 let approvedAt;
 for(const [action,data,key] of [['accept',{},client],['request',{text:'Update footer'},client],['quote',{request:1,price:'49.01',currency:'NZD',deliverable:'One <footer> link only.',deliveryDate:'2027-02-28'},owner],['approve',{request:1},client],['start',{request:1},owner],['deliver',{request:1},owner],['document',{title:'Handover',body:'Restore instructions'},owner],['report',{title:'December',body:'Footer delivered · Request #1 & pending request #29'},owner]]) {
   const response=await post('/e/1/'+action,data,key);
   assert.equal(response.status,303,action);
   assert.equal(response.headers.get('location'),(data.request || action==='request') ? '/e/1#request-1' : '/e/1');
   if(action==='quote'){
     assert.equal(ctx.store.load(1).requests[0].approvedAt,null);
     const before=ctx.store.reportInput(1);
     const reply=(path,request,body,cookie)=>post(path,{request,body},cookie);
     assert.equal((await reply('/e/1/reply',1,'Is the <footer> included?',client)).status,303);
     assert.equal((await reply('/e/1/reply',1,'Yes, both pages.',owner)).status,303);
     assert.equal((await reply('/e/2/reply',1,'Wrong request',other)).status,400);
     assert.equal((await reply('/e/1/reply',1,'Wrong portal',other)).status,404);
     assert.deepEqual(ctx.store.reportInput(1),before);
     const page=await readPage('/e/1',client);
     assert.match(page,/One &lt;footer&gt; link only/);
     assert.doesNotMatch(await readPage('/e/2',other),/link only/);
     assert.ok(page.includes('<nav aria-labelledby="quotes-to-review">'));
     assert.ok(page.includes('<a href="#request-1">Request #1 · Update footer</a>'));
     for(const [path,cookie] of [['/e/1',owner],['/e/2',other]]) {
       assert.doesNotMatch(await readPage(path,cookie),/Quotes to review/);
     }
     assert.match(page,/NZD 49\.01/);
     assert.match(page,/Quoted delivery date: 2027-02-28/);
     assert.match(page,/Is the &lt;footer&gt; included/);
     assert.match(page,/Yes, both pages/);
     assert.doesNotMatch(await readPage('/e/2',other),/Yes, both pages/);
   }
   if(action==='approve'){
     assert.doesNotMatch(await readPage('/e/1',client),/Quotes to review/);
     const request=ctx.store.load(1).requests[0];
     approvedAt=request.approvedAt;
     assert.match(approvedAt,/Z$/);
     assert.equal(approvedAt,request.updatedAt);
     assert.equal((await post('/e/1/approve',{request:1},client)).status,400);
   }
   const inbox=await readPage('/',owner);
   const label={request:'Prepare quote',approve:'Start approved work',start:'Review work in progress'}[action];
   if(label){
     assert.ok(inbox.includes(label+' · Update footer'));
     assert.match(inbox,/href="\/e\/1#request-1"/);
     assert.match(await readPage('/e/1',owner),/id="request-1"/);
   } else {
     assert.doesNotMatch(inbox,/Update footer/);
   }
 }
 const reportPage=await readPage('/e/1',client);
 for(const cookie of [owner,client]) assert.ok((await readPage('/e/1',cookie)).includes('Quote approved on <time datetime="'+approvedAt+'">'));
 assert.doesNotMatch(await readPage('/e/2',other),/Quote approved on/);
 assert.match(reportPage,/<h3>Request #1<\/h3>/);
 assert.match(reportPage,/Footer delivered · <a href="#request-1">Request #1<\/a> &amp; pending request #29/);
 assert.equal((await post('/e/2/report',{title:'Review',body:'See Request #1'},owner)).status,303);
 const otherPage=await readPage('/e/2',other);
 assert.match(otherPage,/<pre>See Request #1<\/pre>/);
 assert.doesNotMatch(otherPage,/href="#request-1"/);
 assert.doesNotMatch(await readPage('/',other),/Update footer|Your next actions/);
 assert.equal((await fetch(base+'/e/1/evidence',{headers:{cookie:client}})).status,404);
 const evidence=await (await fetch(base+'/e/1/evidence',{headers:{cookie:owner}})).json();
 const [record]=evidence.engagements[0].requests;
 assert.equal(record.status,'completed');
 assert.equal(record.description,'Update footer');
 assert.match(record.updatedAt,/Z$/);
 assert.deepEqual(Object.keys(evidence.engagements[0]),['id','requests']);
 const blueprint=await (await fetch(base+'/e/1/blueprint',{headers:{cookie:owner}})).json();
 assert.deepEqual(blueprint,{version:1,title:'First',scope:'One hour per month'});
 assert.equal((await post('/import',{blueprint:JSON.stringify(blueprint)},owner)).status,201);
 assert.equal((await fetch(base+'/e/1/blueprint',{headers:{cookie:client}})).status,404);
 assert.equal((await fetch(base+'/export',{headers:{cookie:client}})).status,404);
 assert.equal((await post('/e/1/deliver',{request:1},client)).status,400);
 const exported=await (await fetch(base+'/export',{headers:{cookie:owner}})).json();
 assert.equal(exported.engagements[0].requests[0].quotedDeliveryDate,'2027-02-28');
 assert.equal(exported.engagements[0].requests[0].quotedDeliverable,'One <footer> link only.');
 assert.equal(exported.engagements[0].requests[0].currency,'NZD');
 assert.equal(exported.engagements[0].requests[0].cents,4901);
 assert.equal(exported.engagements[0].requests[0].approvedAt,approvedAt);
 assert.deepEqual(exported.engagements[0].requests[0].replies.map(r=>r.actor),['client','owner']);
 assert.equal(exported.engagements[0].requests[0].status,'delivered');
 assert.equal(exported.engagements[0].requests[0].updatedAt,record.updatedAt);
 assert.equal(JSON.stringify(exported).includes(clientKey),false);
 // Pre-activity-tracking installations have requests with no known transition date.
 ctx.store.db.prepare('DELETE FROM request_activity WHERE request=?').run(record.id);
 ctx.store.db.prepare('DELETE FROM quote_approvals WHERE request=?').run(record.id);
 assert.doesNotMatch(await readPage('/e/1',client),/Quote approved on/);
 const legacyExport=await (await fetch(base+'/export',{headers:{cookie:owner}})).json();
 assert.equal(legacyExport.engagements[0].requests[0].updatedAt,null);
 const replacement=await post('/e/1/rekey',{},owner);
 const invitation=await replacement.text();
 assert.ok(invitation.includes('<code>'+origin+'/</code>'));
 assert.match(invitation,/separate private browser window/);
 const nextKey=invitation.match(/<pre>([0-9a-f]{64})<\/pre>/)[1];
 const rejected=await post('/login',{key:clientKey});
 assert.equal(rejected.status,401);
 const rejectionPage=await rejected.text();
 assert.match(rejectionPage,/That access key didn’t work/);
 assert.ok(!rejectionPage.includes(clientKey));
 assert.equal((await fetch(base+'/e/1',{headers:{cookie:client}})).status,401);
 assert.equal((await fetch(base+'/e/2',{headers:{cookie:other}})).status,200);
 for(let i=0;i<31;i++) assert.ok(await login(nextKey));
 for(let i=0;i<29;i++) assert.equal((await post('/login',{key:'invalid'})).status,401);
 const limited=await post('/login',{key:'invalid'});
 assert.match(await limited.clone().text(),/Wait one minute/);
 assert.equal(limited.status,429);
 assert.ok(Number(limited.headers.get('retry-after'))>0);
 const snap=join(root,'snapshot'),restored=join(root,'restored');
 execFileSync(process.execPath,['recovery.mjs','backup',dir,snap]);
 execFileSync(process.execPath,['recovery.mjs','restore',snap,restored]);
 const recovered=initialize(restored);assert.equal(recovered.store.client(nextKey),1);
 assert.deepEqual(recovered.store.load(1),ctx.store.load(1));recovered.store.db.close();
 const reopened=initialize(dir);assert.equal(reopened.owner,ctx.owner);reopened.store.db.close();
});

test('quotations preserve cents callers and reject ambiguous or unrepresentable prices', t => {
  const root = mkdtempSync(join(tmpdir(), 'retainr-quote-'));
  const {store} = initialize(root);
  t.after(() => {store.db.close(); rmSync(root, {recursive:true, force:true});});
  const {id} = store.create({title:'Example', scope:'Monthly maintenance'});
  store.apply(id, 'client', 'request', {text:'Update footer'});
  for (const data of [{price:'49',deliverable:'x'.repeat(2001)}, {price:'49',currency:'invalid'}, {price:'49',deliveryDate:'2027-02-29'}, {price:'12.345'}, {price:'-1'}, {price:'10000000'}, {price:'1e2'}, {price:'49', cents:'49'}]) {
    assert.throws(() => store.apply(id, 'owner', 'quote', {request:1, ...data}));
  }
  assert.equal(store.load(id).requests[0].status, 'requested');
  store.apply(id, 'owner', 'quote', {request:1, cents:'4900'});
  assert.equal(store.load(id).requests[0].cents, 4900);
  assert.equal(store.load(id).requests[0].currency, 'USD');
  const request = store.apply(id,'client','request',{text:'Update opening hours'});
  store.apply(id,'owner','quote',{request,price:'12.34',currency:'CAD'});
  assert.equal(store.load(id).requests[1].currency, 'CAD');
});

test('remote client instructions show the configured portal and keep the key outside the URL', async () => {
  const { clientAccess } = await import('../views.mjs');
  const key = 'a'.repeat(64);
  const invitation = clientAccess('Handover created', 'https://clients.example:8443', 1, key);
  assert.ok(invitation.includes('<code>https://clients.example:8443/</code>'));
  assert.match(invitation, /Send your client this portal address/);
  assert.ok(invitation.includes('<pre>'+key+'</pre>'));
  assert.equal(invitation.split(key).length, 2);
});
