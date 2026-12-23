/**
 * Cloudflare Turnstile bot check for requests the backend protects
 * (admin login, feedback, mosaic upload, share links).
 *
 * Each protected request gets a fresh one-time token: a widget is rendered,
 * solved (usually with no interaction at all) and removed again. Only when
 * Cloudflare wants the visitor to click does the widget become visible.
 * Off when VITE_TURNSTILE_SITE_KEY is unset, e.g. in local development.
 */

const SITE_KEY: string | undefined = import.meta.env.VITE_TURNSTILE_SITE_KEY;
const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const TOKEN_HEADER = 'CF-Turnstile-Response';

export type TurnstileAction = 'login' | 'feedback' | 'upload' | 'share';

interface TurnstileOptions {
  sitekey: string;
  action: string;
  appearance: 'always' | 'execute' | 'interaction-only';
  callback: (token: string) => void;
  'error-callback': () => boolean;
  'timeout-callback': () => void;
  'unsupported-callback': () => void;
}

declare global {
  interface Window {
    turnstile?: {
      render: (container: HTMLElement, options: TurnstileOptions) => string | undefined;
      remove: (widgetId: string) => void;
    };
  }
}

let scriptPromise: Promise<void> | null = null;

function loadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = SCRIPT_URL;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        scriptPromise = null;
        script.remove();
        reject(new Error('Could not load the bot check. Check your connection or ad blocker and try again.'));
      };
      document.head.appendChild(script);
    });
  }
  return scriptPromise;
}

async function getToken(action: TurnstileAction): Promise<string> {
  await loadScript();
  const turnstile = window.turnstile;
  if (!turnstile) throw new Error('Could not load the bot check. Please try again.');

  const container = document.createElement('div');
  container.className = 'turnstile-challenge';
  document.body.appendChild(container);

  return new Promise((resolve, reject) => {
    let widgetId: string | undefined;
    const finish = (outcome: () => void) => {
      // Leave the widget's own callback before tearing it down
      setTimeout(() => {
        if (widgetId) turnstile.remove(widgetId);
        container.remove();
      });
      outcome();
    };
    const fail = (message: string) => finish(() => reject(new Error(message)));

    widgetId = turnstile.render(container, {
      sitekey: SITE_KEY!,
      action,
      appearance: 'interaction-only',
      callback: (token) => finish(() => resolve(token)),
      'error-callback': () => {
        fail('The bot check failed. Please try again.');
        return true; // handled: no automatic retry
      },
      'timeout-callback': () => fail('The bot check timed out. Please try again.'),
      'unsupported-callback': () => fail('Your browser is not supported by the bot check.'),
    });
  });
}

/** Headers proving the request comes from a person; empty when Turnstile is off. */
export async function turnstileHeaders(action: TurnstileAction): Promise<Record<string, string>> {
  if (!SITE_KEY) return {};
  return { [TOKEN_HEADER]: await getToken(action) };
}
