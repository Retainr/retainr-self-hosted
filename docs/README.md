# Try one handover before inviting a client

This kit uses fictional records. The JSON is a reusable scope example, not a contract or a full database import. Retainr Self-Hosted is an early public alpha.

If you only want to look around, [try the browser walkthrough](https://retainr.github.io/retainr-self-hosted/). For this rehearsal, use a separate local installation from the [official setup guide](https://github.com/Retainr/retainr-self-hosted#start-here). Keep your owner key private.

1. Sign in as the owner. Open **Import a reusable scope blueprint**. Paste the contents of `practice-handover.json` into **Paste a Retainr blueprint (JSON)** and choose **Import as new handover**. Save its client key privately.
2. In a separate private browser session, sign in with that client key and accept the fictional agreement. Request: “Add a booking link to the Contact page, pointing to https://example.com/book. Keep the existing contact form.”
3. As the owner, open **Discuss this request**. Reply: “This covers one booking link on the existing Contact page. The contact form stays as it is.” Send a fictional **NZD 49.50** quote and choose a practice delivery date.
4. As the client, check the deliverable, currency, amount and date before choosing **Approve this quote**. Back as the owner, record **Start work**, then **Mark delivered**. You are rehearsing status changes, not changing a real website. Approval and delivery do not record or prove payment.
5. Add a report titled “Practice review”. Write: “Request #1: booking link marked delivered in this rehearsal. No real website was changed.” Use the actual request number if it differs. Check that the client can open the report and follow its request reference.
6. Use the setup guide to back up this fictional installation and restore it into a separate empty state directory. Confirm that the client key, request, quote and report survive. A restored installation creates a new owner key. Do not overwrite an existing installation.

## What I want to learn

Where did you or your client have to stop and think? Could the client find what was included, the price and the delivery date? Did any approval or delivery control mean something different from what you expected?

[Reply to the pilot invitation](https://github.com/Retainr/retainr-self-hosted/issues/2) with “handover” and one point of friction. The issue is public: use fictional examples and keep keys, exports, invoices and client details private. No newsletter subscription is needed.

## What the rehearsal proves

A successful rehearsal shows that this fictional workflow works on the installation you tried. It does not establish production readiness, a real customer installation, a saving in working time or a sale. Before remote client use, configure the exact external HTTPS origin and rehearse a form submission there.

The sample workflow was rehearsed on Node 24 against core commit `048b4d56794494387855e91078cee4ad555ac399`, including blueprint import, separate owner/client access, quote approval, report links and backup/restore. This was a local rehearsal, not a hosted deployment test.
