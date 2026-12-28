---
name: retainr-self-hosted-deployment
description: Install, verify, back up and recover a customer-owned Retainr handover portal.
---

Inspect OS, Node version, disk space, port availability, directory ownership and existing installations. Choose Node 24 or a customer-owned Docker environment. Keep existing installations and customer data intact. Request approval before paid infrastructure, domain registration, DNS, production writes, production deployment or irreversible operations.

Use the commands in README.md. For a direct Node installation, run `node scripts/check-install.mjs` before first startup with the intended service user, HOST, PORT and RETAINR_STATE. A failed check exits nonzero. EADDRINUSE means a listener already owns the port. Inspect the existing service before choosing another port. Run `node --test` in a checkout without production state. Set RETAINR_STATE explicitly for a service. Start on loopback, verify GET /health and use a private editor for owner.key. Never send keys, cookies, exports or reports to logs or chat. For an internet-facing site, confirm the customer's reverse proxy, valid HTTPS certificate and PUBLIC_ORIGIN before issuing invitations.

Use a disposable instance for sample engagements and acceptance tests. Exercise two isolated clients, agreement acceptance, a request, quotation, approval, delivery and reporting. Back up into restricted storage using a unique name. Schedule the backup with the customer’s existing scheduler, verify off-device copies, rehearse restoration on a separate port, and record the paths and recovery procedure without keys. Diagnose login failures by checking origin, secure cookie configuration, key file permissions and throttling. Rehearse upgrades in a restored copy and retain the previous code and verified snapshot.
