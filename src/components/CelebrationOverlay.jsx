import React, { useEffect, useRef } from 'react';
import { Award, Flame, Sparkles, Star, Trophy, X } from 'lucide-react';

const CONFETTI_COLORS = [
  '#10b981',
  '#2563eb',
  '#f59e0b',
  '#ec4899',
  '#8b5cf6',
  '#06b6d4',
];

const TOAST_ICONS = {
  quest: Trophy,
  level: Star,
  badge: Award,
  combo: Flame,
  default: Sparkles,
};

const TOAST_STYLES = {
  quest: 'border-emerald-300 bg-emerald-50 text-emerald-950',
  level: 'border-amber-300 bg-amber-50 text-amber-950',
  badge: 'border-indigo-300 bg-indigo-50 text-indigo-950',
  combo: 'border-orange-300 bg-orange-50 text-orange-950',
  default: 'border-blue-200 bg-white text-slate-900',
};

export default function CelebrationOverlay({ confettiKey, toast, onDismissToast }) {
  const canvasRef = useRef(null);
  const pausedRef = useRef(false);
  const timerRef = useRef(null);

  useEffect(() => {
    if (!confettiKey) return undefined;
    if (typeof window === 'undefined') return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;

    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();

    const count = 56;
    const particles = Array.from({ length: count }, (_, idx) => {
      const spread = (Math.random() - 0.5) * 2;
      return {
        x: canvas.width * (0.2 + Math.random() * 0.6),
        y: -12 - Math.random() * 60,
        vx: spread * (2.5 + Math.random() * 2.5),
        vy: 2.8 + Math.random() * 4.2,
        size: 6 + Math.random() * 6,
        rotation: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.2,
        color: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
        isCircle: idx % 3 === 0,
      };
    });

    const startTime = performance.now();
    const duration = 1650;
    let rafId = 0;

    const frame = (now) => {
      const elapsed = now - startTime;
      if (elapsed >= duration) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        return;
      }

      const fade = elapsed > duration - 450 ? (duration - elapsed) / 450 : 1;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, fade));

      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.08;
        p.rotation += p.vr;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        if (p.isCircle) {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.size * 0.5, -p.size * 0.3, p.size, p.size * 0.6);
        }
        ctx.restore();
      }
      ctx.restore();
      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [confettiKey]);

  const scheduleDismiss = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      if (!pausedRef.current) {
        onDismissToast?.();
      }
    }, 3200);
  };

  useEffect(() => {
    if (!toast) return undefined;
    pausedRef.current = false;
    scheduleDismiss();
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [toast?.id]);

  const ToastIcon = toast ? TOAST_ICONS[toast.kind] || TOAST_ICONS.default : Sparkles;
  const toastStyle = toast ? TOAST_STYLES[toast.kind] || TOAST_STYLES.default : TOAST_STYLES.default;

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-50 h-full w-full"
      />
      <div
        role="region"
        aria-label="Thông báo phần thưởng"
        className="pointer-events-none fixed inset-x-0 top-[calc(4rem+env(safe-area-inset-top,0px))] z-50 flex justify-center px-4"
      >
        {toast && (
          <div
            role="status"
            aria-live="polite"
            onFocus={() => {
              pausedRef.current = true;
              if (timerRef.current) clearTimeout(timerRef.current);
            }}
            onBlur={() => {
              pausedRef.current = false;
              scheduleDismiss();
            }}
            className={`animate-pop-in pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-2xl border px-4 py-2.5 shadow-lg ${toastStyle}`}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/80 shadow-sm">
              <ToastIcon className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold leading-snug sm:text-sm">{toast.title}</div>
              {toast.subtitle && (
                <div className="text-[11px] font-medium opacity-80">{toast.subtitle}</div>
              )}
            </div>
            <button
              type="button"
              onClick={onDismissToast}
              aria-label="Đóng thông báo"
              className="rounded-lg p-1.5 opacity-70 transition hover:bg-black/5 hover:opacity-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </>
  );
}
