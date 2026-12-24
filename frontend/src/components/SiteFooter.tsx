import { Link } from 'react-router-dom';
import { Github, Lock } from 'lucide-react';

export function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 grid gap-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <p className="text-caption text-text-muted">
            <span className="font-serif text-text-subtle text-headline mr-2">Mosaic Me</span>
            Made with care
          </p>
          <div className="flex flex-wrap items-center gap-x-7 gap-y-4">
            <Link to="/privacy" className="link-quiet">Privacy</Link>
            {/* Goes to the login page first when signed out */}
            <Link to="/admin/dashboard" className="link-quiet">
              <Lock className="w-3.5 h-3.5" strokeWidth={1.75} />
              Admin
            </Link>
            <a
              href="https://github.com/jonathantiedchen/mosaic-me-web"
              target="_blank"
              rel="noopener noreferrer"
              className="link-quiet"
            >
              <Github className="w-3.5 h-3.5" strokeWidth={1.75} />
              GitHub
            </a>
          </div>
        </div>
        <p className="text-micro text-text-muted max-w-[46rem]">
          LEGO® is a trademark of the LEGO Group, which does not sponsor, authorize or endorse this site.
          Mosaic-Me is an independent, non-commercial project and is not affiliated with the LEGO Group or BrickLink.
        </p>
      </div>
    </footer>
  );
}
