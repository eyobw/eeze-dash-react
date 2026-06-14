# Shareable Link — MVP Scope

> This is exploratory **scoping**, not an approved build. If we proceed, it goes through the normal brainstorm → spec → plan flow first.

## Goal

Let a user share a dashboard with one link — **without a backend and without breaking the "your data never leaves your browser" promise.** This is the highest-leverage retention feature: today a dashboard vanishes when the tab closes (beyond the session) unless you export JSON.

## Core idea: the dashboard travels *in* the URL fragment

Encode the whole dashboard (layout + config + data) into the URL **fragment** (`#…`). A fragment is never sent to a server, so no data is uploaded — the link itself carries the dashboard, decoded in the recipient's browser. The app uses `BrowserRouter` (path-based), so the fragment is free for this payload.

**Important honesty:** the data is embedded in the link, so **anyone with the link can see the data.** That's the model (like client-side paste tools). The Share UI must say so. For private data, "Export JSON" stays the right choice.

## Flow

1. **Share** (new button near Export): `serializeDashboard(state)` → compress → base64url → set `location.hash = 'd=' + payload` and copy the full URL to the clipboard. Show the resulting size and a confirmation.
2. **Open a shared link:** on app load, if `location.hash` starts with `#d=`, decode → `parseDashboardFile`-equivalent validation → `importDashboard(payload)` → then clear the hash (so a reload doesn't re-import and the URL stays clean).

Both ends **reuse existing pieces**: `serializeDashboard`, the `parseDashboardFile` validation/guards, and `importDashboard` (which already restores data + widgets + layouts + title + description + the date filter). New code is just the encode/decode + the button + the load effect.

## Encoding

- **Compress** with the native `CompressionStream('gzip')` / `DecompressionStream('gzip')` (async), then **base64url** (URL-safe, no padding). Dashboard JSON is highly compressible (repeated keys), so this matters.
- **Fallback:** if `CompressionStream` is unavailable, fall back to base64url of the raw JSON (larger) — or hide Share. No new dependency needed.

## Size guard (the main risk)

Browsers tolerate large URLs (~2 MB) but long links are unpleasant to share. Cap the **compressed** payload at a sensible limit (start ~64 KB) and, when exceeded, don't produce a link — show: *"This dataset is too large to share by link. Use Export JSON instead."* `log`/surface the threshold so it's not a silent failure.

## New/changed surface

- `src/utils/shareLink.ts` — `encodeDashboard(state): Promise<string>` and `decodeDashboard(payload): Promise<DashboardRestorePayload | null>` (validates via the same guards as file import).
- A **Share link** button (toolbar) — async handler: encode, size-check, write `location.hash`, copy to clipboard, toast/inline confirmation or the too-large message.
- A load effect (in `DashboardProvider` or `DashboardPage`) — read `#d=` once on mount, decode, `importDashboard`, clear the hash.

## Edge cases

- Malformed/truncated payload → decode returns `null` → ignore (load normally), optionally show "couldn't open shared link."
- Empty/no dashboard → Share disabled (nothing to encode) or no-op.
- Clipboard API blocked → fall back to selecting the link text / showing it for manual copy.
- A shared link's `dateFilter` column not present → already handled by `RESTORE_DASHBOARD` sanitization.

## Testing

- `shareLink` round-trip: `decodeDashboard(await encodeDashboard(state))` reproduces the dashboard; tampered/garbage payload → `null`; the size-cap path triggers for an oversized dataset.
- Integration: mount with a `#d=` hash → the dashboard renders; the hash is cleared afterward.

## Explicitly out of scope (MVP)

- Server-hosted short links / a link-shortener (would reintroduce a backend and upload data).
- Per-widget or read-only "view" links, link expiry, or password protection.
- Saving multiple named dashboards locally (separate feature).

## Why this MVP

It closes the #1 gap vs Datawrapper (sharing) **on-brand** — still no server, no account, no upload to us — and it's small: mostly a new encode/decode util plus a button and a load effect on top of the existing serialize/validate/import machinery.
