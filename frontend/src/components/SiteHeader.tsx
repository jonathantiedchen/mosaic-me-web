import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

interface SiteHeaderProps {
  /** Small word next to the name, e.g. "Admin" */
  section?: string;
  /** Turns the name into a link to the start page */
  linkHome?: boolean;
  children: ReactNode;
}

/** The same translucent bar on every page */
export function SiteHeader({ section, linkHome = false, children }: SiteHeaderProps) {
  const name = <span className="font-serif text-text-primary" style={{ fontSize: '1.25rem', letterSpacing: '-0.005em' }}>Mosaic Me</span>;
  return (
    <header className="site-header">
      <div className="max-w-6xl mx-auto h-16 px-4 sm:px-6 flex items-center justify-between gap-4">
        <div className="flex items-baseline gap-2.5 min-w-0 whitespace-nowrap">
          {linkHome ? <Link to="/" className="rounded-inner">{name}</Link> : name}
          {section && <span className="text-caption text-text-muted">{section}</span>}
        </div>
        <div className="flex items-center gap-5 sm:gap-7 min-w-0">{children}</div>
      </div>
    </header>
  );
}
