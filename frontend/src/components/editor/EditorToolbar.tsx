import type { ReactNode } from 'react';
import { BoxSelect, Droplet, Minus, Paintbrush, Plus, Redo2, RotateCcw, Undo2 } from 'lucide-react';
import { Segmented } from '../ui/Segmented';
import type { EditorTool } from '../../types';

interface EditorToolbarProps {
  currentTool: EditorTool;
  canUndo: boolean;
  canRedo: boolean;
  hasSelection: boolean;
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onToolChange: (tool: EditorTool) => void;
  onUndo: () => void;
  onRedo: () => void;
  onClearSelection: () => void;
  onReset: () => void;
  onSave: () => void;
  onCancel: () => void;
}

const ICON = { className: 'w-[18px] h-[18px]', strokeWidth: 1.75, 'aria-hidden': true } as const;

const TOOLS: { value: EditorTool; label: ReactNode }[] = [
  { value: 'brush', label: <><Paintbrush {...ICON} />Brush</> },
  { value: 'fill', label: <><Droplet {...ICON} />Fill</> },
];

export function EditorToolbar({
  currentTool,
  canUndo,
  canRedo,
  hasSelection,
  zoom,
  onZoomIn,
  onZoomOut,
  onToolChange,
  onUndo,
  onRedo,
  onClearSelection,
  onReset,
  onSave,
  onCancel,
}: EditorToolbarProps) {
  return (
    <div className="flex-shrink-0 p-3 sm:p-4 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <button onClick={onCancel} className="btn-secondary">Cancel</button>
        <h3 className="text-headline font-semibold hidden xs:block">Edit mosaic</h3>
        <button onClick={onSave} className="btn bg-accent text-bg font-semibold hover:bg-accent-hover">Save changes</button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <Segmented label="Tool" options={TOOLS} value={currentTool} onChange={onToolChange} className="w-full sm:w-48" />
        <div className="flex items-center">
          <ToolButton label="Undo" title="Undo (Ctrl+Z)" onClick={onUndo} disabled={!canUndo} icon={<Undo2 {...ICON} />} />
          <ToolButton label="Redo" title="Redo (Ctrl+Y)" onClick={onRedo} disabled={!canRedo} icon={<Redo2 {...ICON} />} />
          <ToolButton label="Clear selection" onClick={onClearSelection} disabled={!hasSelection} icon={<BoxSelect {...ICON} />} />
          <ToolButton label="Reset to original" onClick={onReset} icon={<RotateCcw {...ICON} />} />
        </div>
        <div className="flex items-center">
          <ToolButton label="Zoom out" onClick={onZoomOut} disabled={zoom <= 0.5} icon={<Minus {...ICON} />} />
          <span className="text-callout text-text-subtle tabular-nums w-11 text-center">{Math.round(zoom * 100)}%</span>
          <ToolButton label="Zoom in" onClick={onZoomIn} disabled={zoom >= 3} icon={<Plus {...ICON} />} />
        </div>
      </div>
    </div>
  );
}

function ToolButton({ label, title = label, onClick, disabled, icon }: {
  label: string;
  title?: string;
  onClick: () => void;
  disabled?: boolean;
  icon: ReactNode;
}) {
  return (
    <button onClick={onClick} disabled={disabled} title={title} aria-label={label} className="btn-icon !w-10 !bg-transparent hover:enabled:!bg-raised">
      {icon}
    </button>
  );
}
