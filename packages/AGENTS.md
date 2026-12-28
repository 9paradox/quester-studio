# Package security instructions

Follow the repository `SECURITY.md`.

- Never commit `*.secrets.json`, `.env`, or API tokens. Use `*.secrets.json.example` for templates.
- Every execution path must call `loadSecrets` and pass `secrets` to `executeFlow`.
- Resolved HTTP URLs must use `http:` or `https:` and have a host. Reject `file:`, `ftp:`, and hostless URLs at execute time.
- Quester does not sandbox egress. Document this in `SECURITY.md`; do not silently block localhost.
- Validate flows in the desktop main process before execution. The renderer must not execute HTTP directly; use RPC to the main process.
- In-code TODOs must use `TODO(#issue)` and reference an open GitHub issue.
