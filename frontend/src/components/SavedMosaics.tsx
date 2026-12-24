import { useEffect, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { useMosaic } from '../hooks/useMosaic';
import { ConfirmSheet, Sheet } from './ui/Sheet';
import {
  deleteSavedMosaic,
  listSavedMosaics,
  renameSavedMosaic,
  toMosaicData,
  type SavedMosaic,
} from '../services/savedMosaics';

/** Mosaics saved in this browser, shown on the start page */
export function SavedMosaics() {
  const { loadMosaic } = useMosaic();
  const [saved, setSaved] = useState<SavedMosaic[]>([]);
  const [dialog, setDialog] = useState<{ kind: 'rename' | 'delete'; item: SavedMosaic } | null>(null);

  const refresh = () => listSavedMosaics().then(setSaved).catch(() => setSaved([]));

  useEffect(() => {
    refresh();
  }, []);

  if (saved.length === 0) return null;

  const handleRename = async (item: SavedMosaic, input: string) => {
    const name = input.trim();
    if (!name || name === item.name) return;
    await renameSavedMosaic(item.id, name.slice(0, 80));
    refresh();
  };

  const handleDelete = async (item: SavedMosaic) => {
    await deleteSavedMosaic(item.id);
    refresh();
  };

  return (
    <section className="mt-20 sm:mt-28" aria-labelledby="saved-title">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 mb-6">
        <h2 id="saved-title" className="font-serif text-heading">Your saved mosaics</h2>
        <p className="text-caption text-text-muted">Stored in this browser only</p>
      </div>
      <ul className="grid gap-x-4 gap-y-7 sm:gap-x-6 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
        {saved.map(item => (
          <li key={item.id}>
            <button
              onClick={() => loadMosaic(toMosaicData(item), item.photo, { savedLocally: true })}
              className="pressable block w-full rounded-control hover:opacity-90"
              aria-label={`Open ${item.name}`}
            >
              <img
                src={item.thumbnail}
                alt=""
                className="w-full aspect-square object-cover block rounded-control"
                style={{ imageRendering: 'pixelated' }}
              />
            </button>
            <div className="mt-3 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-callout font-medium text-text-primary truncate" title={item.name}>{item.name}</p>
                <p className="text-micro text-text-muted mt-0.5">
                  {item.mosaic.metadata.baseplateSize} × {item.mosaic.metadata.baseplateSize} {item.mosaic.metadata.pieceType}
                  <br />{new Date(item.updatedAt).toLocaleDateString()}
                </p>
              </div>
              <div className="flex flex-shrink-0 -mr-2 -mt-1.5">
                <button onClick={() => setDialog({ kind: 'rename', item })} aria-label={`Rename ${item.name}`} className="pressable p-2.5 text-text-muted hover:text-text-primary">
                  <Pencil className="w-4 h-4" strokeWidth={1.75} />
                </button>
                <button onClick={() => setDialog({ kind: 'delete', item })} aria-label={`Delete ${item.name}`} className="pressable p-2.5 text-text-muted hover:text-error-light">
                  <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>

      {dialog?.kind === 'delete' && (
        <ConfirmSheet
          title="Delete this mosaic?"
          text={`“${dialog.item.name}” will be removed from this browser. This cannot be undone.`}
          confirmLabel="Delete"
          onConfirm={() => handleDelete(dialog.item)}
          onClosed={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'rename' && (
        <Sheet label="Rename mosaic" title="Rename mosaic" onClosed={() => setDialog(null)}>
          {(close) => (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleRename(dialog.item, String(new FormData(e.currentTarget).get('name')));
                close();
              }}
            >
              <input
                name="name"
                aria-label="Name"
                defaultValue={dialog.item.name}
                maxLength={80}
                autoComplete="off"
                onFocus={(e) => e.target.select()}
                className="field"
              />
              <div className="flex gap-3 mt-6">
                <button type="button" onClick={close} className="btn-secondary flex-1">Cancel</button>
                <button type="submit" className="btn-tinted flex-1">Save name</button>
              </div>
            </form>
          )}
        </Sheet>
      )}
    </section>
  );
}
