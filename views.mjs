import { quoteCurrencies } from './quote-currencies.mjs';
const escape = value => String(value).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const form=(action,fields,label)=>`<form method="post" action="${action}">${fields}<button>${escape(label)}</button></form>`;
const input=(name,label,multi=false)=>`<label>${label} ${multi?`<textarea required name="${name}"></textarea>`:`<input required name="${name}">`}</label>`;
export const page=(title,body)=>`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)} · Retainr</title><style>body{font:1rem/1.5 system-ui;margin:3rem auto;max-width:48rem;padding:0 1rem;color:#152d36}label,input,textarea{display:block}input,textarea{width:95%;padding:.6rem}textarea{min-height:5rem}form,article{margin:1rem 0;padding:1rem;background:#f2f6f5}button{margin-top:.5rem;padding:.55rem 1rem}pre{white-space:pre-wrap;overflow-wrap:anywhere}</style><main><h1>${escape(title)}</h1>${body}</main></html>`;
export function login(message='') {
  const notice = message ? '<p role="alert" id="key-notice">'+escape(message)+'</p>' : '';
  const field = '<label>Access key<input type="password" name="key" required'+
    (message?' aria-describedby="key-notice"':'')+'></label>';
  return page('Open your Retainr portal',notice+form('/login',field,'Open portal'));
}
export function clientAccess(title, origin, id, key) {
  const portal = new URL('/', origin);
  const local = ['localhost', '[::1]'].includes(portal.hostname) || /^127(?:\.\d+){3}$/.test(portal.hostname);
  const instructions = local
    ? 'For a local test, open this address in a separate private browser window and enter the client key. Before inviting a remote client, configure your public HTTPS address.'
    : 'Send your client this portal address and share their access key privately. They can enter the key on the sign-in page.';
  return page(title, '<p>'+instructions+'</p><p>Client sign-in address<br><code>'+escape(portal.href)+'</code></p>'+
    '<p>Client access key</p><pre>'+escape(key)+'</pre><a href="/e/'+id+'">Open handover</a>');
}
export function home(rows, requests) {
  const labels = {requested:'Prepare quote', approved:'Start approved work', 'in progress':'Review work in progress'};
  const inbox = requests.map(r => `<li><a href="/e/${r.engagement}#request-${r.id}">${labels[r.status]} · ${escape(r.text)}</a> (${escape(r.title)})</li>`).join('');
  const overview = rows.length
    ? '<h2>Your next actions</h2>' + (inbox ? '<ul>'+inbox+'</ul>' : '<p>No requests need your attention.</p>') +
      '<h2>Your handovers</h2>' + rows.map(r => `<p><a href="/e/${r.id}">${escape(r.title)}</a></p>`).join('')
    : '<p>Give your client one place to see what maintenance covers, request a change and approve its price before you start.</p><p>Start with one website. Name the handover and describe what’s included and what needs a separate quote.</p>';
  return page('Client handovers', overview + '<h2>Create a handover</h2>' +
    form('/create',input('title','Website or project name')+input('scope','Scope and maintenance agreement',true),'Create handover')+
    '<details><summary>Import a reusable scope blueprint</summary>'+form('/import',input('blueprint','Paste a Retainr blueprint (JSON)',true),'Import as new handover')+'</details>'+
    '<p><a href="/export">Export engagements</a></p>'+form('/logout','','Sign out'));
}
function discussion(request,post) {
  const messages=request.replies.map(reply=>
    `<li><strong>${reply.actor==='owner'?'Developer':'Client'}</strong> · ${escape(reply.created)} UTC<pre>${escape(reply.body)}</pre></li>`
  ).join('');
  const fields=`<input type="hidden" name="request" value="${request.id}"><label>Message visible to the client and developer<textarea required name="body" maxlength="4000"></textarea></label>`;
  return `<details><summary>Discuss this request (${request.replies.length})</summary>${messages?'<ol>'+messages+'</ol>':''}${post('reply',fields,'Post reply')}</details>`;
}
function noteBody(note, requestIds) {
  const body = escape(note.body);
  if (note.kind !== 'report') return body;
  return body.replace(/\bRequest #([1-9]\d*)\b/gi, (label,id) =>
    requestIds.has(id) ? `<a href="#request-${id}">${label}</a>` : label);
}
function quotesToReview(requests) {
  const links = requests.filter(request => request.status === 'quoted').map(request =>
    `<li><a href="#request-${request.id}">Request #${request.id} · ${escape(request.text)}</a></li>`
  );
  if (!links.length) return '';
  return '<nav aria-labelledby="quotes-to-review"><h2 id="quotes-to-review">Quotes to review</h2><ul>'+links.join('')+'</ul></nav>';
}
export function engagement(e,owner){
  const requestIds = new Set(e.requests.map(request => String(request.id)));
  const post=(a,f,l)=>form('/e/'+e.id+'/'+a,f,l);
  const steps=owner?{requested:'quote',approved:'start','in progress':'deliver'}:{quoted:'approve'};
  const labels={quote:'Send quote',approve:'Approve this quote',start:'Start work',deliver:'Mark delivered'};
  const requests=e.requests.map(r=>{
    const step=steps[r.status];
    return `<div id="request-${r.id}"><article><h3>Request #${r.id}</h3><strong>${escape(r.text)}</strong><p>${escape(r.status)}${r.cents===null?'':' · '+escape(r.currency)+' '+(r.cents/100).toFixed(2)}</p>${r.quotedDeliverable?'<p><strong>What this quote covers</strong></p><pre>'+escape(r.quotedDeliverable)+'</pre>':''}${r.quotedDeliveryDate?'<p>Quoted delivery date: '+escape(r.quotedDeliveryDate)+'</p>':''}${r.approvedAt?'<p>Quote approved on <time datetime="'+escape(r.approvedAt)+'">'+escape(r.approvedAt.slice(0,16).replace('T',' at '))+' UTC</time></p>':''}${step?post(step,`<input type="hidden" name="request" value="${r.id}">`+(step==='quote'?'<label>What this quote covers (optional)<textarea name="deliverable" maxlength="2000" placeholder="One booking page linked to your existing scheduler."></textarea></label><label>Quote currency<select name="currency">'+quoteCurrencies.map(code => '<option>'+code+'</option>').join('')+'</select></label><label>Quote amount<input required name="price" inputmode="decimal" pattern="[0-9]{1,7}([.][0-9]{1,2})?" placeholder="49.00"></label><label>Delivery date (optional)<input type="date" name="deliveryDate"></label>':''),labels[step]):''}</article>${discussion(r,post)}</div>`;
  }).join('');
  return page(e.title,(owner?`<p><a href="/">All client handovers</a></p><a href="/e/${e.id}/blueprint">Download reusable scope blueprint</a> · <a href="/e/${e.id}/evidence">Export requests for maintenance reporting</a>`:quotesToReview(e.requests))+`<h2>Agreement</h2><pre>${escape(e.scope)}</pre>`+(e.accepted?'Accepted '+escape(e.accepted):owner?'Awaiting acceptance':post('accept','','Accept agreement'))+
    '<h2>Change requests</h2>'+requests+(owner?'':post('request',input('text','Requested change',true),'Submit request'))+
    '<h2>Handover documents and reports</h2>'+e.notes.map(n=>`<article><small>${escape(n.kind)}</small><h3>${escape(n.title)}</h3><pre>${noteBody(n,requestIds)}</pre></article>`).join('')+
    (owner?['document','report'].map(k=>post(k,input('title','Title')+input('body','Text to share with this client',true),'Publish '+k)).join(''):'')+(owner?post('rekey','','Replace client key and sign client out'):'')+form('/logout','','Sign out'));
}
