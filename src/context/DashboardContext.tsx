import {
  createContext,
  useContext,
  useReducer,
  useEffect,
  useCallback,
  type ReactNode,
} from 'react';
import type {
  DashboardState,
  DashboardAction,
  LayoutItem,
  WidgetConfig,
  DashboardRestorePayload,
  DateFilter,
} from '@/types';
import { analyzeColumns } from '@/utils/dataAnalysis';
import { useDashboardPersistence, useAutoSave } from '@/hooks/useDashboardPersistence';
import { useGridLayout } from '@/hooks/useGridLayout';
import { decodeDashboard } from '@/utils/shareLink';

const initialState: DashboardState = {
  data: null,
  widgets: [],
  layouts: [],
  analysis: null,
  title: '',
  description: '',
  dateFilter: null,
};

function reducer(state: DashboardState, action: DashboardAction): DashboardState {
  switch (action.type) {
    case 'LOAD_DATA': {
      const analysis = analyzeColumns(action.payload);
      return { ...state, data: action.payload, analysis, dateFilter: null };
    }
    case 'ADD_WIDGET':
      return {
        ...state,
        widgets: [...state.widgets, action.payload],
      };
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
            return { id: w.id, config: w.config };
          }
          return { ...w, name };
        }),
      };
    case 'REMOVE_WIDGET':
      return {
        ...state,
        widgets: state.widgets.filter((w) => w.id !== action.payload),
        layouts: state.layouts.filter((l) => l.i !== action.payload),
      };
    case 'UPDATE_LAYOUTS':
      return { ...state, layouts: action.payload };
    case 'SET_DASHBOARD_TITLE':
      return { ...state, title: action.payload };
    case 'SET_DASHBOARD_DESCRIPTION':
      return { ...state, description: action.payload };
    case 'RESTORE_DASHBOARD': {
      const analysis = analyzeColumns(action.payload.data);
      const restored = action.payload.dateFilter ?? null;
      // Drop a restored/imported filter whose column isn't a date column here.
      const dateFilter =
        restored && analysis.dateColumns.includes(restored.column) ? restored : null;
      return {
        data: action.payload.data,
        widgets: action.payload.widgets,
        layouts: action.payload.layouts,
        analysis,
        title: action.payload.title,
        description: action.payload.description,
        dateFilter,
      };
    }
    case 'SET_DATE_FILTER':
      return { ...state, dateFilter: action.payload };
    case 'CLEAR_ALL':
      return initialState;
    default:
      return state;
  }
}

interface DashboardContextValue {
  state: DashboardState;
  dispatch: React.Dispatch<DashboardAction>;
  loadData: (data: Record<string, unknown>[]) => void;
  addWidget: (config: WidgetConfig) => void;
  updateWidget: (id: string, config: WidgetConfig) => void;
  renameWidget: (id: string, name: string) => void;
  removeWidget: (id: string) => void;
  updateLayouts: (layouts: LayoutItem[]) => void;
  clearDashboard: () => void;
  setDashboardTitle: (title: string) => void;
  setDashboardDescription: (description: string) => void;
  setDateFilter: (filter: DateFilter | null) => void;
  importDashboard: (payload: DashboardRestorePayload) => void;
}

const DashboardContext = createContext<DashboardContextValue | null>(null);

export function DashboardProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const { restoreSession, persistData, clearSession } = useDashboardPersistence();
  const { createLayoutItem } = useGridLayout();

  // Auto-save widgets/layouts on change
  useAutoSave(
    state.title,
    state.description,
    state.widgets,
    state.layouts,
    state.dateFilter,
    state.data !== null
  );

  const loadData = useCallback(
    (data: Record<string, unknown>[]) => {
      persistData(data);
      dispatch({ type: 'LOAD_DATA', payload: data });
    },
    [persistData]
  );

  const addWidget = useCallback(
    (config: WidgetConfig) => {
      const id = crypto.randomUUID();
      const layoutItem = createLayoutItem(id, state.layouts);
      dispatch({ type: 'ADD_WIDGET', payload: { id, config } });
      dispatch({ type: 'UPDATE_LAYOUTS', payload: [...state.layouts, layoutItem] });
    },
    [createLayoutItem, state.layouts]
  );

  const updateWidget = useCallback((id: string, config: WidgetConfig) => {
    dispatch({ type: 'UPDATE_WIDGET', payload: { id, config } });
  }, []);

  const renameWidget = useCallback((id: string, name: string) => {
    dispatch({ type: 'RENAME_WIDGET', payload: { id, name } });
  }, []);

  const removeWidget = useCallback((id: string) => {
    dispatch({ type: 'REMOVE_WIDGET', payload: id });
  }, []);

  const updateLayouts = useCallback((layouts: LayoutItem[]) => {
    dispatch({ type: 'UPDATE_LAYOUTS', payload: layouts });
  }, []);

  const clearDashboard = useCallback(() => {
    clearSession();
    dispatch({ type: 'CLEAR_ALL' });
  }, [clearSession]);

  const setDashboardTitle = useCallback((title: string) => {
    dispatch({ type: 'SET_DASHBOARD_TITLE', payload: title });
  }, []);

  const setDashboardDescription = useCallback((description: string) => {
    dispatch({ type: 'SET_DASHBOARD_DESCRIPTION', payload: description });
  }, []);

  const setDateFilter = useCallback(
    (filter: DateFilter | null) => dispatch({ type: 'SET_DATE_FILTER', payload: filter }),
    []
  );

  const importDashboard = useCallback(
    (payload: DashboardRestorePayload) => {
      persistData(payload.data);
      dispatch({ type: 'RESTORE_DASHBOARD', payload });
    },
    [persistData]
  );

  // Restore from a shared link (#d=), falling back to the saved session
  useEffect(() => {
    let cancelled = false;
    const restoreFromSession = () => {
      const { data, widgets, layouts, title, description, dateFilter } = restoreSession();
      if (data && data.length > 0) {
        dispatch({
          type: 'RESTORE_DASHBOARD',
          payload: { data, widgets, layouts, title, description, dateFilter },
        });
      }
    };
    const hash = window.location.hash;
    if (hash.startsWith('#d=')) {
      void decodeDashboard(hash.slice(3)).then((payload) => {
        if (cancelled) return;
        if (payload) {
          // A shared link replaces the dashboard. Confirm first only if the
          // recipient already has a non-empty dashboard, to avoid clobbering it.
          const session = restoreSession();
          const hasExisting = !!session.data && session.data.length > 0;
          if (
            hasExisting &&
            !window.confirm('Open the shared dashboard? This replaces your current dashboard.')
          ) {
            restoreFromSession();
          } else {
            importDashboard(payload);
          }
        } else {
          restoreFromSession();
        }
        // Clear the (good or bad) #d= link so a reload doesn't re-apply it.
        history.replaceState(null, '', window.location.pathname + window.location.search);
      });
    } else {
      restoreFromSession();
    }
    return () => {
      cancelled = true;
    };
  }, [restoreSession, importDashboard]);

  return (
    <DashboardContext.Provider
      value={{
        state,
        dispatch,
        loadData,
        addWidget,
        updateWidget,
        renameWidget,
        removeWidget,
        updateLayouts,
        clearDashboard,
        setDashboardTitle,
        setDashboardDescription,
        setDateFilter,
        importDashboard,
      }}
    >
      {children}
    </DashboardContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components -- hook is colocated with its provider by design
export function useDashboard(): DashboardContextValue {
  const context = useContext(DashboardContext);
  if (!context) {
    throw new Error('useDashboard must be used within a DashboardProvider');
  }
  return context;
}
