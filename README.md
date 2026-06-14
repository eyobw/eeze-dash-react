# eeze-Dash

**Build dashboards from your spreadsheet — entirely in your browser. Nothing is uploaded.**

eeze-Dash is a client-side dashboard builder. Drop in a JSON, CSV, TSV, or NDJSON file, pick chart types from the sidebar, arrange them on a drag-and-resize grid, and export the result. Your data is parsed and rendered locally in your browser tab — there is no server and no account.

> Status: open-source (MIT). Single-user, local-first. See [Roadmap](#roadmap) for what's intentionally not here yet.

## Why eeze-Dash

- **Private by default** — the file you open never leaves your browser. No upload, no signup, no tracking of your data.
- **Zero install** — it's a static web app. Open the page and start; deploy your own copy for free.
- **Dashboards, not just charts** — compose many widgets on one resizable grid, not a single chart at a time.

## Features

**Input formats** — JSON (array of rows), CSV, TSV, NDJSON/JSONL. Parse errors are surfaced inline.

**14 chart types** — line, area, pie, donut, bar, horizontal bar, grouped (multi) bar, stacked bar, histogram, scatter, bubble, radar, box plot, treemap.

**Date & time-series** — date columns are detected automatically (ISO 8601, slash dates with day/month inference, and named months like `June 14, 2026`). With a date axis you get:
- chronological line/area charts on a real time-scaled axis,
- bucketing by **day / month / year** with a **count / sum / average** measure,
- a **global date-range filter** that narrows every chart and the table at once.

**Dashboard** — drag-and-resize widget grid, free-text note widgets, an editable dashboard title and description, and a sortable/searchable/paginated data table.

**Export, import & share** — export the dashboard as **JSON**, **PNG**, or **PDF**; re-import a saved JSON layout, or load a different dataset at any time. **Share a link** that encodes the whole dashboard into the URL fragment — no upload, no server; the recipient's browser reconstructs it. Your work is kept in the browser session across reloads.

## Quick start

```bash
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). A sample dataset (`test-data-all-features.json`) is included to try every feature.

### Build & self-host

```bash
npm run build      # type-check + production build into dist/
npm run preview    # serve the production build locally
```

`dist/` is fully static — host it on any static host (GitHub Pages, Netlify, Vercel, S3, …) at no runtime cost.

## Tech stack

React 19 · TypeScript (strict) · Vite · Recharts 3 · Tailwind CSS 4 · react-grid-layout · lucide-react · Vitest + Testing Library.

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Type-check (`tsc -b`) + production build |
| `npm run preview` | Preview the production build |
| `npm run test` | Run the test suite (Vitest) |
| `npm run lint` | Run ESLint |

## How it's organized

Charts are driven by a single registry (`src/charts/chartRegistry.tsx`): each chart type declares its transform, component, config fields, defaults, and validation. Adding a chart is one registry entry plus a transform and a component — the sidebar, config modal, and persistence pick it up automatically. Data analysis and transforms live in `src/utils/`, the dashboard state in `src/context/DashboardContext.tsx`.

## Roadmap

Intentionally out of scope today (contributions welcome):

- Embedding / read-only "view" links (shareable links already exist — see Export, import & share).
- Saving multiple named dashboards.
- Live data connectors and Excel (`.xlsx`) input.

## Contributing

Issues and pull requests are welcome. Before opening a PR, please run `npm run lint`, `npx tsc -b --noEmit`, and `npm run test -- --run` — all should pass. Tests live next to the code they cover (`*.test.ts[x]`).

## License

[MIT](LICENSE) © 2026 Eyob Woldegiorgis
