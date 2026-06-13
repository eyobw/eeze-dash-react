# Config-based Widgets + Chart Registry + Edit — Design

**Date:** 2026-06-13
**Branch:** `refactor/config-widgets`
**Status:** Approved (pending spec review)

## Problem

Widgets currently store **baked chart data**. When a chart is created, a modal computes
the transformed `ChartData` once (e.g. `lineChartDataGenerator(...)`) and freezes it into
`Widget.data`; the link back to the source rows is lost.

This single decision blocks most of the planned roadmap:

- No way to edit/reconfigure a widget — its column mapping was discarded after creation.
- No global filtering / cross-filtering — widgets are frozen snapshots, not re-derivable.
- No re-theming or in-place chart-type change.
- Storage bloat — transformed data is persisted per widget on top of the raw dataset.
- No live refresh — re-uploading data does not update existing widgets.

Separately, adding a chart type touches ~7 places (type union, transformer, chart
component, `ChartRenderer` switch, a new modal, `DashboardPage` state + wiring, a
`Sidebar` handler), which is why there are 9 near-identical modal files covering the 10
chart types (`PieBarModal` covers both pie and discrete bar).

## Goal

Refactor widgets to store a **recipe (config)** instead of baked data, and introduce a
**chart registry** that collapses the 9 chart modals into one generic config modal. Add an
**edit-widget** feature as end-to-end proof that recipe-replay works.

This is purely structural: chart output for a given dataset + selection is unchanged.

## Decisions

- **Config typing:** Approach 1 — a discriminated union `WidgetConfig` keyed by `type`,
  plus a `fields[]` descriptor per registry entry that drives the generic modal.
  Transforms stay strongly typed; the descriptor↔config key agreement is guarded by a
  `satisfies` clause and a unit test.
- **Scope:** data model + registry + generic modal + edit (full).
- **Migration:** clean break. Widget state lives only in `sessionStorage` (cleared on tab
  close). The legacy AngularJS migration code is deleted; persisted widgets that are not
  valid configs are dropped on load. Raw-dataset persistence is unchanged.

## Data Model

Widgets store a recipe, not a result. The chart type lives in exactly one place
(inside the config), so there is no `type`/`config.type` to keep in sync.

```ts
type Row = Record<string, unknown>;

type WidgetConfig =
  | { type: 'lineChart';  xColumn: string; yColumns: string[]; filter: Record<string, unknown>; maxRows: number }
  | { type: 'areaChart';  xColumn: string; yColumns: string[]; filter: Record<string, unknown>; maxRows: number }
  | { type: 'pieChart';            column: string }
  | { type: 'discreteBarChart';    column: string }
  | { type: 'horizontalBarChart';  column: string }
  | { type: 'multiBarChart';   xField: string; yField: string; numericField: string | null }
  | { type: 'stackedBarChart'; xField: string; yField: string; numericField: string | null }
  | { type: 'scatterPlot'; xColumn: string; yColumn: string }
  | { type: 'radarChart';  numericColumns: string[]; groupColumn: string | null }
  | { type: 'boxPlotChart'; numericColumns: string[] };

interface Widget {
  id: string;
  name: string;
  config: WidgetConfig;
}
```

`ChartData` is derived at render time and never stored.

## Chart Registry

One entry per chart type — the single source of truth that replaces the `ChartRenderer`
switch, the per-chart `Sidebar` handlers, and the 10 modals.

```ts
interface ChartDef<C extends WidgetConfig> {
  type: C['type'];
  label: string;                                      // sidebar menu text
  transform: (rows: Row[], config: C) => ChartData;   // wraps existing dataAnalysis fns
  Component: ComponentType<{ data: ChartData }>;       // existing chart component
  fields: FieldDescriptor[];                           // drives the generic modal
  defaults: (a: DatasetAnalysis, rowCount: number) => Omit<C, 'type'>;
  validate: (c: C) => boolean;                         // enables "Draw"
  makeName: (c: C) => string;                          // auto widget name
}
```

Field descriptors drive the generic modal:

```ts
type FieldKind = 'single' | 'multi' | 'optional-single' | 'filter' | 'range';

type AnalysisListKey =
  | 'numericColumns'
  | 'barPieColumns'
  | 'lineChartXColumns'
  | 'lineFilterColumns';

interface FieldDescriptor {
  key: string;             // must be a key of the matching config variant
  label: string;
  kind: FieldKind;
  source?: AnalysisListKey;
  min?: number;            // 'multi' minimum (radar = 3)
  excludes?: string;       // 'single'/'multi' excludes another field's selected value (multibar Y != X)
}
```

The registry is declared `as const satisfies Record<ChartType, ChartDef<...>>`, and a
unit test asserts each `fields[].key` exists on its config variant.

## Render-time Derivation

A hook is the single seam where config becomes data. It is also the future hook point for
global cross-filtering (later it receives pre-filtered rows).

```ts
function useWidgetData(config: WidgetConfig): ChartData {
  const { state } = useDashboard();
  return useMemo(
    () => chartRegistry[config.type].transform(state.data ?? [], config),
    [state.data, config],
  );
}
```

`ChartRenderer` becomes registry-driven: look up `def = chartRegistry[config.type]` and
render `<def.Component data={useWidgetData(config)} />`. The `switch` is removed.

## Generic ConfigModal

`ConfigModal({ open, type, initialConfig?, onSubmit })` reads `chartRegistry[type].fields`
and renders one control per `kind`:

- `single` — radio list from `source`
- `multi` — checkbox set, honoring `min`
- `optional-single` — radio list plus a "None" option
- `filter` — radio set from `lineFilterColumns`
- `range` — slider over `0..rowCount`

Draw is disabled until `validate(config)` returns true. The same component handles both
**add** (seeded by `defaults`) and **edit** (seeded by `initialConfig`).

## Context / Reducer Changes

- `ADD_WIDGET` payload becomes `{ id, name, config }`.
- New `UPDATE_WIDGET` action `{ id, config }` replaces a widget's config and re-derives its
  name via `makeName`.
- Context value adds `addWidget(config)` and `updateWidget(id, config)`. `removeWidget`,
  `updateLayouts`, and `clearDashboard` are unchanged.

## Edit Flow

`WidgetCard` gains an edit button that opens `ConfigModal` with `type = config.type` and
`initialConfig = config`. On submit it dispatches `UPDATE_WIDGET`, and `useWidgetData`
re-derives. `DashboardPage` collapses its 9 chart-modal `useState` booleans into one
`{ open, type, editingId? }` state; the separate delete-dashboard modal state stays.

## Persistence — Clean Break

`saveDashboard` stores `{ widgets: [{ id, name, config }], layouts }`. The legacy AngularJS
migration block in `sessionStorageHelper.ts` is deleted. On load, each widget is validated
(string `id`/`name` and a `config` whose `type` is a known `ChartType`); invalid widgets are
dropped with a `console.warn`. The check is intentionally lightweight — it does not import the
chart registry into the storage layer — because the only writer is the typed `saveDashboard`,
and a config with a missing field renders an empty chart rather than crashing (transforms read
absent columns defensively). Raw-dataset persistence is unchanged.

## Behavior Changes (intentional)

- **Pie/Bar:** `PieBarModal` currently adds a widget on checkbox tick and auto-picks pie vs.
  bar by cardinality (>4 unique → bar, else pie). In the new model the user picks the chart
  type explicitly, then a column, then Draw. The cardinality heuristic is retained only as
  the default *suggested* type, not an automatic decision.
- **Multi/Stacked bar:** the two-step reveal (pick X, then Y excluding X) becomes two
  selectors shown together with an "X ≠ Y" validation (via `excludes`).

Both are consistent with replace-don't-deprecate and remove special-case interaction code.

## Files

- **New:** `src/charts/chartRegistry.ts`, `src/hooks/useWidgetData.ts`,
  `src/components/modals/ConfigModal.tsx`
- **Changed:** `src/types/index.ts`, `src/context/DashboardContext.tsx`,
  `src/components/charts/ChartRenderer.tsx`,
  `src/components/dashboard/WidgetCard.tsx`,
  `src/components/dashboard/DashboardPage.tsx`,
  `src/components/layout/Sidebar.tsx`, `src/utils/sessionStorageHelper.ts`,
  `src/utils/dataAnalysis.ts` (transformer signatures become `(rows, config)`)
- **Deleted:** the 9 per-chart modal files — `LineChartModal`, `AreaChartModal`,
  `PieBarModal`, `MultiBarChartModal`, `StackedBarChartModal`, `HorizontalBarModal`,
  `BoxPlotModal`, `ScatterPlotModal`, `RadarChartModal`. The base `Modal.tsx` and
  `DeleteDashboardModal.tsx` are retained.

## Error Handling & Edge Cases

- A dataset with no valid columns for a chart type disables that type in the sidebar
  (its `defaults` produce an unsatisfiable config; `validate` stays false).
- A config that references a column absent from the current data (e.g. after a new upload)
  is guarded inside `transform`; the widget renders an empty state rather than crashing.
- Malformed persisted widgets are dropped on load (see Persistence).

## Testing (behavior-first)

- **Registry integrity:** every `ChartType` has an entry; every `fields[].key` exists on
  its config variant (compile-time `satisfies` + runtime test).
- **Behavior preservation (golden):** for a fixed dataset + config, `transform` output
  equals the previously baked output, proving structure changed but results did not.
  Existing `dataAnalysis.test.ts` and `chartDataTransformers.test.ts` stay green.
- **Reducer:** `ADD_WIDGET`, `UPDATE_WIDGET`, and restore-with-malformed-widget-dropped.
- **Persistence:** config round-trip; legacy/baked widget dropped on load.
- **Integration** (`integration.test.tsx`, updated to the new flow): open ConfigModal →
  select fields → Draw → widget renders; edit → change a field → chart re-derives.

## Out of Scope (future, unlocked by this work)

- Global filter bar / cross-filtering (reuses `useWidgetData` with pre-filtered rows).
- Multi-dashboard, export/import config, AI chart suggestions.
</content>
</invoke>
