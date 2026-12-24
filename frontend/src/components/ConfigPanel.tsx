import { useState } from 'react';
import { useMosaic } from '../hooks/useMosaic';
import { ImageUpload } from './ImageUpload';
import { ConfirmSheet } from './ui/Sheet';
import { Segmented } from './ui/Segmented';
import { RotateCcw } from 'lucide-react';
import type { MosaicConfig } from '../types';

const BASEPLATE_SIZES = [32, 48, 64, 96, 128] as const;
const STUD_CM = 0.8;

const SIZE_OPTIONS = BASEPLATE_SIZES.map((size) => ({
  value: size,
  label: size,
  hint: `${Math.round(size * STUD_CM)} cm`,
}));

const stud = 'w-3 h-3 border-[1.5px] border-current';
const PIECE_OPTIONS = [
  { value: 'square' as const, label: <><span className={`${stud} rounded-[2px]`} aria-hidden />Square</> },
  { value: 'round' as const, label: <><span className={`${stud} rounded-full`} aria-hidden />Round</> },
];

export function ConfigPanel() {
  const {
    config,
    setConfig,
    uploadedFile,
    generateMosaic,
    isLoading,
    clearMosaic,
    mosaicData,
    isEdited,
    isSavedLocally,
  } = useMosaic();

  const hasResults = !!mosaicData;
  // Saved and shared mosaics may come without their photo, so they cannot be rebuilt
  const canRebuild = !hasResults || !!uploadedFile;
  // What to do once the user agrees to lose their edits
  const [pending, setPending] = useState<MosaicConfig | 'reset' | null>(null);

  const handleGenerate = () => {
    if (uploadedFile) generateMosaic(uploadedFile);
  };

  const apply = (next: MosaicConfig) => {
    setConfig(next);
    if (hasResults && uploadedFile) generateMosaic(uploadedFile, next);
  };

  // Once a mosaic exists, changing a setting updates it right away
  const applyConfig = (next: MosaicConfig) => {
    if (next.baseplateSize === config.baseplateSize && next.pieceType === config.pieceType) return;
    if (hasResults && isEdited) setPending(next);
    else apply(next);
  };

  const handleReset = () => {
    if (isEdited && !isSavedLocally) setPending('reset');
    else clearMosaic();
  };

  if (!uploadedFile && !hasResults) {
    return <ImageUpload />;
  }

  return (
    <div className="panel p-5 space-y-5">
      {canRebuild ? (
        <ImageUpload />
      ) : (
        <p className="text-callout text-text-secondary">
          This mosaic was opened without its photo, so its size and piece type are fixed. You can still
          edit it, save it and download everything.
        </p>
      )}

      <div className={canRebuild ? 'space-y-4' : 'space-y-4 opacity-50'}>
        <div>
          <div className="flex items-baseline justify-between mb-2">
            <p className="label">Size</p>
            <p className="text-caption text-text-muted">{config.baseplateSize} × {config.baseplateSize} studs</p>
          </div>
          <Segmented
            label="Size in studs"
            options={SIZE_OPTIONS}
            value={config.baseplateSize}
            onChange={(size) => applyConfig({ ...config, baseplateSize: size })}
            disabled={isLoading || !canRebuild}
            title={canRebuild ? undefined : 'Upload the photo again to change this'}
          />
        </div>
        <div>
          <p className="label mb-2">Pieces</p>
          <Segmented
            label="Piece type"
            options={PIECE_OPTIONS}
            value={config.pieceType}
            onChange={(type) => applyConfig({ ...config, pieceType: type })}
            disabled={isLoading || !canRebuild}
            title={canRebuild ? undefined : 'Upload the photo again to change this'}
          />
        </div>
      </div>

      {hasResults ? (
        <button onClick={handleReset} disabled={isLoading} className="btn-secondary w-full">
          <RotateCcw className="w-4 h-4" strokeWidth={1.75} />
          Start over with a new photo
        </button>
      ) : (
        <button onClick={handleGenerate} disabled={!uploadedFile || isLoading} className="btn-primary w-full">
          {isLoading && <span className="spinner" aria-hidden />}
          {isLoading ? 'Placing the bricks…' : 'Generate mosaic'}
        </button>
      )}

      {pending && (
        <ConfirmSheet
          title="Discard your edits?"
          text={pending === 'reset'
            ? 'Starting over removes this mosaic, and your edits are not saved.'
            : 'Changing this setting rebuilds the mosaic from the photo.'}
          confirmLabel="Discard edits"
          onConfirm={() => (pending === 'reset' ? clearMosaic() : apply(pending))}
          onClosed={() => setPending(null)}
        />
      )}
    </div>
  );
}
