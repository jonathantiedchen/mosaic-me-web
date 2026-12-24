import { useCallback, useEffect, useLayoutEffect, useRef, type PointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { project, rubberband, spring } from '../../utils/spring';

interface SheetProps {
  label: string;
  title?: string;
  /** Called once the sheet has left the screen */
  onClosed: () => void;
  children: (close: () => void) => ReactNode;
}

const FOCUSABLE = 'button:not(:disabled), a[href], input, select, textarea';

/**
 * Modal: grows out of the button that opened it on large screens, and is a
 * bottom sheet you can throw away on phones.
 *
 * One number drives everything: 0 is open, 1 is closed. The spring and the
 * finger both write to it, so a moving sheet can be grabbed at any time.
 *
 * Not a native <dialog>: that would cover the Turnstile challenge and make it
 * unclickable.
 */
export function Sheet({ label, title, onClosed, children }: SheetProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);
  const position = useRef(1);
  const stop = useRef<() => void>(() => {});
  const drag = useRef<{ startY: number; startPosition: number; history: { y: number; t: number }[] } | null>(null);
  const onClosedRef = useRef(onClosed);
  onClosedRef.current = onClosed;

  const isPhone = () => window.matchMedia('(max-width: 639px)').matches;
  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const apply = useCallback((closed: number) => {
    position.current = closed;
    const panel = panelRef.current;
    const scrim = scrimRef.current;
    if (!panel || !scrim) return;
    const open = Math.min(1, Math.max(0, 1 - closed));
    scrim.style.opacity = String(open);
    if (reducedMotion() && !drag.current) {
      panel.style.transform = 'none';
      panel.style.opacity = String(open);
    } else if (isPhone()) {
      panel.style.opacity = '1';
      panel.style.transform = `translateY(${closed * panel.offsetHeight}px)`;
    } else {
      panel.style.opacity = String(open);
      panel.style.transform = `scale(${0.92 + 0.08 * open})`;
      panel.style.filter = open < 1 ? `blur(${(1 - open) * 8}px)` : 'none';
    }
  }, []);

  const animateTo = useCallback((to: 0 | 1, velocity = 0) => {
    stop.current();
    stop.current = spring({
      from: position.current,
      to,
      velocity,
      response: 0.32,
      // Only a flick earns a little bounce
      damping: velocity !== 0 ? 0.85 : 1,
      onUpdate: apply,
      onRest: to === 1 ? () => onClosedRef.current() : undefined,
    });
  }, [apply]);

  const close = useCallback(() => animateTo(1), [animateTo]);

  // Start from the button that opened it
  useLayoutEffect(() => {
    const panel = panelRef.current!;
    const opener = document.activeElement instanceof HTMLElement && document.activeElement !== document.body
      ? document.activeElement
      : null;
    if (opener) {
      const from = opener.getBoundingClientRect();
      const box = panel.getBoundingClientRect();
      panel.style.transformOrigin = `${from.left + from.width / 2 - box.left}px ${from.top + from.height / 2 - box.top}px`;
    }
    apply(1);
    animateTo(0);
    panel.focus({ preventScroll: true });

    const { overflow, paddingRight } = document.body.style;
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = 'hidden';
    document.body.style.paddingRight = `${scrollbar}px`;
    return () => {
      stop.current();
      document.body.style.overflow = overflow;
      document.body.style.paddingRight = paddingRight;
      opener?.focus({ preventScroll: true });
    };
  }, [apply, animateTo]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      // Keep Tab inside, unless the bot check outside the sheet wants a click
      if (e.key !== 'Tab' || document.querySelector('.turnstile-challenge')) return;
      const items = panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE);
      if (!items?.length) return;
      const [first, last] = [items[0], items[items.length - 1]];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === panelRef.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!isPhone()) return;
    stop.current();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { startY: e.clientY, startPosition: position.current, history: [{ y: e.clientY, t: e.timeStamp }] };
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    if (!current) return;
    const height = panelRef.current!.offsetHeight;
    const y = current.startPosition * height + e.clientY - current.startY;
    apply((y < 0 ? rubberband(y, height) : y) / height);
    current.history = [...current.history.filter(({ t }) => e.timeStamp - t < 100), { y: e.clientY, t: e.timeStamp }];
  };

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    if (!current) return;
    drag.current = null;
    const height = panelRef.current!.offsetHeight;
    const oldest = current.history.find(({ t }) => e.timeStamp - t < 100);
    const seconds = oldest ? (e.timeStamp - oldest.t) / 1000 : 0;
    const velocity = oldest && seconds > 0 ? (e.clientY - oldest.y) / seconds : 0;
    // Go where the throw is heading, not where the finger let go
    const landing = position.current * height + project(velocity);
    animateTo(e.type === 'pointerup' && landing > height / 2 ? 1 : 0, velocity / height);
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
      <div ref={scrimRef} onClick={close} className="absolute inset-0 bg-black/60" style={{ opacity: 0 }} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className="panel relative w-full sm:max-w-[440px] max-h-[92dvh] flex flex-col rounded-b-none sm:rounded-b-panel"
        style={{ outline: 'none', opacity: 0, boxShadow: '0 24px 64px rgb(0 0 0 / 0.5), inset 0 1px 0 rgb(245 240 232 / 0.08)' }}
      >
        {/* Fills the gap when the sheet is pulled up past its edge */}
        <div className="sm:hidden absolute top-full left-0 right-0 h-40 bg-surface" aria-hidden />
        <div
          className="relative flex-shrink-0 flex items-center justify-between gap-4 pl-6 pr-3 pt-5 pb-2 sm:pt-4 max-sm:touch-none"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <span className="sm:hidden absolute top-2 left-1/2 -translate-x-1/2 h-1 w-9 rounded-full bg-text-muted/50" aria-hidden />
          <h2 className="font-serif text-heading">{title}</h2>
          <button
            type="button"
            onClick={close}
            onPointerDown={(e) => e.stopPropagation()}
            aria-label="Close"
            className="btn-icon flex-shrink-0 !bg-transparent"
          >
            <X className="w-5 h-5" strokeWidth={1.75} />
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain px-6 pt-1" style={{ paddingBottom: 'max(24px, env(safe-area-inset-bottom))' }}>
          {children(close)}
        </div>
      </div>
    </div>,
    document.body,
  );
}

interface ConfirmSheetProps {
  title: string;
  text: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClosed: () => void;
}

/** Asks before something that cannot be undone */
export function ConfirmSheet({ title, text, confirmLabel, onConfirm, onClosed }: ConfirmSheetProps) {
  return (
    <Sheet label={title} title={title} onClosed={onClosed}>
      {(close) => (
        <>
          <p className="text-text-secondary break-words">{text}</p>
          <div className="flex gap-3 mt-6">
            <button type="button" onClick={close} className="btn-secondary flex-1">Cancel</button>
            <button type="button" onClick={() => { onConfirm(); close(); }} className="btn-danger flex-1">{confirmLabel}</button>
          </div>
        </>
      )}
    </Sheet>
  );
}
