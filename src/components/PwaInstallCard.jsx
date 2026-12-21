import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, Share, Smartphone, X } from 'lucide-react';

const DISMISS_KEY = 'toeic350_pwa_hint_dismissed';

function isStandaloneMode() {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
      window.navigator?.standalone === true
  );
}

function isIosSafariBrowser() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
  return isIos && isSafari;
}

export default function PwaInstallCard({ compact = false, alwaysShow = false }) {
  const [standalone, setStandalone] = useState(() => isStandaloneMode());
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [installedNow, setInstalledNow] = useState(false);
  const [dismissed, setDismissed] = useState(() => {
    if (alwaysShow) return false;
    try {
      return localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });

  const isIosSafari = isIosSafariBrowser();

  useEffect(() => {
    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    const handleInstalled = () => {
      setStandalone(true);
      setInstalledNow(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    try {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setInstalledNow(true);
      }
      setDeferredPrompt(null);
    } catch {
      setDeferredPrompt(null);
    }
  };

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  };

  if (standalone || installedNow) {
    if (!alwaysShow) return null;
    return (
      <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 sm:text-sm">
        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
        Đã cài dạng App trên màn hình chính.
      </div>
    );
  }

  if (!alwaysShow && dismissed) {
    return null;
  }

  return (
    <div
      className={`rounded-2xl border border-sky-200 bg-gradient-to-br from-sky-50 to-blue-50/70 shadow-sm ${
        compact ? 'p-4' : 'p-4'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
            <Smartphone className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900">
              Cài lên màn hình chính điện thoại
            </div>
            {deferredPrompt ? (
              <p className="mt-0.5 text-xs text-slate-600">
                Mở toàn màn hình như app thật, bấm nhanh vào học ngay mỗi ngày.
              </p>
            ) : isIosSafari ? (
              <ol className="mt-1 space-y-0.5 text-xs text-slate-700">
                <li>
                  1. Bấm biểu tượng <Share className="inline h-3.5 w-3.5 text-blue-600" aria-hidden="true" />{' '}
                  <strong>Chia sẻ</strong> ở thanh dưới Safari.
                </li>
                <li>
                  2. Chọn <strong>Thêm vào MH chính</strong> (Add to Home Screen).
                </li>
              </ol>
            ) : (
              <p className="mt-0.5 text-xs text-slate-600">
                Mở menu trình duyệt (⋮ hoặc Chia sẻ) → chọn <strong>&quot;Thêm vào màn hình chính&quot;</strong> / <strong>&quot;Cài đặt ứng dụng&quot;</strong>.
              </p>
            )}
          </div>
        </div>

        {!alwaysShow && (
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Ẩn gợi ý cài app"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/70 hover:text-slate-600"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {deferredPrompt && (
        <button
          type="button"
          onClick={handleInstallClick}
          className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-blue-700 sm:w-auto sm:text-sm"
        >
          <Download className="h-4 w-4" aria-hidden="true" /> Cài App lên điện thoại
        </button>
      )}
    </div>
  );
}
