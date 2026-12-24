import { AlertTriangle, Download, X } from 'lucide-react';
import { useMosaic } from '../hooks/useMosaic';
import { useExport } from '../hooks/useExport';

/** Everything the user needs to build and order, in one click */
export function DownloadsCard() {
  const { mosaicData } = useMosaic();
  const { exportFile, isExporting, exportError, clearExportError } = useExport();

  if (!mosaicData) return null;

  return (
    <div className="p-5 space-y-3">
      <button
        onClick={() => exportFile(mosaicData, 'all-zip', `mosaic-${mosaicData.metadata.baseplateSize}x${mosaicData.metadata.baseplateSize}.zip`)}
        disabled={isExporting}
        className="btn-primary w-full"
      >
        {isExporting ? <span className="spinner" aria-hidden /> : <Download className="w-4 h-4" strokeWidth={2} />}
        {isExporting ? 'Preparing…' : 'Download everything'}
      </button>
      {exportError && <ExportError message={exportError} onDismiss={clearExportError} />}
      <p className="text-caption text-text-muted">
        A .zip with the mosaic image, building instructions, Pick-a-Brick CSV, BrickLink wanted list and shopping list.
      </p>
    </div>
  );
}

export function ExportError({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-2.5 rounded-control bg-error/20 p-3 text-caption text-text-subtle">
      <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5 text-error-light" strokeWidth={1.75} />
      <span className="flex-1">{message}</span>
      <button onClick={onDismiss} aria-label="Dismiss" className="pressable p-2 -m-2 text-text-muted hover:text-text-primary">
        <X className="w-4 h-4" strokeWidth={1.75} />
      </button>
    </div>
  );
}
