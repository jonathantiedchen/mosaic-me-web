import type { CSSProperties, ReactNode } from 'react';

export interface SegmentedOption<T extends string | number> {
  value: T;
  label: ReactNode;
  hint?: ReactNode;
}

interface SegmentedProps<T extends string | number> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  /** Tabs switch what is shown; the default picks a setting */
  tabs?: boolean;
  disabled?: boolean;
  title?: string;
  className?: string;
}

/** A row of equal choices with a thumb that slides to the selected one */
export function Segmented<T extends string | number>({
  options, value, onChange, label, tabs = false, disabled, title, className = '',
}: SegmentedProps<T>) {
  const index = options.findIndex((option) => option.value === value);
  return (
    <div
      role={tabs ? 'tablist' : 'group'}
      aria-label={label}
      title={title}
      className={`segmented ${className}`}
      style={{ '--count': options.length, '--index': Math.max(index, 0) } as CSSProperties}
    >
      {index >= 0 && <span className="segmented-thumb" aria-hidden />}
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            {...(tabs ? { role: 'tab', 'aria-selected': selected } : { 'aria-pressed': selected })}
            data-selected={selected}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className="segment"
          >
            <span className="flex items-center justify-center gap-1.5 max-w-full">{option.label}</span>
            {option.hint && <span className="text-micro font-normal text-text-muted">{option.hint}</span>}
          </button>
        );
      })}
    </div>
  );
}
