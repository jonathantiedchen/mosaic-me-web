import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Download, Plus, Minus, Pencil, AlertTriangle, Image as ImageIcon, Sofa, ListOrdered, ShoppingCart, type LucideIcon } from 'lucide-react';
import { ExportError } from './DownloadsCard';
import { useMosaic } from '../hooks/useMosaic';
import { useExport } from '../hooks/useExport';
import { MosaicEditor } from './MosaicEditor';
import { apiService } from '../services/api';
import type { ShoppingListItem, MosaicGridCell, ExportType, ExportOptions } from '../types';
import { OrderChecklist } from './OrderChecklist';
import { Segmented } from './ui/Segmented';
import { orderQuantity } from '../utils/ordering';

// three.js and the room photos are large; only load them when the tab is opened
const MosaicVisualizer = lazy(() => import('./MosaicVisualizer'));

type TabType = 'preview' | '3d' | 'instructions' | 'shopping';

// Short labels keep all four tabs on one line on phones
const TABS: Record<TabType, { label: string; short: string; icon: LucideIcon }> = {
  preview: { label: 'Preview', short: 'Preview', icon: ImageIcon },
  '3d': { label: 'In your home', short: 'Home', icon: Sofa },
  instructions: { label: 'Instructions', short: 'Build', icon: ListOrdered },
  shopping: { label: 'Shopping', short: 'Parts', icon: ShoppingCart },
};

const TAB_OPTIONS = (Object.keys(TABS) as TabType[]).map((value) => {
  const { label, short, icon: Icon } = TABS[value];
  return {
    value,
    label: (
      <>
        <Icon className="w-4 h-4 flex-shrink-0 hidden xs:block" strokeWidth={1.75} aria-hidden />
        <span className="sm:hidden">{short}</span>
        <span className="hidden sm:inline">{label}</span>
      </>
    ),
  };
});

export function ResultsTabs() {
  const { mosaicData, updateMosaicGrid, isLoading } = useMosaic();
  const { exportFile, isExporting, exportError, clearExportError } = useExport();
  const [activeTab, setActiveTab] = useState<TabType>('preview');
  // null = fit the preview to the available width (the default, so it never overflows on phones)
  const [zoom, setZoom] = useState<number | null>(null);
  const [naturalWidth, setNaturalWidth] = useState(0);
  const previewBoxRef = useRef<HTMLDivElement>(null);
  const [isEditing, setIsEditing] = useState(false);
  // The editor fills the window, so bring all of it into view
  const editorBoxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (isEditing) editorBoxRef.current?.scrollIntoView({ block: 'start' });
  }, [isEditing]);
  // Ordering options apply to every parts list download
  const [spares, setSpares] = useState(false);
  const [baseplates, setBaseplates] = useState(true);

  // Zooming keeps whatever is in the middle in the middle
  const zoomCenter = useRef<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    const box = previewBoxRef.current;
    const center = zoomCenter.current;
    if (!box || !center) return;
    box.scrollLeft = center.x * box.scrollWidth - box.clientWidth / 2;
    box.scrollTop = center.y * box.scrollHeight - box.clientHeight / 2;
    zoomCenter.current = null;
  }, [zoom]);

  if (!mosaicData) {
    return null;
  }

  const handleExport = (type: ExportType, filename: string, options: ExportOptions = {}) => {
    exportFile(mosaicData, type, filename, options);
  };
  const orderOptions = { spares, baseplates };
  const platesToOrder = mosaicData.shoppingList.reduce((sum, item) => sum + orderQuantity(item.quantity, spares), 0);

  const zoomTo = (next: (current: number) => number) => {
    const box = previewBoxRef.current;
    const img = box?.querySelector('img');
    if (!box || !img || !naturalWidth) return;
    zoomCenter.current = {
      x: (box.scrollLeft + box.clientWidth / 2) / box.scrollWidth,
      y: (box.scrollTop + box.clientHeight / 2) / box.scrollHeight,
    };
    setZoom(next(zoom ?? img.clientWidth / naturalWidth));
  };
  const handleZoomIn = () => zoomTo((z) => Math.min(z + 0.25, 4));
  const handleZoomOut = () => zoomTo((z) => Math.max(z - 0.25, 0.25));

  const handleEditMosaic = () => {
    setIsEditing(true);
  };

  const handleSaveEdits = (newGrid: MosaicGridCell[][], newShoppingList: ShoppingListItem[]) => {
    updateMosaicGrid(newGrid, newShoppingList);
    setIsEditing(false);
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
  };

  const { metadata } = mosaicData;

  return (
    <div>
      <Segmented tabs label="Views of your mosaic" options={TAB_OPTIONS} value={activeTab} onChange={setActiveTab} />

      <div className="mt-5 sm:mt-6" role="tabpanel" aria-label={TABS[activeTab].label}>
        {exportError && (
          <div className="mb-4">
            <ExportError message={exportError} onDismiss={clearExportError} />
          </div>
        )}
        {activeTab === 'preview' && (
          !isEditing ? (
            <>
              <div className="relative">
                <div
                  ref={previewBoxRef}
                  className="well p-3 sm:p-6 overflow-auto overscroll-contain"
                  style={{ maxHeight: '74vh' }}
                  aria-busy={isLoading}
                >
                  <img
                    key={mosaicData.previewUrl}
                    src={mosaicData.previewUrl}
                    alt="Mosaic preview"
                    onLoad={(e) => setNaturalWidth(e.currentTarget.naturalWidth)}
                    className={`max-w-none block materialize ${zoom === null ? 'mx-auto' : ''}`}
                    style={{
                      // Fit: as wide as the box, but never taller than it (mosaics are square)
                      width: zoom === null ? 'min(100%, calc(74vh - 48px))' : `${naturalWidth * zoom}px`,
                      height: 'auto',
                      imageRendering: 'pixelated',
                    }}
                  />
                </div>
                {isLoading && (
                  <div className="absolute inset-0 rounded-panel bg-well/60 flex items-center justify-center" role="status">
                    <span className="material pop rounded-full px-5 py-2.5 flex items-center gap-2.5 text-callout font-medium">
                      <span className="spinner" aria-hidden /> Placing the bricks…
                    </span>
                  </div>
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center">
                  <button onClick={handleZoomOut} disabled={zoom !== null && zoom <= 0.25} className="btn-icon" aria-label="Zoom out">
                    <Minus className="w-4 h-4" strokeWidth={2} />
                  </button>
                  <button
                    onClick={() => setZoom(null)}
                    aria-label={zoom === null ? 'Fits the view' : `${Math.round(zoom * 100)}%, press to fit the view`}
                    title="Fit the view"
                    className="btn !px-0 w-12 text-text-subtle tabular-nums"
                  >
                    {zoom === null ? 'Fit' : `${Math.round(zoom * 100)}%`}
                  </button>
                  <button onClick={handleZoomIn} disabled={zoom !== null && zoom >= 4} className="btn-icon" aria-label="Zoom in">
                    <Plus className="w-4 h-4" strokeWidth={2} />
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={handleEditMosaic} disabled={isLoading} className="btn-secondary">
                    <Pencil className="w-4 h-4 hidden xs:block" strokeWidth={1.75} />
                    Edit
                  </button>
                  <button
                    onClick={() => handleExport('mosaic-png', `mosaic-${mosaicData.sessionId}.png`)}
                    disabled={isExporting}
                    className="btn-tinted"
                  >
                    <Download className="w-4 h-4" strokeWidth={1.75} />
                    {isExporting ? 'Downloading…' : 'Download'}
                  </button>
                </div>
              </div>

              <dl className="mt-8 flex flex-wrap gap-x-10 sm:gap-x-14 gap-y-5">
                <Stat label="Studs" value={`${metadata.baseplateSize} × ${metadata.baseplateSize}`} />
                <Stat label="Pieces" value={metadata.totalPieces.toLocaleString()} />
                <Stat label="Colors" value={metadata.uniqueColors} />
              </dl>
            </>
          ) : (
            <div
              ref={editorBoxRef}
              className="panel overflow-hidden scroll-mt-[76px]"
              style={{ height: 'clamp(520px, calc(100dvh - 92px), 900px)' }}
            >
              <MosaicEditor
                grid={mosaicData.grid}
                shoppingList={mosaicData.shoppingList}
                pieceType={metadata.pieceType}
                onSave={handleSaveEdits}
                onCancel={handleCancelEdit}
              />
            </div>
          )
        )}

        {activeTab === '3d' && (
          <Suspense
            fallback={
              <div className="well flex items-center justify-center text-text-secondary text-callout gap-2.5" style={{ height: '320px' }}>
                <span className="spinner" aria-hidden /> Loading…
              </div>
            }
          >
            <MosaicVisualizer grid={mosaicData.grid} pieceType={metadata.pieceType} />
          </Suspense>
        )}

        {activeTab === 'instructions' && (
          <InstructionsView
            grid={mosaicData.grid}
            shoppingList={mosaicData.shoppingList}
            download={
              <button
                onClick={() => handleExport('instructions-png', `instructions-${mosaicData.sessionId}.png`)}
                disabled={isExporting}
                className="btn-tinted"
              >
                <Download className="w-4 h-4" strokeWidth={1.75} />
                {isExporting ? 'Downloading…' : 'Download'}
              </button>
            }
          />
        )}

        {activeTab === 'shopping' && (
          <div className="space-y-5">
            <dl className="flex flex-wrap gap-x-10 sm:gap-x-14 gap-y-5 pb-1">
              <Stat label="Plates to order" value={platesToOrder.toLocaleString()} />
              <Stat label="Approx. cost*" value={`≈ $${Math.round(platesToOrder * 0.06)}`} />
            </dl>

            <OrderChecklist
              key={mosaicData.sessionId}
              mosaicData={mosaicData}
              spares={spares}
              onSparesChange={setSpares}
              baseplates={baseplates}
              onBaseplatesChange={setBaseplates}
              isExporting={isExporting}
              onExport={handleExport}
              onShowInstructions={() => setActiveTab('instructions')}
            />

            <BrickLinkPanel
              items={mosaicData.shoppingList}
              pieceType={metadata.pieceType}
              isExporting={isExporting}
              includesBaseplates={baseplates}
              onExport={() => handleExport('bricklink-xml', `bricklink-${mosaicData.sessionId}.xml`, orderOptions)}
            />

            <section className="pt-5" aria-labelledby="parts-title">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <h3 id="parts-title" className="font-serif text-heading">All parts</h3>
                <button
                  onClick={() => handleExport('shopping-csv', `shopping-list-${mosaicData.sessionId}.csv`, orderOptions)}
                  disabled={isExporting}
                  className="btn-secondary"
                >
                  <Download className="w-4 h-4" strokeWidth={1.75} />
                  Full parts list (CSV)
                </button>
              </div>
              <ShoppingListView items={mosaicData.shoppingList} />
            </section>

            <p className="text-caption text-text-muted">
              * Rough estimate at ~$0.06 per 1×1 plate, baseplates not included. Actual prices vary by shop, region and colour.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="text-caption text-text-muted">{label}</dt>
      <dd className="text-heading font-medium text-text-primary tabular-nums">{value}</dd>
    </div>
  );
}

function InstructionsView({
  grid,
  shoppingList,
  download,
}: {
  grid: MosaicGridCell[][];
  shoppingList: ShoppingListItem[];
  download: ReactNode;
}) {
  const colorMap = new Map<string, number>();
  shoppingList.forEach((item, index) => {
    colorMap.set(item.colorId, index + 1);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <h3 className="font-serif text-heading mb-2">How to build</h3>
          <ol className="text-callout text-text-secondary list-decimal pl-5 space-y-1 marker:text-text-muted">
            <li>Each number in the grid stands for a color in the legend.</li>
            <li>Start in the top-left corner and work across, then down.</li>
            <li>Use the shopping list to order the pieces you need.</li>
          </ol>
        </div>
        <div className="flex-shrink-0">{download}</div>
      </div>

      <div className="well p-3 sm:p-4 overflow-auto overscroll-contain" style={{ maxHeight: '74vh' }}>
        <div className="grid gap-px w-max" style={{ gridTemplateColumns: `repeat(${grid[0].length}, 20px)` }}>
          {grid.map((row, rowIndex) =>
            row.map((cell, colIndex) => (
              <div
                key={`${rowIndex}-${colIndex}`}
                className="flex items-center justify-center font-semibold"
                style={{
                  backgroundColor: cell.hex,
                  color: getBrightness(cell.rgb) > 128 ? '#000' : '#fff',
                  width: '20px',
                  height: '20px',
                  fontSize: '11px',
                }}
                title={cell.colorName}
              >
                {colorMap.get(cell.colorId)}
              </div>
            ))
          )}
        </div>
      </div>

      <div>
        <h4 className="label mb-3">Color legend</h4>
        <ol className="grid grid-cols-1 xs:grid-cols-2 xl:grid-cols-3 gap-x-6 gap-y-2.5">
          {shoppingList.map((item, index) => (
            <li key={item.colorId} className="flex items-center gap-3 min-w-0">
              <span className="text-caption text-text-secondary font-medium tabular-nums w-5 text-right flex-shrink-0">{index + 1}</span>
              <span className="swatch" style={{ backgroundColor: item.hex }} />
              <span className="text-callout text-text-subtle truncate">{item.colorName}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function BrickLinkPanel({
  items,
  pieceType,
  isExporting,
  includesBaseplates,
  onExport,
}: {
  items: ShoppingListItem[];
  pieceType: 'round' | 'square';
  isExporting: boolean;
  includesBaseplates: boolean;
  onExport: () => void;
}) {
  // Colors not sold in this part on BrickLink are left out of the XML; name them so counts aren't silently short
  const [unavailableIds, setUnavailableIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    apiService
      .getPaletteColors(pieceType)
      .then((palette) => {
        if (cancelled) return;
        setUnavailableIds(new Set(palette.colors.filter((c) => c.bricklinkColorId == null).map((c) => c.id)));
      })
      .catch((err) => console.error('Failed to load palette for BrickLink check:', err));
    return () => {
      cancelled = true;
    };
  }, [pieceType]);

  const unavailable = items.filter((item) => unavailableIds.has(item.colorId));

  return (
    <section className="panel p-5 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-5">
        <div>
          <h3 className="text-headline font-semibold mb-2">Order from BrickLink or Brick Owl</h3>
          <ol className="text-callout text-text-secondary list-decimal pl-5 space-y-1 marker:text-text-muted">
            <li>Download the BrickLink XML file</li>
            <li>
              On <a href="https://www.bricklink.com/v2/wanted/upload.page" target="_blank" rel="noopener noreferrer" className="link">BrickLink</a>,
              open Wanted → Upload, choose "BrickLink XML format" and paste the file's contents
            </li>
            <li>Use Easy Buy on the new wanted list to find stores that have most of your pieces</li>
            <li>For Brick Owl: Wishlist → Import → BrickLink XML</li>
          </ol>
          <p className="text-caption text-text-muted mt-3">
            No per-color quantity limit, and often cheaper for large mosaics.
            {includesBaseplates && ' The list includes the baseplate(s).'}
          </p>
        </div>
        <button onClick={onExport} disabled={isExporting} className="btn-tinted flex-shrink-0">
          <Download className="w-4 h-4" strokeWidth={1.75} />
          BrickLink XML
        </button>
      </div>

      {unavailable.length > 0 && (
        <div className="flex items-start gap-3 mt-5">
          <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5 text-accent" strokeWidth={1.75} />
          <div className="text-callout text-text-secondary">
            Not sold as {pieceType} 1×1 plates on BrickLink, so left out of the XML. Order these elsewhere or swap the color in the editor:
            <ul className="mt-2.5 space-y-1.5">
              {unavailable.map((item) => (
                <li key={item.colorId} className="text-text-primary flex items-center gap-2.5">
                  <span className="swatch" style={{ backgroundColor: item.hex }} />
                  {item.colorName}: {item.quantity} pieces
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}

function ShoppingListView({ items }: { items: ShoppingListItem[] }) {
  return (
    <table className="w-full text-callout">
      <thead className="sr-only">
        <tr>
          <th scope="col">Color</th>
          <th scope="col">Pieces</th>
        </tr>
      </thead>
      <tbody>
        {items.map((item) => (
          <tr key={item.colorId} className="border-b border-border last:border-0">
            <td className="py-2.5 text-text-subtle">
              <span className="flex items-center gap-3">
                <span className="swatch" style={{ backgroundColor: item.hex }} />
                {item.colorName}
              </span>
            </td>
            <td className="py-2.5 text-right font-medium text-text-primary tabular-nums">{item.quantity}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function getBrightness(rgb: [number, number, number]): number {
  return (rgb[0] * 299 + rgb[1] * 587 + rgb[2] * 114) / 1000;
}
