import type { DateFilter } from '@/types';

interface Props {
  dateColumns: string[];
  dateFilter: DateFilter | null;
  onChange: (filter: DateFilter | null) => void;
}

export default function DateRangeControl({ dateColumns, dateFilter, onChange }: Props) {
  if (dateColumns.length === 0) return null;

  const column = dateFilter?.column || dateColumns[0];
  const start = dateFilter?.start ?? '';
  const end = dateFilter?.end ?? '';
  const emit = (next: DateFilter) =>
    onChange(next.start === '' && next.end === '' ? null : next);

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <span className="text-sm font-medium">Date range</span>
      <select
        aria-label="Date column"
        value={column}
        onChange={(e) => emit({ column: e.target.value, start, end })}
        className="rounded border px-1 py-0.5 text-sm"
      >
        {dateColumns.map((c) => (
          <option key={c} value={c}>{c}</option>
        ))}
      </select>
      <label className="text-sm">
        From{' '}
        <input
          type="date"
          value={start}
          onChange={(e) => emit({ column, start: e.target.value, end })}
          className="rounded border px-1 py-0.5 text-sm"
        />
      </label>
      <label className="text-sm">
        To{' '}
        <input
          type="date"
          value={end}
          onChange={(e) => emit({ column, start, end: e.target.value })}
          className="rounded border px-1 py-0.5 text-sm"
        />
      </label>
      {dateFilter && (
        <button
          type="button"
          onClick={() => onChange(null)}
          className="rounded bg-gray-200 px-2 py-0.5 text-sm hover:bg-gray-300"
        >
          Clear dates
        </button>
      )}
    </div>
  );
}
