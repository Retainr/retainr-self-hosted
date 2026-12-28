# Reporting a security issue

Contact the maintainers privately via https://www.retainr.io/contact/. Include the affected version, expected behaviour and observed impact. Use fictional examples. Keep access keys, database snapshots, client exports and private documents out of public issues.

## Deployment boundaries

Run one portal process per state directory. Sessions and login throttling are local to the process. Serve remote clients through a customer-managed HTTPS reverse proxy, set PUBLIC_ORIGIN to its exact origin, and configure a per-client login limit at that proxy. Keep the state volume and backups accessible only to the service owner. Give each engagement a separate client key. Replace it from the owner's handover page if access should end.

Docker Compose runs the portal as an unprivileged user with a read-only root filesystem. Only the state volume needs to be writable. The build context includes only the application entry points listed in .dockerignore. Runtime state and customer files belong outside release archives.

## Release review

The application and the bundled Care Plan example are maintained under the root MIT licence. The source tree contains no vendored libraries, fonts, images or production data. The Node runtime and Linux distribution in the optional Docker image have their own licences. The application manifest declares no third-party npm dependencies.

For release verification, use a full clone, scan all references with Gitleaks, export the release commit with git archive, and scan and test that clean tree. Build the container for the target architecture, record its digest, and review the OS and runtime vulnerability report for that image. Run the isolated Compose acceptance test and a backup restore rehearsal. Record tool versions, findings and outstanding limitations in the release notes.
