# Titles & Annotations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add editable chart titles, an editable dashboard title + description, and note widgets placed in the grid.

**Architecture:** `Widget.name` becomes an optional override (display title falls back to an auto-generated name via a `widgetTitle` helper). A reusable `InlineEdit` component powers click-to-edit for all titles and the dashboard description. Notes are a parallel widget kind (`{type:'note', text}` in `WidgetConfig`) — `WidgetCard` branches to an inline-editable `NoteWidget` for them, while charts continue through the registry. Dashboard `title`/`description` are added to `DashboardState` and persisted alongside widgets/layouts.

**Tech Stack:** React 19, TypeScript 5.9 (strict, `noUncheckedIndexedAccess`), Vite, Recharts, react-grid-layout, Vitest + Testing Library. Spec: `docs/superpowers/specs/2026-06-13-titles-annotations-design.md`.

---

## File Structure

**New files**
- `src/components/common/InlineEdit.tsx` — reusable click-to-edit text/textarea.
- `src/widgets/widgetTitle.ts` — `defaultName(config)` + `widgetTitle(widget)` helpers.
- `src/components/dashboard/NoteWidget.tsx` — inline-editable note body.

**Modified files**
- `src/types/index.ts` — `Widget.name?`, `note` variant + `ChartConfig`, new actions, `title`/`description` on state.
- `src/context/DashboardContext.tsx` — reducer cases + `renameWidget`/`setDashboardTitle`/`setDashboardDescription`; `addWidget`/`updateWidget` adjustments.
- `src/hooks/useDashboardPersistence.ts` — `useAutoSave` + `restoreSession` carry title/description.
- `src/utils/sessionStorageHelper.ts` — store/validate title + description + note widgets.
- `src/components/charts/ChartRenderer.tsx` — take a narrowed `ChartConfig`.
- `src/components/dashboard/WidgetCard.tsx` — inline title rename; chart-vs-note branch.
- `src/components/dashboard/DashboardGrid.tsx` — thread rename + note-update handlers.
- `src/components/dashboard/DashboardPage.tsx` — editable dashboard title + description; "Add note" wiring.
- `src/components/layout/Sidebar.tsx` — "Add note" button via `onAddNote`.
- `src/test/integration.test.tsx` — new flows.

**Task order:** 1 (InlineEdit, additive) → 2 (optional-name model + rename, coordinated) → 3 (dashboard title + description) → 4 (note widgets). Each task ends green.

**Verification commands** (repo root):
- Types: `npx tsc -b --noEmit`
- Lint: `npm run lint`
- Tests: `npm run test -- --run` (single file: append the path)

---

## Task 1: InlineEdit component

**Files:**
- Create: `src/components/common/InlineEdit.tsx`
- Test: `src/components/common/InlineEdit.test.tsx`

- [ ] **Step 1: Write the failing tests**

Create `src/components/common/InlineEdit.test.tsx`:

```tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import InlineEdit from './InlineEdit';

describe('InlineEdit', () => {
  it('shows the value and commits a change on blur', () => {
    const onCommit = vi.fn();
    render(<InlineEdit value="Hello" onCommit={onCommit} ariaLabel="title" />);
    fireEvent.click(screen.getByText('Hello'));
    const input = screen.getByLabelText('title');
    fireEvent.change(input, { target: { value: 'World' } });
    fireEvent.blur(input);
    expect(onCommit).toHaveBeenCalledWith('World');
  });

  it('does not commit when the value is unchanged', () => {
    const onCommit = vi.fn();
    render(<InlineEdit value="Hello" onCommit={onCommit} ariaLabel="title" />);
    fireEvent.click(screen.getByText('Hello'));
    fireEvent.blur(screen.getByLabelText('title'));
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('cancels on Escape without committing', () => {
    const onCommit = vi.fn();
    render(<InlineEdit value="Hello" onCommit={onCommit} ariaLabel="title" />);
    fireEvent.click(screen.getByText('Hello'));
    const input = screen.getByLabelText('title');
    fireEvent.change(input, { target: { value: 'World' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('shows a placeholder when the value is empty', () => {
    render(<InlineEdit value="" onCommit={() => {}} ariaLabel="title" placeholder="Untitled" />);
    expect(screen.getByText('Untitled')).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm run test -- --run src/components/common/InlineEdit.test.tsx`
Expected: FAIL — module `./InlineEdit` not found.

- [ ] **Step 3: Implement the component**

Create `src/components/common/InlineEdit.tsx`:

```tsx
import { useState } from 'react';

interface Props {
  value: string;
  onCommit: (value: string) => void;
  ariaLabel: string;
  multiline?: boolean;
  placeholder?: string;
  displayClassName?: string;
  inputClassName?: string;
}

export default function InlineEdit({
  value,
  onCommit,
  ariaLabel,
  multiline = false,
  placeholder = '',
  displayClassName = '',
  inputClassName = '',
}: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);

  const start = () => {
    setDraft(value);
    setEditing(true);
  };

  const commit = () => {
    setEditing(false);
    if (draft !== value) onCommit(draft);
  };

  const cancel = () => {
    setEditing(false);
    setDraft(value);
  };

  const stop = (e: React.MouseEvent) => e.stopPropagation();

  if (editing) {
    if (multiline) {
      return (
        <textarea
          autoFocus
          aria-label={ariaLabel}
          className={inputClassName}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onMouseDown={stop}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              cancel();
            }
          }}
        />
      );
    }
    return (
      <input
        autoFocus
        type="text"
        aria-label={ariaLabel}
        className={inputClassName}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onMouseDown={stop}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commit();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            cancel();
          }
        }}
      />
    );
  }

  return (
    <span
      role="button"
      tabIndex={0}
      className={displayClassName}
      onMouseDown={stop}
      onClick={start}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          start();
        }
      }}
    >
      {value || <span className="text-gray-400">{placeholder}</span>}
    </span>
  );
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm run test -- --run src/components/common/InlineEdit.test.tsx`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/components/common/InlineEdit.tsx src/components/common/InlineEdit.test.tsx
git commit -m "Add reusable InlineEdit component"
```

---

## Task 2: Optional-name model, widgetTitle, and chart rename

**Files:**
- Modify: `src/types/index.ts`
- Create: `src/widgets/widgetTitle.ts`
- Test: `src/widgets/widgetTitle.test.ts`
- Modify: `src/context/DashboardContext.tsx`
- Modify: `src/utils/sessionStorageHelper.ts`
- Modify: `src/components/dashboard/WidgetCard.tsx`
- Modify: `src/components/dashboard/DashboardGrid.tsx`
- Modify: `src/components/dashboard/DashboardPage.tsx`
- Test: `src/test/integration.test.tsx`

> Coordinated change — `tsc` may be red mid-task. Apply all steps, then verify all three gates green before committing.

- [ ] **Step 1: Make `Widget.name` optional and add the rename action**

In `src/types/index.ts`, replace the `Widget` interface (lines 76–80) with:

```ts
export interface Widget {
  id: string;
  config: WidgetConfig;
  name?: string;
}
```

Replace the `UPDATE_WIDGET` line and add `RENAME_WIDGET` in `DashboardAction`:

```ts
  | { type: 'ADD_WIDGET'; payload: Widget }
  | { type: 'UPDATE_WIDGET'; payload: { id: string; config: WidgetConfig } }
  | { type: 'RENAME_WIDGET'; payload: { id: string; name: string } }
```

- [ ] **Step 2: Write the failing `widgetTitle` test**

Create `src/widgets/widgetTitle.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { widgetTitle, defaultName } from './widgetTitle';
import type { Widget } from '@/types';

describe('widgetTitle', () => {
  it('falls back to the auto name for a chart with no override', () => {
    const widget: Widget = { id: '1', config: { type: 'pieChart', column: 'gender' } };
    expect(widgetTitle(widget)).toBe('Pie Chart for gender');
  });

  it('uses the custom name when present', () => {
    const widget: Widget = { id: '1', name: 'My Pie', config: { type: 'pieChart', column: 'gender' } };
    expect(widgetTitle(widget)).toBe('My Pie');
  });
});

describe('defaultName', () => {
  it('names a scatter plot from its columns', () => {
    expect(defaultName({ type: 'scatterPlot', xColumn: 'age', yColumn: 'score' })).toBe('age vs score');
  });
});
```

- [ ] **Step 3: Run the test to verify it fails**

Run: `npm run test -- --run src/widgets/widgetTitle.test.ts`
Expected: FAIL — module `./widgetTitle` not found.

- [ ] **Step 4: Implement `widgetTitle`**

Create `src/widgets/widgetTitle.ts`:

```ts
import type { Widget, WidgetConfig } from '@/types';
import { makeWidgetName } from '@/charts/chartRegistry';

/** The auto-generated name for a widget config (no user override). */
export function defaultName(config: WidgetConfig): string {
  return makeWidgetName(config);
}

/** The title shown for a widget: the user override if set, else the auto name. */
export function widgetTitle(widget: Widget): string {
  return widget.name ?? defaultName(widget.config);
}
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `npm run test -- --run src/widgets/widgetTitle.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 6: Update the context — reducer, `addWidget`, `updateWidget`, `renameWidget`**

In `src/context/DashboardContext.tsx`:

Remove the now-unused `makeWidgetName` import (line 16) — delete the line `import { makeWidgetName } from '@/charts/chartRegistry';`.

Replace the `UPDATE_WIDGET` reducer case (lines 38–44) with:

```ts
    case 'UPDATE_WIDGET':
      return {
        ...state,
        widgets: state.widgets.map((w) =>
          w.id === action.payload.id ? { ...w, config: action.payload.config } : w
        ),
      };
    case 'RENAME_WIDGET':
      return {
        ...state,
        widgets: state.widgets.map((w) => {
          if (w.id !== action.payload.id) return w;
          const name = action.payload.name.trim();
          if (name === '') {
            const { name: _drop, ...rest } = w;
            return rest;
          }
          return { ...w, name };
        }),
      };
```

Add `renameWidget` to the `DashboardContextValue` interface (after `updateWidget`):

```ts
  renameWidget: (id: string, name: string) => void;
```

Replace the `addWidget` callback (lines 109–118) with a version that does not set a name:

```ts
  const addWidget = useCallback(
    (config: WidgetConfig) => {
      const id = crypto.randomUUID();
      const layoutItem = createLayoutItem(id, state.layouts);
      dispatch({ type: 'ADD_WIDGET', payload: { id, config } });
      dispatch({ type: 'UPDATE_LAYOUTS', payload: [...state.layouts, layoutItem] });
    },
    [createLayoutItem, state.layouts]
  );
```

Replace the `updateWidget` callback (lines 120–125) with:

```ts
  const updateWidget = useCallback((id: string, config: WidgetConfig) => {
    dispatch({ type: 'UPDATE_WIDGET', payload: { id, config } });
  }, []);
```

Add the `renameWidget` callback after `updateWidget`:

```ts
  const renameWidget = useCallback((id: string, name: string) => {
    dispatch({ type: 'RENAME_WIDGET', payload: { id, name } });
  }, []);
```

Add `renameWidget` to the provider `value={{ ... }}` object (after `updateWidget`).

- [ ] **Step 7: Relax the persistence validator (`name` is optional)**

In `src/utils/sessionStorageHelper.ts`, replace the `isValidWidget` line that checks `name` (line 53):

```ts
  if (typeof w.id !== 'string' || typeof w.name !== 'string') return false;
```

with:

```ts
  if (typeof w.id !== 'string') return false;
  if (w.name !== undefined && typeof w.name !== 'string') return false;
```

- [ ] **Step 8: Render the editable title in `WidgetCard`**

Replace the entire contents of `src/components/dashboard/WidgetCard.tsx` with:

```tsx
import type { Widget } from '@/types';
import ChartRenderer from '@/components/charts/ChartRenderer';
import InlineEdit from '@/components/common/InlineEdit';
import { widgetTitle } from '@/widgets/widgetTitle';

interface Props {
  widget: Widget;
  onRemove: (id: string) => void;
  onEdit: (id: string) => void;
  onRename: (id: string, name: string) => void;
}

export default function WidgetCard({ widget, onRemove, onEdit, onRename }: Props) {
  return (
    <div className="widget-card h-full border border-gray-300 bg-white relative pt-9">
      {/* Header - drag handle */}
      <div className="drag-handle bg-gray-200 px-2.5 border border-gray-300 cursor-move absolute w-full h-9 top-0 left-0 flex items-center justify-between">
        <InlineEdit
          value={widgetTitle(widget)}
          onCommit={(name) => onRename(widget.id, name)}
          ariaLabel="Rename widget"
          placeholder="Untitled"
          displayClassName="text-sm font-medium truncate flex-1 cursor-text"
          inputClassName="text-sm font-medium flex-1 border rounded px-1"
        />
        <div className="flex items-center gap-2 ml-2">
          <button
            type="button"
            onClick={() => onEdit(widget.id)}
            className="text-gray-400 hover:text-blue-500 text-sm leading-none"
            title="Edit chart"
          >
            &#9998;
          </button>
          <button
            type="button"
            onClick={() => onRemove(widget.id)}
            className="text-gray-400 hover:text-red-500 text-lg leading-none"
            title="Remove chart"
          >
            &times;
          </button>
        </div>
      </div>

      {/* Chart content */}
      <div className="h-[calc(100%-36px)] p-1">
        <ChartRenderer widget={widget} />
      </div>
    </div>
  );
}
```

- [ ] **Step 9: Thread `onRenameWidget` through `DashboardGrid`**

In `src/components/dashboard/DashboardGrid.tsx`, add to the `Props` interface (after `onEditWidget`):

```tsx
  onRenameWidget: (id: string, name: string) => void;
```

Add `onRenameWidget` to the destructured params, and pass it to `WidgetCard`:

```tsx
              <WidgetCard
                widget={widget}
                onRemove={onRemoveWidget}
                onEdit={onEditWidget}
                onRename={onRenameWidget}
              />
```

- [ ] **Step 10: Wire `renameWidget` in `DashboardPage`**

In `src/components/dashboard/DashboardPage.tsx`, pull `renameWidget` from the context destructure:

```tsx
  const { state, addWidget, updateWidget, renameWidget, removeWidget, updateLayouts, clearDashboard } = useDashboard();
```

Pass it to `<DashboardGrid>` (alongside `onEditWidget`):

```tsx
              onEditWidget={openEdit}
              onRenameWidget={renameWidget}
```

- [ ] **Step 11: Add integration coverage for rename**

In `src/test/integration.test.tsx`, append a new describe block:

```tsx
describe('Integration: Rename chart', () => {
  it('keeps a custom title after editing the chart config', async () => {
    const { container } = renderDashboard();
    uploadFile(container);

    // Create a pie chart for gender
    await waitFor(() => expect(screen.getByText('Pie Chart')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Pie Chart'));
    await waitFor(() => expect(screen.getByText('gender')).toBeInTheDocument());
    fireEvent.click(screen.getByText('gender').closest('label')!.querySelector('input')!);
    fireEvent.click(screen.getByText('Draw'));
    await waitFor(() => expect(screen.getByText('Pie Chart for gender')).toBeInTheDocument());

    // Rename it
    fireEvent.click(screen.getByText('Pie Chart for gender'));
    const input = screen.getByLabelText('Rename widget');
    fireEvent.change(input, { target: { value: 'My Pie' } });
    fireEvent.blur(input);
    await waitFor(() => expect(screen.getByText('My Pie')).toBeInTheDocument());

    // Edit its column to city — custom title must survive
    fireEvent.click(screen.getByTitle('Edit chart'));
    await waitFor(() => expect(screen.getByText('Pie Chart settings')).toBeInTheDocument());
    fireEvent.click(screen.getByText('city').closest('label')!.querySelector('input')!);
    fireEvent.click(screen.getByText('Draw'));

    await waitFor(() => {
      expect(screen.getByText('My Pie')).toBeInTheDocument();
      expect(screen.queryByText('Pie Chart for city')).not.toBeInTheDocument();
    });
  });
});
```

> The existing "Integration: Edit widget" test (no rename) still passes: with no override, `widgetTitle` falls back to `makeWidgetName`, so the title still auto-updates gender → city.

- [ ] **Step 12: Verify all three gates green, then commit**

```bash
npx tsc -b --noEmit
npm run lint
npm run test -- --run
```

Expected: all PASS. If `makeWidgetName` is reported as an unused import anywhere, remove it (it now lives only in `widgetTitle.ts`).

```bash
git add -A
git commit -m "Make widget name an editable override with inline rename"
```

---

## Task 3: Dashboard title and description

**Files:**
- Modify: `src/types/index.ts`
- Modify: `src/utils/sessionStorageHelper.ts`
- Modify: `src/hooks/useDashboardPersistence.ts`
- Modify: `src/context/DashboardContext.tsx`
- Modify: `src/components/dashboard/DashboardPage.tsx`
- Test: `src/test/integration.test.tsx`

- [ ] **Step 1: Add `title`/`description` to state and actions**

In `src/types/index.ts`, replace the `DashboardState` interface with:

```ts
export interface DashboardState {
  data: Record<string, unknown>[] | null;
  widgets: Widget[];
  layouts: LayoutItem[];
  analysis: DatasetAnalysis | null;
  title: string;
  description: string;
}
```

Add two actions and extend the `RESTORE_DASHBOARD` payload in `DashboardAction`:

```ts
  | { type: 'SET_DASHBOARD_TITLE'; payload: string }
  | { type: 'SET_DASHBOARD_DESCRIPTION'; payload: string }
  | { type: 'RESTORE_DASHBOARD'; payload: { data: Record<string, unknown>[]; widgets: Widget[]; layouts: LayoutItem[]; title: string; description: string } }
```

(Replace the existing `RESTORE_DASHBOARD` line; add the two `SET_*` lines.)

- [ ] **Step 2: Persist title + description**

In `src/utils/sessionStorageHelper.ts`:

Replace the `StoredDashboard` interface (lines 10–13) with:

```ts
interface StoredDashboard {
  title: string;
  description: string;
  widgets: Widget[];
  layouts: LayoutItem[];
}
```

Replace `saveDashboard` (lines 43–46) with:

```ts
export function saveDashboard(
  title: string,
  description: string,
  widgets: Widget[],
  layouts: LayoutItem[]
): void {
  const payload: StoredDashboard = { title, description, widgets, layouts };
  sessionStorage.setItem(KEYS.dashboard, JSON.stringify(payload));
}
```

Replace the `loadDashboard` body's parse + return (the `try` block, lines 64–76) with one that reads title/description:

```ts
  try {
    const parsed = JSON.parse(raw) as {
      title?: unknown;
      description?: unknown;
      widgets?: unknown[];
      layouts?: LayoutItem[];
    };
    const widgets = (parsed.widgets ?? []).filter((w) => {
      const ok = isValidWidget(w);
      if (!ok) {
        console.warn('Dropping incompatible stored widget', w);
      }
      return ok;
    }) as Widget[];
    return {
      title: typeof parsed.title === 'string' ? parsed.title : '',
      description: typeof parsed.description === 'string' ? parsed.description : '',
      widgets,
      layouts: parsed.layouts ?? [],
    };
  } catch {
    return null;
  }
```

- [ ] **Step 3: Carry title/description through the persistence hook**

In `src/hooks/useDashboardPersistence.ts`:

Update the `PersistenceResult` `restoreSession` return type and the `useAutoSave` signature. Replace the `restoreSession` implementation (lines 23–31) with:

```ts
  const restoreSession = useCallback(() => {
    const data = loadData();
    const dashboard = loadDashboard();
    return {
      data,
      widgets: dashboard?.widgets ?? [],
      layouts: dashboard?.layouts ?? [],
      title: dashboard?.title ?? '',
      description: dashboard?.description ?? '',
    };
  }, []);
```

Update the `PersistenceResult` interface's `restoreSession` field to include `title: string; description: string` in its return object, and remove the now-unused `persistWidgets` if the compiler flags it (it is not used by the provider). Replace the `useAutoSave` function (lines 54–64) with:

```ts
export function useAutoSave(
  title: string,
  description: string,
  widgets: Widget[],
  layouts: LayoutItem[],
  hasData: boolean
): void {
  useEffect(() => {
    if (hasData) {
      saveDashboard(title, description, widgets, layouts);
    }
  }, [title, description, widgets, layouts, hasData]);
}
```

> If `persistWidgets` becomes an unused export and the linter flags it, delete it and its interface field. If it does not flag, leave it.

- [ ] **Step 4: Wire reducer cases, restore, autosave, and context methods**

In `src/context/DashboardContext.tsx`:

Add `title: ''` and `description: ''` to `initialState`:

```ts
const initialState: DashboardState = {
  data: null,
  widgets: [],
  layouts: [],
  analysis: null,
  title: '',
  description: '',
};
```

Add the two reducer cases (after `UPDATE_LAYOUTS`):

```ts
    case 'SET_DASHBOARD_TITLE':
      return { ...state, title: action.payload };
    case 'SET_DASHBOARD_DESCRIPTION':
      return { ...state, description: action.payload };
```

Replace the `RESTORE_DASHBOARD` reducer case to carry title/description:

```ts
    case 'RESTORE_DASHBOARD': {
      const analysis = analyzeColumns(action.payload.data);
      return {
        data: action.payload.data,
        widgets: action.payload.widgets,
        layouts: action.payload.layouts,
        analysis,
        title: action.payload.title,
        description: action.payload.description,
      };
    }
```

Update the restore effect to read + dispatch the new fields:

```ts
  useEffect(() => {
    const { data, widgets, layouts, title, description } = restoreSession();
    if (data && data.length > 0) {
      dispatch({
        type: 'RESTORE_DASHBOARD',
        payload: { data, widgets, layouts, title, description },
      });
    }
  }, [restoreSession]);
```

Update the `useAutoSave` call:

```ts
  useAutoSave(state.title, state.description, state.widgets, state.layouts, state.data !== null);
```

Add to the `DashboardContextValue` interface:

```ts
  setDashboardTitle: (title: string) => void;
  setDashboardDescription: (description: string) => void;
```

Add the callbacks (after `renameWidget`):

```ts
  const setDashboardTitle = useCallback((title: string) => {
    dispatch({ type: 'SET_DASHBOARD_TITLE', payload: title });
  }, []);

  const setDashboardDescription = useCallback((description: string) => {
    dispatch({ type: 'SET_DASHBOARD_DESCRIPTION', payload: description });
  }, []);
```

Add both to the provider `value={{ ... }}` object.

- [ ] **Step 5: Render the editable title + description in `DashboardPage`**

In `src/components/dashboard/DashboardPage.tsx`:

Add `InlineEdit` to the imports:

```tsx
import InlineEdit from '@/components/common/InlineEdit';
```

Pull the setters from context:

```tsx
  const { state, addWidget, updateWidget, renameWidget, removeWidget, updateLayouts, clearDashboard, setDashboardTitle, setDashboardDescription } = useDashboard();
```

Replace the `<h3 className="text-xl font-semibold mb-2">Dashboard</h3>` line with:

```tsx
            <InlineEdit
              value={state.title}
              onCommit={setDashboardTitle}
              ariaLabel="Dashboard title"
              placeholder="Untitled dashboard"
              displayClassName="text-xl font-semibold mb-1 block cursor-text"
              inputClassName="text-xl font-semibold mb-1 block w-full border rounded px-1"
            />
            <InlineEdit
              value={state.description}
              onCommit={setDashboardDescription}
              ariaLabel="Dashboard description"
              multiline
              placeholder="Add notes…"
              displayClassName="text-sm text-gray-600 mb-3 block cursor-text whitespace-pre-wrap"
              inputClassName="text-sm text-gray-600 mb-3 block w-full border rounded px-1"
            />
```

- [ ] **Step 6: Add integration coverage**

In `src/test/integration.test.tsx`, append:

```tsx
describe('Integration: Dashboard title and description', () => {
  it('persists the title and description across a remount', async () => {
    const { container, unmount } = renderDashboard();
    uploadFile(container);

    await waitFor(() => expect(screen.getByText('Untitled dashboard')).toBeInTheDocument());

    fireEvent.click(screen.getByText('Untitled dashboard'));
    const titleInput = screen.getByLabelText('Dashboard title');
    fireEvent.change(titleInput, { target: { value: 'Sales 2026' } });
    fireEvent.blur(titleInput);
    await waitFor(() => expect(screen.getByText('Sales 2026')).toBeInTheDocument());

    fireEvent.click(screen.getByText('Add notes…'));
    const descInput = screen.getByLabelText('Dashboard description');
    fireEvent.change(descInput, { target: { value: 'Regional sales tracker' } });
    fireEvent.blur(descInput);
    await waitFor(() => expect(screen.getByText('Regional sales tracker')).toBeInTheDocument());

    // Remount — restores from sessionStorage
    unmount();
    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText('Sales 2026')).toBeInTheDocument();
      expect(screen.getByText('Regional sales tracker')).toBeInTheDocument();
    });
  });
});
```

> The existing "shows sidebar and dashboard after file upload" test still passes: it asserts `getAllByText('Dashboard').length >= 2` (the sidebar header + tab), and the `<h3>Dashboard</h3>` it used to also match is now the editable "Untitled dashboard" — still ≥ 2.

- [ ] **Step 7: Verify all three gates green, then commit**

```bash
npx tsc -b --noEmit
npm run lint
npm run test -- --run
```

Expected: all PASS.

```bash
git add -A
git commit -m "Add editable dashboard title and description"
```

---

## Task 4: Note widgets

**Files:**
- Modify: `src/types/index.ts`
- Modify: `src/widgets/widgetTitle.ts`
- Create: `src/components/dashboard/NoteWidget.tsx`
- Modify: `src/components/charts/ChartRenderer.tsx`
- Modify: `src/hooks/useWidgetData.ts`
- Modify: `src/charts/chartRegistry.tsx`
- Modify: `src/components/dashboard/WidgetCard.tsx`
- Modify: `src/components/dashboard/DashboardGrid.tsx`
- Modify: `src/components/dashboard/DashboardPage.tsx`
- Modify: `src/components/layout/Sidebar.tsx`
- Modify: `src/utils/sessionStorageHelper.ts`
- Test: `src/test/integration.test.tsx`

- [ ] **Step 1: Add the `note` variant and a `ChartConfig` alias**

In `src/types/index.ts`, add the note variant to `WidgetConfig` (after the `boxPlotChart` line) and a `ChartConfig` alias after the union:

```ts
  | { type: 'boxPlotChart'; numericColumns: string[] }
  | { type: 'note'; text: string };

/** Chart configs only (every WidgetConfig except notes). */
export type ChartConfig = Exclude<WidgetConfig, { type: 'note' }>;
```

- [ ] **Step 2: Narrow the chart-data path to `ChartConfig`**

In `src/charts/chartRegistry.tsx`, change `deriveChartData` to accept `ChartConfig` (import it from `@/types`):

```ts
export function deriveChartData(rows: Row[], config: ChartConfig): ChartData {
  const def = chartRegistry[config.type];
  return (def.transform as (rows: Row[], c: ChartConfig) => ChartData)(rows, config);
}
```

Add `ChartConfig` to the existing `import type { ... } from '@/types'` list. (`makeWidgetName` and `isConfigValid` keep their `WidgetConfig` parameter — they are only ever called with chart configs, and `WidgetConfig` is a wider, still-valid input.)

In `src/hooks/useWidgetData.ts`, change the parameter type to `ChartConfig`:

```ts
import type { ChartConfig, ChartData } from '@/types';
import { useDashboard } from '@/context/DashboardContext';
import { deriveChartData } from '@/charts/chartRegistry';
import { useMemo } from 'react';

export function useWidgetData(config: ChartConfig): ChartData {
  const { state } = useDashboard();
  return useMemo(
    () => deriveChartData(state.data ?? [], config),
    [state.data, config]
  );
}
```

- [ ] **Step 3: `ChartRenderer` takes a `ChartConfig`**

Replace the entire contents of `src/components/charts/ChartRenderer.tsx` with:

```tsx
import type { ChartConfig } from '@/types';
import { chartRegistry } from '@/charts/chartRegistry';
import { useWidgetData } from '@/hooks/useWidgetData';

interface Props {
  config: ChartConfig;
}

export default function ChartRenderer({ config }: Props) {
  const def = chartRegistry[config.type];
  const data = useWidgetData(config);
  return <def.Component data={data} />;
}
```

- [ ] **Step 4: Extend `widgetTitle` for notes**

In `src/widgets/widgetTitle.ts`, replace `defaultName` with a note-aware version:

```ts
export function defaultName(config: WidgetConfig): string {
  if (config.type === 'note') return 'Note';
  return makeWidgetName(config);
}
```

- [ ] **Step 5: Write the failing `widgetTitle` note test**

In `src/widgets/widgetTitle.test.ts`, add to the `defaultName` describe block:

```ts
  it('names a note "Note"', () => {
    expect(defaultName({ type: 'note', text: 'hi' })).toBe('Note');
  });
```

Run: `npm run test -- --run src/widgets/widgetTitle.test.ts`
Expected: PASS (the implementation from Step 4 already covers it).

- [ ] **Step 6: Create `NoteWidget`**

Create `src/components/dashboard/NoteWidget.tsx`:

```tsx
import InlineEdit from '@/components/common/InlineEdit';

interface Props {
  text: string;
  onChange: (text: string) => void;
}

export default function NoteWidget({ text, onChange }: Props) {
  return (
    <div className="h-full overflow-auto p-2 text-sm text-gray-800">
      <InlineEdit
        value={text}
        onCommit={onChange}
        multiline
        ariaLabel="Edit note"
        placeholder="Empty note — click to edit"
        displayClassName="block w-full cursor-text whitespace-pre-wrap"
        inputClassName="block w-full h-full min-h-24 resize-none border rounded p-1 text-sm"
      />
    </div>
  );
}
```

- [ ] **Step 7: Branch `WidgetCard` between chart and note**

In `src/components/dashboard/WidgetCard.tsx`:

Add imports:

```tsx
import NoteWidget from './NoteWidget';
```

Add `onUpdateNote` to `Props`:

```tsx
  onUpdateNote: (id: string, text: string) => void;
```

Add `onUpdateNote` to the destructured params. Replace the edit `<button>` (the pencil) so it only renders for charts — wrap it:

```tsx
          {widget.config.type !== 'note' && (
            <button
              type="button"
              onClick={() => onEdit(widget.id)}
              className="text-gray-400 hover:text-blue-500 text-sm leading-none"
              title="Edit chart"
            >
              &#9998;
            </button>
          )}
```

Replace the chart content body (`<ChartRenderer widget={widget} />`) with a branch:

```tsx
      <div className="h-[calc(100%-36px)] p-1">
        {widget.config.type === 'note' ? (
          <NoteWidget
            text={widget.config.text}
            onChange={(text) => onUpdateNote(widget.id, text)}
          />
        ) : (
          <ChartRenderer config={widget.config} />
        )}
      </div>
```

(In the `else` branch `widget.config` is narrowed to `ChartConfig`, so `<ChartRenderer config={widget.config} />` type-checks.)

- [ ] **Step 8: Thread `onUpdateNote` through `DashboardGrid`**

In `src/components/dashboard/DashboardGrid.tsx`, add to `Props` (after `onRenameWidget`):

```tsx
  onUpdateNote: (id: string, text: string) => void;
```

Add `onUpdateNote` to the destructured params, and pass it to `WidgetCard`:

```tsx
                onUpdateNote={onUpdateNote}
```

- [ ] **Step 9: Add the "Add note" button to `Sidebar`**

In `src/components/layout/Sidebar.tsx`, add `onAddNote` to `SidebarProps`:

```tsx
  onAddNote: () => void;
```

Add `onAddNote` to the destructured params. After the `{CHART_TYPES.map(...)}` block (the chart-creation buttons), add:

```tsx
        <li className="h-10">
          <button onClick={onAddNote} className={btnClass} style={{ width: 250 }}>
            Add note
          </button>
        </li>
```

- [ ] **Step 10: Wire note creation + updates in `DashboardPage`**

In `src/components/dashboard/DashboardPage.tsx`:

Pass `onAddNote` to `<Sidebar>`:

```tsx
        onAddNote={() => addWidget({ type: 'note', text: '' })}
```

Pass `onUpdateNote` to `<DashboardGrid>`:

```tsx
              onUpdateNote={(id, text) => updateWidget(id, { type: 'note', text })}
```

- [ ] **Step 11: Accept notes in persistence (+ coerce missing text)**

In `src/utils/sessionStorageHelper.ts`:

Change the known-types set to include notes:

```ts
const KNOWN_TYPES = new Set<string>([...CHART_TYPES, 'note']);
```

In `loadDashboard`, after the `widgets` filter and before the `return`, normalize note text:

```ts
    const normalized = widgets.map((w) =>
      w.config.type === 'note' && typeof (w.config as { text?: unknown }).text !== 'string'
        ? { ...w, config: { type: 'note' as const, text: '' } }
        : w
    );
```

and return `widgets: normalized` instead of `widgets`.

- [ ] **Step 12: Add integration coverage for notes**

In `src/test/integration.test.tsx`, append:

```tsx
describe('Integration: Note widget', () => {
  it('adds a note, edits its text, and persists it', async () => {
    const { container, unmount } = renderDashboard();
    uploadFile(container);

    await waitFor(() => expect(screen.getByText('Add note')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Add note'));

    await waitFor(() => expect(screen.getByText('Empty note — click to edit')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Empty note — click to edit'));
    const textarea = screen.getByLabelText('Edit note');
    fireEvent.change(textarea, { target: { value: 'Q3 up 12%' } });
    fireEvent.blur(textarea);
    await waitFor(() => expect(screen.getByText('Q3 up 12%')).toBeInTheDocument());

    unmount();
    renderDashboard();
    await waitFor(() => expect(screen.getByText('Q3 up 12%')).toBeInTheDocument());
  });
});
```

- [ ] **Step 13: Verify all three gates green, then commit**

```bash
npx tsc -b --noEmit
npm run lint
npm run test -- --run
```

Expected: all PASS.

```bash
git add -A
git commit -m "Add note widgets to the dashboard grid"
```

---

## Self-Review (completed by plan author)

**Spec coverage:** editable chart titles (Task 2: optional-name model + InlineEdit rename) · editable dashboard title (Task 3) · dashboard description (Task 3) · note widgets (Task 4: `note` variant, `NoteWidget`, sidebar button, branch) · inline editing pattern (Task 1 `InlineEdit`, reused everywhere) · note-as-parallel-kind with charts on the registry (Task 4 `ChartConfig` narrowing) · custom-name preservation + empty-rename clears override (Task 2 reducer) · plain-text notes, no dependency (Task 4) · persistence of title/description/notes + missing-text coercion (Tasks 3–4) · error/edge cases (empty note placeholder, empty rename, drag `stopPropagation` in `InlineEdit`) · behavior-first tests at each task.

**Placeholder scan:** none — every code step shows complete code and exact commands.

**Type consistency:** `Widget { id, config, name? }`, `WidgetConfig` (+`note`), `ChartConfig = Exclude<…>`, actions `UPDATE_WIDGET {id,config}` / `RENAME_WIDGET {id,name}` / `SET_DASHBOARD_TITLE` / `SET_DASHBOARD_DESCRIPTION`, context `addWidget(config)` / `updateWidget(id,config)` / `renameWidget(id,name)` / `setDashboardTitle` / `setDashboardDescription`, helpers `defaultName(config)` / `widgetTitle(widget)`, props `onRename` / `onRenameWidget` / `onUpdateNote` / `onAddNote`, `ChartRenderer({config})`, `useWidgetData(config: ChartConfig)`, `saveDashboard(title, description, widgets, layouts)`, `useAutoSave(title, description, widgets, layouts, hasData)` — all consistent across tasks.

**Known residual:** `ChartRenderer` prop changes from `widget` to `config` in Task 4; its only caller (`WidgetCard`) is updated in the same task. The existing Task-6 edit test stays green because a non-renamed chart's title is computed from its config via `widgetTitle`.
</content>
