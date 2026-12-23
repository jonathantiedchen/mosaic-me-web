import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Lock, AlertCircle, Github } from 'lucide-react';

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
    <div className="min-h-screen flex items-center justify-center bg-bg">
      <div className="w-full max-w-md px-4">
        <div className="panel p-8">
          {/* Header */}
          <div className="text-center mb-8">
            <div className="flex justify-center mb-4">
              <div className="w-16 h-16 bg-surface border border-border rounded-sm flex items-center justify-center">
                <Lock className="w-8 h-8 text-accent" />
              </div>
            </div>
            <h1 className="text-3xl font-bold text-text-primary mb-2">
              Admin Login
            </h1>
            <p className="text-text-secondary">
              Access the Mosaic-Me analytics dashboard
            </p>
          </div>

          {/* Error message */}
          {error && (
            <div role="alert" className="mb-6 border border-error/50 bg-error/10 p-4 flex items-start gap-3 rounded-sm">
              <AlertCircle className="w-5 h-5 text-error-light flex-shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-error-light">Login Failed</h3>
                <p className="text-sm text-error-light/80 mt-1">{error}</p>
              </div>
            </div>
          )}

          <button
            onClick={handleLogin}
            disabled={isLoading}
            className="w-full flex items-center justify-center gap-2 px-6 py-3 bg-accent text-bg font-semibold rounded-sm hover:bg-accent-hover focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {isLoading ? (
              <>
                <div className="w-5 h-5 border-2 border-bg border-t-transparent rounded-full animate-spin"></div>
                <span>Logging in...</span>
              </>
            ) : (
              <>
                <Github className="w-5 h-5" />
                <span>Log in with GitHub</span>
              </>
            )}
          </button>

          {/* Back to home link */}
          <div className="mt-6 text-center">
            <button
              onClick={() => navigate('/')}
              className="text-sm text-text-secondary hover:text-text-subtle transition-colors"
            >
              ← Back to Mosaic Generator
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
