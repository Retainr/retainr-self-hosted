# Retainr Self-Hosted

**Start here for a new pilot installation.** This is the independent MIT-licensed alpha for website handovers and client maintenance. If you already run [the original Retainr/self-hosted portal](https://github.com/Retainr/self-hosted), follow that repository’s guidance for your existing records. This alpha starts with a fresh database and has no full migration from the original portal.

A local client handover portal for freelancers and small agencies. This independent implementation starts with an empty database and uses Node’s HTTP and SQLite modules. No npm install or Retainr account is needed.

See [a booking-page request move from quote to delivery](https://retainr.github.io/retainr-self-hosted/) in a read-only walkthrough generated from the portal.

For the current pilot build, download and extract the ZIP from [GitHub Releases](https://github.com/Retainr/retainr-self-hosted/releases). Developers testing a handover can [join the pilot](https://github.com/Retainr/retainr-self-hosted/issues/2).

With Node 24, run `node scripts/check-install.mjs` before first startup. This checks the local SQLite runtime, state directory access and listening port. Run it with the same user and environment as the portal. Then run `node app.mjs` and open http://127.0.0.1:8184. Read the access key from state/owner.key in your private editor. Sign in, create a handover and share its client key privately. A client accepts the maintenance scope and submits a change. Enter the quote in US dollars (for example, `49.50` for $49.50). The client sees that amount before approving. The owner records work started and delivered, then shares a report. Handover documents support plain text. Owners can download a reusable JSON scope blueprint and import it for another engagement. Exports include confidential client content.

For Docker run `docker compose up --build -d`. State persists in the records volume. For remote use put a customer-owned HTTPS reverse proxy in front of the loopback port and set PUBLIC_ORIGIN to the exact external HTTPS origin. Configure login throttling at the proxy for per-client handling. The application checks POST origins, escapes rendered text and scopes records to each client key. Owner key rotation requires stopping the server, securely replacing state/owner.key with 64 random hex characters and restarting. Restarting clears sessions.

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
