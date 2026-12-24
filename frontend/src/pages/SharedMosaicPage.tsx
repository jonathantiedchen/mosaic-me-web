import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { useMosaic } from '../hooks/useMosaic';
import { apiService } from '../services/api';

/** Opens a share link (/m/:id), then shows the mosaic on the main page */
export function SharedMosaicPage() {
  const { id = '' } = useParams();
  const { loadMosaic } = useMosaic();
  const [state, setState] = useState<'loading' | 'done' | string>('loading');

  useEffect(() => {
    let cancelled = false;
    apiService.openSharedMosaic(id)
      .then(mosaic => {
        if (cancelled) return;
        loadMosaic(mosaic, null);
        setState('done');
      })
      .catch(err => !cancelled && setState(err instanceof Error ? err.message : 'Could not open this mosaic'));
    return () => {
      cancelled = true;
    };
  }, [id, loadMosaic]);

  if (state === 'done') return <Navigate to="/" replace />;

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      {state === 'loading' ? (
        <p className="flex items-center gap-3 text-text-secondary" role="status">
          <span className="spinner text-accent" aria-hidden /> Opening mosaic…
        </p>
      ) : (
        <div className="max-w-sm text-center">
          <h1 className="font-serif text-title">Mosaic not found</h1>
          <p className="text-text-secondary mt-3 mb-8">{state}</p>
          <Link to="/" className="btn-primary">Make your own mosaic</Link>
        </div>
      )}
    </div>
  );
}
