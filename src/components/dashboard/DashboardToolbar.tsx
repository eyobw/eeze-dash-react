import { useRef } from 'react';

interface Props {
  onExportJson: () => void;
  onImportFile: (file: File) => void;
  onExportPng: () => void;
  onExportPdf: () => void;
  onClear: () => void;
  importError: string | null;
}

const btn = 'px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700';

export default function DashboardToolbar({ onExportJson, onImportFile, onExportPng, onExportPdf, onClear, importError }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <button type="button" onClick={onExportJson} className={btn}>
        Export JSON
      </button>
      <button type="button" onClick={() => fileRef.current?.click()} className={btn}>
        Import JSON
      </button>
      <button type="button" onClick={onExportPng} className={btn}>
        Export PNG
      </button>
      <button type="button" onClick={onExportPdf} className={btn}>
        Export PDF
      </button>
      <button type="button" onClick={onClear} className={btn}>
        Clear Dashboard
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="application/json"
        aria-label="Import dashboard file"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onImportFile(file);
          e.target.value = '';
        }}
      />
      {importError && <span className="text-sm text-red-600">{importError}</span>}
    </div>
  );
}
