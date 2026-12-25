# Working on LanPick

LanPick is a Windows and Ubuntu file transfer app for trusted local networks and existing overlays. Paired browsers can upload and download files. The desktop app uses Wails v2 and React. The browser sender uses TypeScript and tus-js-client. Both entry points serve the same embedded sender bundle.

## Start here

- For build prerequisites, see [README.md](README.md#build-and-run-on-ubuntu). Run commands from the repository root in Bash.
- For UI changes, edit `ui/` and run `npm run check`. Both UIs use `ui/theme.css` and `ui/common.ts`. Keep user-facing text in Simplified Chinese.
- For upload changes, trace `ui/mobile.ts` → `core/http.go` → `core/store.go`. Pairing code rotation and network selection live in `core/network.go`. The Wails bridge lives in `cmd/desktop/main.go`.
- For headless tests, use `cmd/receiver`. Its CLI prints temporary credentials. Redact them in logs and issue reports.
- For desktop sharing, trace `ui/desktop.tsx` → `core/share.go` → `core/outgoing.go`. Test manual and automatic downloads with `node tests/share.cjs` after building and sourcing `env.sh`.

## Verify changes

```bash
npm ci
./build.sh
source env.sh
go test -tags 'desktop production webkit2_41' ./...
```

Build first on a fresh clone. The Go embed directive in `assets.go` needs generated files under `dist/`. For isolated Go service changes, `source env.sh && go test ./core` works without frontend assets.

For pairing, upload or recovery changes, install Playwright Chromium and run `npm test`. Set `CHROME` to an existing compatible Chromium executable if needed. The suite starts temporary receivers on loopback and needs about 2.1 GiB of free space. Keep a real phone test separate from Chromium results.

## Preserve these behaviors

- Browser uploads flow directly to the Go HTTP handler. Keep file bytes out of Wails IPC, SQLite and application logs.
- Keep reads bounded. Default to two concurrent uploads with 8 MiB chunks. The fingerprint worker reads 2 MiB at a time.
- Require authorization for task lookups, writes, cancellation and recovery. QR and PIN expiry must leave existing sessions usable. Stopping reception revokes sessions.
- Resume from the server offset. Never resume based on filename alone. Keep partials under the destination and verify length before publishing without overwrite.
- Use temporary destinations in tests. Do not commit credentials, real uploads, active QR screenshots, generated binaries or dependency caches.
