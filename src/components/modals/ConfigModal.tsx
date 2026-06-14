import { useState } from 'react';
import Modal from './Modal';
import { useDashboard } from '@/context/DashboardContext';
import { chartRegistry, isConfigValid, type FieldDescriptor } from '@/charts/chartRegistry';
import type { ChartType, ChartConfig, DatasetAnalysis } from '@/types';

interface Props {
  open: boolean;
  type: ChartType | null;
  initialConfig?: ChartConfig;
  onClose: () => void;
  onSubmit: (config: ChartConfig) => void;
}

interface Session {
  type: ChartType;
  initialConfig: ChartConfig | undefined;
}

function buildConfig(
  type: ChartType,
  initialConfig: ChartConfig | undefined,
  analysis: DatasetAnalysis,
  rowCount: number
): ChartConfig {
  const def = chartRegistry[type];
  const base = { type, ...def.defaults(analysis, rowCount) } as ChartConfig;
  return initialConfig ? ({ ...base, ...initialConfig } as ChartConfig) : base;
}

export default function ConfigModal({ open, type, initialConfig, onClose, onSubmit }: Props) {
  const { state } = useDashboard();
  const analysis = state.analysis;
  const rowCount = state.data?.length ?? 0;
  const [config, setConfig] = useState<ChartConfig | null>(null);
  const [session, setSession] = useState<Session | null>(null);

  if (!open || !type || !analysis) {
    if (session !== null) setSession(null);
    return null;
  }

  if (session?.type !== type || session.initialConfig !== initialConfig) {
    setSession({ type, initialConfig });
    setConfig(buildConfig(type, initialConfig, analysis, rowCount));
    return null;
  }

  if (!config) return null;

  const def = chartRegistry[type];
  const valid = isConfigValid(config);

  const setField = (key: string, value: unknown) =>
    setConfig((prev) => (prev ? ({ ...prev, [key]: value } as ChartConfig) : prev));

  const handleSubmit = () => {
    if (valid) {
      onSubmit(config);
      onClose();
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`${def.label} settings`}
      footer={
        <>
          <button onClick={onClose} className="px-4 py-2 bg-gray-200 rounded hover:bg-gray-300">
            Close
          </button>
          <button
            onClick={handleSubmit}
            disabled={!valid}
            className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
          >
            Draw
          </button>
        </>
      }
    >
      {def.fields.map((field) =>
        field.visibleWhen && !field.visibleWhen(config as Record<string, unknown>, analysis) ? null : (
          <ConfigField
            key={field.key}
            field={field}
            analysis={analysis}
            rowCount={rowCount}
            config={config}
            setField={setField}
          />
        )
      )}
    </Modal>
  );
}

interface FieldProps {
  field: FieldDescriptor;
  analysis: DatasetAnalysis;
  rowCount: number;
  config: ChartConfig;
  setField: (key: string, value: unknown) => void;
}

function ConfigField({ field, analysis, rowCount, config, setField }: FieldProps) {
  const c = config as Record<string, unknown>;

  if (field.kind === 'filter') {
    if (analysis.lineFilterColumns.length === 0) return null;
    const current = (c.filter ?? {}) as Record<string, unknown>;
    return (
      <div className="mb-4">
        <p className="font-medium mb-1">{field.label}</p>
        {analysis.lineFilterColumns.map(([col, val]) => (
          <label key={`${col}_${String(val)}`} className="flex items-center gap-2 py-1">
            <input
              type="radio"
              name={`filter_${col}`}
              checked={current[col] === val}
              onChange={() => setField('filter', { ...current, [col]: val })}
            />
            {col} = {String(val)}
          </label>
        ))}
      </div>
    );
  }

  if (field.kind === 'range') {
    return (
      <div className="mt-4">
        <p className="font-medium mb-1">{field.label}</p>
        <input
          type="range"
          min={0}
          max={rowCount}
          value={Number(c[field.key] ?? 0)}
          onChange={(e) => setField(field.key, Number(e.target.value))}
          className="w-full"
        />
        <span className="text-sm text-gray-600">{Number(c[field.key] ?? 0)}</span>
      </div>
    );
  }

  if (field.kind === 'select') {
    return (
      <div className="mb-2">
        <p className="font-medium mb-1">{field.label}</p>
        {(field.options ?? []).map((opt) => (
          <label key={opt.value} className="flex items-center gap-2 py-1">
            <input
              type="radio"
              name={field.key}
              checked={c[field.key] === opt.value}
              onChange={() => setField(field.key, opt.value)}
            />
            {opt.label}
          </label>
        ))}
      </div>
    );
  }

  const source = field.source ? (analysis[field.source] as string[]) : [];
  const excludeValue = field.excludes ? c[field.excludes] : undefined;
  const options = source.filter((o) => o !== excludeValue);

  if (field.kind === 'single') {
    return (
      <div className="mb-2">
        <p className="font-medium mb-1">{field.label}</p>
        {options.map((opt) => (
          <label key={opt} className="flex items-center gap-2 py-1">
            <input
              type="radio"
              name={field.key}
              checked={c[field.key] === opt}
              onChange={() => setField(field.key, opt)}
            />
            {opt}
          </label>
        ))}
      </div>
    );
  }

  if (field.kind === 'optional-single') {
    return (
      <div className="mb-2">
        <p className="font-medium mb-1">{field.label}</p>
        <label className="flex items-center gap-2 py-1">
          <input
            type="radio"
            name={field.key}
            checked={c[field.key] === null}
            onChange={() => setField(field.key, null)}
          />
          None
        </label>
        {options.map((opt) => (
          <label key={opt} className="flex items-center gap-2 py-1">
            <input
              type="radio"
              name={field.key}
              checked={c[field.key] === opt}
              onChange={() => setField(field.key, opt)}
            />
            {opt}
          </label>
        ))}
      </div>
    );
  }

  // kind === 'multi'
  const selected = (c[field.key] as string[] | undefined) ?? [];
  const toggle = (opt: string) =>
    setField(
      field.key,
      selected.includes(opt) ? selected.filter((s) => s !== opt) : [...selected, opt]
    );
  return (
    <div className="mb-2">
      <p className="font-medium mb-1">{field.label}</p>
      {options.map((opt) => (
        <label key={opt} className="flex items-center gap-2 py-1">
          <input type="checkbox" checked={selected.includes(opt)} onChange={() => toggle(opt)} />
          {opt}
        </label>
      ))}
    </div>
  );
}
