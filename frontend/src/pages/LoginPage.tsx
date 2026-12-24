import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { SiteHeader } from '../components/SiteHeader';
import { AlertCircle, ArrowLeft, Github } from 'lucide-react';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';

/** Starts the GitHub login, and finishes it when GitHub sends the browser back here with a code */
export function LoginPage() {
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();
  // The code works only once, so never send it twice (effects run twice in development)
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current) return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const state = params.get('state');
    if (!params.has('error') && !(code && state)) return;

    handled.current = true;
    // Keep the code out of the browser history
    window.history.replaceState(null, '', window.location.pathname);

    if (!code || !state) {
      setError('GitHub login was cancelled.');
      return;
    }
    setIsLoading(true);
    login(code, state)
      .then(() => navigate('/admin/dashboard', { replace: true }))
      .catch(err => {
        setError(err instanceof Error ? err.message : 'Login failed');
        setIsLoading(false);
      });
  }, [login, navigate]);

  const handleLogin = () => {
    setError('');
    setIsLoading(true);
    window.location.assign(`${API_BASE_URL}/auth/github/start`);
  };

  // Coming back with the browser's back button can restore the page mid-redirect
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => e.persisted && setIsLoading(false);
    window.addEventListener('pageshow', onShow);
    return () => window.removeEventListener('pageshow', onShow);
  }, []);

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader linkHome>
        <Link to="/" className="link-quiet">
          <ArrowLeft className="w-4 h-4" strokeWidth={1.75} />
          Back to the app
        </Link>
      </SiteHeader>

      <main className="flex-1 flex items-center justify-center px-4 pb-24">
        <div className="w-full max-w-sm">
          <h1 className="font-serif text-title">Admin login</h1>
          <p className="text-text-secondary mt-3 mb-8">See how Mosaic Me is used and what people say about it.</p>

          {error && (
            <div role="alert" className="mb-5 rounded-control bg-error/20 p-4 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-error-light flex-shrink-0 mt-0.5" strokeWidth={1.75} />
              <div>
                <h2 className="text-callout font-semibold">Login failed</h2>
                <p className="text-callout text-text-subtle">{error}</p>
              </div>
            </div>
          )}

          <button onClick={handleLogin} disabled={isLoading} className="btn-primary w-full">
            {isLoading
              ? <><span className="spinner" aria-hidden />Logging in…</>
              : <><Github className="w-5 h-5" strokeWidth={1.75} />Log in with GitHub</>}
          </button>
        </div>
      </main>
    </div>
  );
}
