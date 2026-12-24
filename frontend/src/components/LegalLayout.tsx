import { ReactNode, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';

interface LegalLayoutProps {
  title: string;
  children: ReactNode;
}

/** Shared frame for legal pages: nav back home, readable text column, footer. */
export function LegalLayout({ title, children }: LegalLayoutProps) {
  useEffect(() => {
    document.title = `${title} | Mosaic-Me`;
    window.scrollTo(0, 0);
  }, [title]);

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader linkHome>
        <Link to="/" className="link-quiet">
          <ArrowLeft className="w-4 h-4" strokeWidth={1.75} />
          Back to the app
        </Link>
      </SiteHeader>

      <main className="flex-1 max-w-[44rem] mx-auto w-full px-4 sm:px-6 pt-10 sm:pt-16 pb-24">
        <h1 className="font-serif text-title mb-6">{title}</h1>
        <div className="legal-prose">{children}</div>
      </main>

      <SiteFooter />
    </div>
  );
}

