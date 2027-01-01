// Render sample records with the portal's own storage transitions and client views.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { openStore } from '../store.mjs';
import { engagement } from '../views.mjs';

const store = openStore(':memory:');
const { id } = store.create({title: 'Juniper Studio', scope: 'Monthly care covers routine updates. New pages are quoted separately.'});
const steps = [];
function step(id, title, content, next, action) {
  steps.push(`<section id="${id}" tabindex="-1"><h2>${title}</h2>${content}<p><a class="action" href="#${next}">${action}</a></p></section>`);
}
function capture(title, explanation, status, next, action, owner = false) {
  const record = store.load(id);
  assert.equal(record.requests[0].status, status);
  const html = engagement(record, owner);
  const article = html.match(/<article>[\s\S]*?<\/article>/)?.[0];
  assert.ok(article);
  // Keep the real portal record. Each demo action navigates to its verified next state.
  const preview = article.replace(/<form[^>]*>[\s\S]*?<button>([^<]+)<\/button><\/form>/g,
    '');
  assert.doesNotMatch(preview, /<form|<input|href=/);
  step(status.replaceAll(' ','-'), title, `<p>${explanation}</p>${preview}`, next, action);
}

let report;
let releaseExercise;
try {
  step('handover', 'Hand over Juniper Studio’s website',
    `<article><h3>Maintenance agreement</h3><p>${store.load(id).scope}</p></article><p>As the client, accept this scope and ask for a booking page.</p>`,
    'requested', 'Accept scope and request a booking page');
  store.apply(id, 'client', 'accept', {});
  store.apply(id, 'client', 'request', {text: 'Add a booking page for studio visits.'});
  const request = store.load(id).requests[0].id;
  capture('A client asks for a booking page', 'Juniper Studio has accepted its maintenance scope. A new page is extra work, so the developer can quote for it.', 'requested', 'quoted', 'Send the USD 85 quote as the developer', true);
  store.apply(id, 'owner', 'quote', {request, price: '85.00', deliverable: 'One booking page linked to your existing scheduler. Custom scheduling software is outside this quote.', deliveryDate: '2027-02-12'});
  capture('The client sees the price and delivery date', 'The quote is now visible in the private client portal. The client chooses whether to approve USD 85 for delivery by February 12.', 'quoted', 'approved', 'Approve the quote as the client');
  store.apply(id, 'client', 'approve', {request});
  // Keep the fictional approval date stable across walkthrough builds.
  store.db.prepare('UPDATE quote_approvals SET approved_at=? WHERE request=?').run('2027-02-08T09:30:00.000Z', request);
  capture('The developer can start', 'Approval records the agreement to proceed. At this point the monthly reporting export still lists the request as approved.', 'approved', 'in-progress', 'Start the approved work', true);
  assert.equal(store.reportInput(id).engagements[0].requests[0].status, 'approved');
  store.apply(id, 'owner', 'start', {request});
  capture('Work is underway', 'The developer builds the page and verifies the booking link before recording delivery.', 'in progress', 'delivered', 'Mark the page delivered', true);
  store.apply(id, 'owner', 'deliver', {request});
  capture('Delivery appears in the client portal', 'The reporting export now marks the request completed. The developer can publish a short account of the work.', 'delivered', 'monthly-report', 'Publish the monthly report');
  assert.equal(store.reportInput(id).engagements[0].requests[0].status, 'completed');
  store.apply(id, 'owner', 'report', {title:'Monthly maintenance report',body:'Delivered the studio booking page and checked the booking link on desktop and mobile.'});
  report = engagement(store.load(id), false).match(/<article><small>report<\/small>[\s\S]*?<\/article>/)?.[0];
  assert.ok(report);
  step('monthly-report', 'The client’s monthly report', report, 'handover', 'Try the handover again');

  const pilot = store.create({title:'Example agency', scope:'Client portal maintenance'});
  function change(text, price) {
    const request = store.apply(pilot.id, 'client', 'request', {text});
    store.apply(pilot.id, 'owner', 'quote', {request, price});
    store.apply(pilot.id, 'client', 'approve', {request});
    return request;
  }
  store.apply(pilot.id, 'client', 'accept', {});
  const links = change('Let clients open a request from the monthly report.', '49.00');
  store.apply(pilot.id, 'owner', 'start', {request:links});
  store.apply(pilot.id, 'owner', 'deliver', {request:links});
  const reminders = change('Send an email reminder before the next review.', '30.00');
  const evidence = store.reportInput(pilot.id).engagements[0].requests;
  assert.deepEqual(evidence.map(r => [r.id,r.status]), [[links,'completed'],[reminders,'approved']]);
  store.apply(pilot.id, 'owner', 'report', {title:'December maintenance',body:
    `Request #${links} · You can now open the original request from your monthly report.
Request #${reminders} · You approved email reminders. Implementation is pending.`});
  const clientReport = engagement(store.load(pilot.id), false)
    .match(/<article><small>report<\/small>[\s\S]*?<\/article>/)?.[0];
  assert.ok(clientReport?.includes(`href="#request-${links}"`));
  releaseExercise = `<section id="month-end"><h2>Which change belongs under “delivered”?</h2>
<p>Try a month-end review using one feature shipped in Retainr alpha.7. The agency, requests and prices below are fictional.</p>
<ul>${evidence.map(r => `<li id="request-${r.id}"><strong>Request #${r.id}</strong> · ${r.description} <em>(${r.status})</em></li>`).join('')}</ul>
<p>Open your answer to check it.</p>
<details><summary>Both changes</summary><p>The client approved reminders, but the developer has yet to record delivery. Include them under outstanding work.</p></details>
<details><summary>Only the report links</summary><p>Yes. The portal records delivery for request #${links}. Here’s the report the client can read. Follow a request number to check the original record.</p>${clientReport}</details>
<p><a href="https://github.com/Retainr/retainr-self-hosted/commit/d98566a4ff81c0404c87976cb31bfabcab5eab70">Inspect the actual report-link change on GitHub</a>.</p>
<details><summary>See what the reporting tool catches</summary>
<p>Imagine your first draft mentions the reminder quote and leaves out the delivered report links. With this example, the private Maintenance Intelligence check returns:</p>
<pre>Delivered requests without a linked work entry: #${links}</pre>
<p>Review request #${links} and link it to the work you recorded. If an existing time entry covers it, use that entry so the minutes are counted once.</p></details>
<p>Preparing this by hand for several clients? The Maintenance Intelligence pilot checks a draft against delivered requests and flags any missing references for your review. <a href="https://www.retainr.io/pricing/#maintenance-report-pilot">See the proposed price and try the pilot</a>.</p></section>`;

} finally {
  store.db.close();
}

const repository = 'https://github.com/Retainr/retainr-self-hosted';
const output = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>A website maintenance handover · Retainr Self-Hosted</title>
<meta name="description" content="Follow a fictional booking-page request through a real Retainr quote, approval, delivery and monthly maintenance report.">
<style>
*{box-sizing:border-box}body{margin:0;background:#fafbf8;color:#162f35;font:1rem/1.55 system-ui,sans-serif}main,header,footer{max-width:48rem;margin:auto;padding:1.4rem}header,footer{display:flex;align-items:center;justify-content:space-between;gap:1rem;flex-wrap:wrap}header{border-bottom:1px solid #ccd9d5}a{color:#075a49;text-underline-offset:.2em}h1{font-size:clamp(2.1rem,6vw,3.5rem);line-height:1.05;max-width:18ch}h2{font-size:1.45rem;line-height:1.2}section{margin:2.8rem 0}article{background:#eef4f1;border-left:4px solid #3f8266;padding:1.1rem 1.3rem;border-radius:.2rem}article p,article h3{margin:.45rem 0}.action{display:inline-block;border:1px solid #9fb9ad;border-radius:.3rem;padding:.15rem .6rem;font-size:.9rem}pre{font:inherit;white-space:pre-wrap}details{margin:.6rem 0}summary{cursor:pointer;color:#075a49;padding:.55rem 0}li:target{outline:2px solid #3f8266;outline-offset:3px}footer{border-top:1px solid #ccd9d5}
.walkthrough>section{display:none}.walkthrough>section:first-child,.walkthrough>section:target{display:block}.walkthrough:has(>section:target)>section:first-child:not(:target){display:none}.action{padding:.65rem 1rem;background:#075a49;color:white}.walkthrough section:focus-visible{outline:2px solid #075a49;outline-offset:.4rem}@media print{.walkthrough>section,.walkthrough:has(>section:target)>section:first-child:not(:target){display:block}.walkthrough .action{display:none}}
</style></head><body><header><strong>Retainr Self-Hosted</strong><a href="${repository}">Source code</a></header>
<main><h1>From a booking-page request to a maintenance report</h1><p>Try both sides of a fictional handover. Each action shows the next record from the free portal. No account or client data is needed.</p>
<div class="walkthrough">${steps.join('\n')}</div>
${releaseExercise}</main>
<footer><a href="reporting-value.html">Estimate the value of reporting time</a><a href="${repository}/releases">Download the free alpha</a><a href="${repository}/issues/2">Join the developer pilot</a></footer></body></html>\n`;
writeFileSync(new URL('../docs/index.html', import.meta.url), output);
