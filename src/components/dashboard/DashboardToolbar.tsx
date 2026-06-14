import { useRef } from 'react';

interface Props {
  onExportJson: () => void;
  onImportFile: (file: File) => void;
  onImportData: (file: File) => void;
  onExportPng: () => void;
  onExportPdf: () => void;
  onClear: () => void;
  onShare: () => void;
  error: string | null;
  shareNotice: string | null;
}

const btn = 'px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700';

export default function DashboardToolbar({
  onExportJson,
  onImportFile,
  onImportData,
  onExportPng,
  onExportPdf,
  onClear,
  onShare,
  error,
  shareNotice,
}: Props) {
  const dashboardRef = useRef<HTMLInputElement>(null);
  const dataRef = useRef<HTMLInputElement>(null);

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <button type="button" onClick={() => dataRef.current?.click()} className={btn}>
        Import Data
      </button>
      <button type="button" onClick={onExportJson} className={btn}>
        Export Dashboard
      </button>
      <button type="button" onClick={() => dashboardRef.current?.click()} className={btn}>
        Import Dashboard
      </button>
      <button type="button" onClick={onExportPng} className={btn}>
        Export PNG
      </button>
      <button type="button" onClick={onExportPdf} className={btn}>
        Export PDF
      </button>
      <button type="button" onClick={onShare} className={btn}>
        Share link
      </button>
      <button type="button" onClick={onClear} className={btn}>
        Clear Dashboard
      </button>
      <input
        ref={dataRef}
        type="file"
        accept=".json,.csv,.tsv,.ndjson,.jsonl"
        aria-label="Import data file"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onImportData(file);
          e.target.value = '';
        }}
      />
      <input
        ref={dashboardRef}
        type="file"
        accept=".json"
        aria-label="Import dashboard file"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onImportFile(file);
          e.target.value = '';
        }}
      />
      {error && <span className="text-sm text-red-600">{error}</span>}
      {shareNotice && <span className="text-sm text-green-700">{shareNotice}</span>}
    </div>
  );
}
