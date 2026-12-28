// Render sample records with the portal's own storage transitions and client views.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { openStore } from '../store.mjs';
import { engagement } from '../views.mjs';

const store = openStore(':memory:');
const { id } = store.create({title: 'Juniper Studio', scope: 'Monthly care covers routine updates. New pages are quoted separately.'});
const steps = [];
function capture(title, explanation, status, owner = false) {
  const record = store.load(id);
  assert.equal(record.requests[0].status, status);
  const html = engagement(record, owner);
  const article = html.match(/<article>[\s\S]*?<\/article>/)?.[0];
  assert.ok(article);
  // Publish a read-only example, with just the action label from the original form.
  const preview = article.replace(/<form[^>]*>[\s\S]*?<button>([^<]+)<\/button><\/form>/g,
    '<span class="action">$1</span>');
  assert.doesNotMatch(preview, /<form|<input|href=/);
  steps.push(`<section><h2>${title}</h2><p>${explanation}</p>${preview}</section>`);
}

let report;
try {
  store.apply(id, 'client', 'accept', {});
  store.apply(id, 'client', 'request', {text: 'Add a booking page for studio visits.'});
  const request = store.load(id).requests[0].id;
  capture('A client asks for a booking page', 'Juniper Studio has accepted its maintenance scope. A new page is extra work, so the developer can quote for it.', 'requested', true);
  store.apply(id, 'owner', 'quote', {request, price: '85.00', deliveryDate: '2027-02-12'});
  capture('The client sees the price and delivery date', 'The quote is now visible in the private client portal. The client chooses whether to approve USD 85 for delivery by February 12.', 'quoted');
  store.apply(id, 'client', 'approve', {request});
  capture('The developer can start', 'Approval records the agreement to proceed. At this point the monthly reporting export still lists the request as approved.', 'approved', true);
  assert.equal(store.reportInput(id).engagements[0].requests[0].status, 'approved');
  store.apply(id, 'owner', 'start', {request});
  capture('Work is underway', 'The developer builds the page and verifies the booking link before recording delivery.', 'in progress', true);
  store.apply(id, 'owner', 'deliver', {request});
  capture('Delivery appears in the client portal', 'The reporting export now marks the request completed. The developer can publish a short account of the work.', 'delivered');
  assert.equal(store.reportInput(id).engagements[0].requests[0].status, 'completed');
  store.apply(id, 'owner', 'report', {title:'Monthly maintenance report',body:'Delivered the studio booking page and checked the booking link on desktop and mobile.'});
  report = engagement(store.load(id), false).match(/<article><small>report<\/small>[\s\S]*?<\/article>/)?.[0];
  assert.ok(report);
} finally {
  store.db.close();
}

const repository = 'https://github.com/Retainr/retainr-self-hosted';
const output = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>A website maintenance handover · Retainr Self-Hosted</title>
<meta name="description" content="Follow a fictional booking-page request through a real Retainr quote, approval, delivery and monthly maintenance report.">
<style>
*{box-sizing:border-box}body{margin:0;background:#fafbf8;color:#162f35;font:1rem/1.55 system-ui,sans-serif}main,header,footer{max-width:48rem;margin:auto;padding:1.4rem}header,footer{display:flex;align-items:center;justify-content:space-between;gap:1rem;flex-wrap:wrap}header{border-bottom:1px solid #ccd9d5}a{color:#075a49;text-underline-offset:.2em}h1{font-size:clamp(2.1rem,6vw,3.5rem);line-height:1.05;max-width:18ch}h2{font-size:1.45rem;line-height:1.2}section{margin:2.8rem 0}article{background:#eef4f1;border-left:4px solid #3f8266;padding:1.1rem 1.3rem;border-radius:.2rem}article p,article h3{margin:.45rem 0}.action{display:inline-block;border:1px solid #9fb9ad;border-radius:.3rem;padding:.15rem .6rem;font-size:.9rem}pre{font:inherit;white-space:pre-wrap}footer{border-top:1px solid #ccd9d5}
</style></head><body><header><strong>Retainr Self-Hosted</strong><a href="${repository}">Source code</a></header>
<main><h1>From a booking-page request to a maintenance report</h1><p>Follow a fictional handover in the free portal. These read-only excerpts are generated with Retainr’s own request workflow and portal views.</p>
${steps.join('\n')}
<section><h2>The client’s monthly report</h2>${report}</section></main>
<footer><a href="reporting-value.html">Estimate the value of reporting time</a><a href="${repository}/releases">Download the free alpha</a><a href="${repository}/issues/2">Join the developer pilot</a></footer></body></html>\n`;
writeFileSync(new URL('../docs/index.html', import.meta.url), output);
