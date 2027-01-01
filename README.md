# Retainr Self-Hosted

Retainr helps freelancers and small agencies hand over a website and manage the changes that follow. Your client gets a private portal to agree on scope, request work and approve a price. You record delivery and share a maintenance report. The free MIT-licensed core runs on your infrastructure and stores client records in SQLite. You can use it without a Retainr account or subscription.

## Start here

**See it before installing.** [Follow a booking-page change from quote to delivery](https://retainr.github.io/retainr-self-hosted/) in the read-only walkthrough. Then [try a month-end review](https://retainr.github.io/retainr-self-hosted/#month-end) using a change from Retainr’s own release.

**Try it on your computer.** Download the named ZIP from the [latest alpha in GitHub Releases](https://github.com/Retainr/retainr-self-hosted/releases), extract it, and open a terminal in the folder containing `app.mjs`. Choose one installation method:

- **Node 24.** Run the commands below. The first checks SQLite, storage access and the listening port. The second starts the portal. No npm install is needed.

  ```sh
  node scripts/check-install.mjs
  node app.mjs
  ```

  Open <http://127.0.0.1:8184>. Read `state/owner.key` in a private editor and use it to sign in as the owner.

- **Docker Compose.** Run `docker compose up --build -d`, then [retrieve your owner key and sign in](#first-sign-in-and-recovery-with-docker). The records volume keeps your data across restarts.

Using a coding agent? Give it the [Retainr deployment skill](.agents/skills/retainr-self-hosted-deployment/SKILL.md). If you already keep client records in the [original portal](https://github.com/Retainr/self-hosted), follow its upgrade instructions. This independent alpha starts with a fresh database and has no full migration from that portal.

## Try your first handover

1. As the owner, create a fictional handover and write down what maintenance covers. Keep the owner key private.
2. In a private browser window, sign in with that handover’s **client key**. Accept the scope and request a change, such as adding a booking button.
3. Back in the owner window, describe what the quote covers. Choose the currency you agreed with your client (USD, CAD or NZD) and enter the amount. Selecting CAD and entering `49.50` shows the client CAD 49.50. Existing quotes remain in USD. In the client window, follow **Quotes to review** to check the details and approve the quote. For new approvals, both parties can see the approval date and time in UTC, even after delivery.
4. As the owner, record when work starts and when it is delivered. Share a report and check what the client can see.

For another engagement, you can export the scope as a JSON blueprint and import it again. Handover documents support plain text. Before inviting a real client, configure HTTPS and rehearse recovery below.

## Host it for a client

For remote use put a customer-owned HTTPS reverse proxy in front of the loopback port and set PUBLIC_ORIGIN to the exact external HTTPS origin. Configure login throttling at the proxy for per-client handling. The application checks POST origins, escapes rendered text and scopes records to each client key. Owner key rotation requires stopping the server, securely replacing state/owner.key with 64 random hex characters and restarting. Restarting clears sessions.

For example, if your existing Caddy proxy runs on the same host, point your domain at that host and use the following site block, substituting your own domain:

```caddyfile
handover.example.com {
    reverse_proxy 127.0.0.1:8184
}
```

Put `PUBLIC_ORIGIN=https://handover.example.com` in a private `.env` next to `compose.yaml` and run `docker compose up -d` to apply it. For direct Node installations set the same variable in the service environment. Verify that the external HTTPS URL opens the portal, sign in and submit a fictional request before inviting a client. A successful health check alone does not exercise forms or cookies.

Run `node recovery.mjs backup state /protected/location/portal.sqlite` while the portal runs. Use a new filename each time. Copy the snapshot to customer-controlled backup storage. Rehearse with `node recovery.mjs restore /protected/location/portal.sqlite recovery-state`. Start the restored copy with `RETAINR_STATE=recovery-state PORT=8284 node app.mjs`. Recovery generates a new owner key and preserves client keys. An upgrade should be rehearsed on a restored copy before switching traffic.

Run `node --test` from the checkout. This initial implementation is independent of the separate commercial marketplace. Imported scope blueprints must follow the version-1 title/scope schema. Full migration of older portal databases is outside this initial release.

### Clarify a client request

Open **Discuss this request** under a change request to ask a question or reply. Both the client and developer can read the thread on their next page load. Use the separate approval and delivery controls to record those decisions. The owner's full export and SQLite backup include the conversation. The maintenance evidence export contains request data only.

### Monthly reporting

In a report, write `Request #7` to link to that request in the same handover. Clients can follow the reference to see the agreed quote, delivery status and discussion.

Open a handover as its owner and choose **Export requests for maintenance reporting**. The file is private and contains request descriptions for that engagement. Use it as input to the separate Maintenance Intelligence collector. The owner home page provides a full JSON export from one consistent database snapshot. Each request includes its most recent transition time in UTC (`updatedAt`), or `null` when the time is unknown. For installations upgraded from the initial alpha, already-delivered requests without a recorded delivery date require manual review before assigning them to a month.

When evaluating Maintenance Intelligence, time two comparable client reports through final review. Use the [private reporting calculator](https://retainr.github.io/retainr-self-hosted/reporting-value.html) to compare your measured time with the proposed one-time or monthly price. The calculator also opens offline from `docs/reporting-value.html`.

### Standalone extensions

[Care Plan](extensions/care-plan/README.md) is a free MIT example for reporting a monthly allowance from manually recorded work. Copy the tool to a separate directory. On Node 24 use `node --permission --allow-fs-read=./report.mjs --allow-fs-read=./sample.json report.mjs sample.json` there to run the example with restricted file access. Extensions run outside the portal and receive only the files the operator selects. A manifest describes permissions; it does not enforce isolation. Review the source before running an extension and isolate untrusted code at the operating-system level.

### First sign-in and recovery with Docker

Run these commands from the extracted release or repository. To retrieve the owner key, create a private local directory and copy the file into it. Open the copied file in a private local editor and sign in at http://127.0.0.1:8184. Store the key in your password manager.

```sh
key_dir=$(mktemp -d)
docker compose cp portal:/opt/retainr/state/owner.key "$key_dir/owner.key"
```

Choose a protected host directory for backups. The backup script reads a consistent snapshot from the running portal and refuses to replace an existing file. The restore script takes a separate Compose project name and writes only to an empty records volume. Build that project's image first. For example, with a backup directory that already exists:

```sh
./scripts/compose-backup.sh /protected/backups/handover.sqlite
docker compose -p retainr-recovery build portal
./scripts/compose-restore.sh retainr-recovery /protected/backups/handover.sqlite
docker compose -p retainr-recovery run --rm --no-deps -p 127.0.0.1:8284:8184 \
  -e PUBLIC_ORIGIN=http://127.0.0.1:8284 portal
```

Open http://127.0.0.1:8284 to rehearse client access with an existing client key. The first start generates a fresh owner key. Ctrl+C stops the rehearsal and the restored volume persists. Keep an off-device copy of the snapshot under your control.


## About Me

I’m [Pierre-Henry Soria](https://github.com/pH-7). I built Retainr Self-Hosted for the conversation that starts after a website goes live: “Could you change one more thing?” I wanted a developer and their client to be able to look at the same request and see what was agreed, what it costs and what has been delivered.

If you try it on a handover, I’d like to hear where you or your client got stuck. [Join the developer pilot](https://github.com/Retainr/retainr-self-hosted/issues/2) and use fictional examples when sharing feedback publicly.
