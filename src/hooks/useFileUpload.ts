import { useCallback, useState } from 'react';
import { parseDataFile } from '@/utils/parseDataFile';

/**
 * Hook that provides a file change handler for data uploads (CSV/TSV/NDJSON/JSON)
 * and an error message when a file can't be parsed.
 */
export function useFileUpload(onLoad: (data: Record<string, unknown>[]) => void) {
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      setError(null);
      const reader = new FileReader();
      reader.onload = () => {
        const result = parseDataFile(file.name, String(reader.result));
        if (result.ok) {
          setError(null);
          onLoad(result.rows);
        } else {
          setError(result.error);
        }
      };
      reader.onerror = () => setError('Failed to read file.');
      reader.readAsText(file);
    },
    [onLoad]
  );

  return { handleFileChange, error };
}
