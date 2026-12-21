import React, { useEffect, useState } from 'react';
import {
  KeyRound,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Download,
  Upload,
  Trash2,
  Bookmark,
  Loader2,
  ExternalLink,
  Link2,
  Check,
  Share2,
  Volume2,
  VolumeX,
  Smartphone,
  Cloud,
  RefreshCw,
  Unplug,
} from 'lucide-react';
import PwaInstallCard from './PwaInstallCard';
import { playCelebrateSound } from '../utils/sound';
import { testGeminiConnection } from '../utils/gemini';
import {
  GEMINI_MODELS,
  buildShareKeyUrl,
  copyTextToClipboard,
  exportBackupJson,
  exportContentPackJson,
  mergeContentPack,
  validateBackupData,
} from '../utils/storage';
import {
  DEFAULT_SYNC_API_URL,
  buildSyncShareUrl,
  extractSyncConfigFromHash,
  formatSyncDateTime,
  getEffectiveSyncApiUrl,
  normalizeSyncApiUrl,
} from '../utils/cloudSync';

export default function SettingsModule({
  appState,
  allSeedData,
  onSaveSettings,
  onRestoreState,
  onResetProgress,
  onDeleteNote,
  syncConfig,
  syncStatus,
  onSaveSyncDraft,
  onConnectCloudSync,
  onSyncNow,
  onForcePullSync,
  onForcePushSync,
  onDisconnectCloudSync,
}) {
  const [apiKey, setApiKey] = useState(appState.settings.geminiApiKey || '');
  const [model, setModel] = useState(appState.settings.geminiModel || 'gemini-4-hydrogen');
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [shareCopied, setShareCopied] = useState(false);
  const [shareFeedback, setShareFeedback] = useState(null);
  const [packFeedback, setPackFeedback] = useState(null);
  const [restoreFeedback, setRestoreFeedback] = useState(null);
  const [workerUrlInput, setWorkerUrlInput] = useState(getEffectiveSyncApiUrl(syncConfig));
  const [syncCodeInput, setSyncCodeInput] = useState(syncConfig?.syncCode || '');
  const [showSyncCode, setShowSyncCode] = useState(false);
  const [showAdvancedWorkerUrl, setShowAdvancedWorkerUrl] = useState(!DEFAULT_SYNC_API_URL);
  const [syncConnecting, setSyncConnecting] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState(null);
  const [syncLinkCopied, setSyncLinkCopied] = useState(false);

  useEffect(() => {
    setApiKey(appState.settings.geminiApiKey || '');
    setModel(appState.settings.geminiModel || 'gemini-4-hydrogen');
  }, [appState.settings.geminiApiKey, appState.settings.geminiModel]);

  useEffect(() => {
    setWorkerUrlInput(getEffectiveSyncApiUrl(syncConfig));
    setSyncCodeInput(syncConfig?.syncCode || '');
  }, [syncConfig?.apiUrl, syncConfig?.syncCode]);

  useEffect(() => {
    if (!shareCopied) return undefined;
    const timer = setTimeout(() => setShareCopied(false), 2500);
    return () => clearTimeout(timer);
  }, [shareCopied]);

  useEffect(() => {
    if (!syncLinkCopied) return undefined;
    const timer = setTimeout(() => setSyncLinkCopied(false), 2500);
    return () => clearTimeout(timer);
  }, [syncLinkCopied]);

  const effectiveUrl = normalizeSyncApiUrl(workerUrlInput) || DEFAULT_SYNC_API_URL;
  const savedEffectiveUrl = getEffectiveSyncApiUrl(syncConfig);

  const handleConnectSync = async (e) => {
    e.preventDefault();
    const cleanCode = syncCodeInput.trim();
    if (!effectiveUrl) {
      setSyncFeedback({
        ok: false,
        message: 'Vui lòng nhập địa chỉ Cloudflare Worker hợp lệ (ví dụ: https://toeic-sync-worker.ten-ban.workers.dev).',
      });
      return;
    }
    if (!cleanCode) {
      setSyncFeedback({ ok: false, message: 'Vui lòng dán Mã đồng bộ bí mật (Sync Code).' });
      return;
    }
    setSyncConnecting(true);
    setSyncFeedback(null);
    const res = await onConnectCloudSync?.({
      apiUrl: effectiveUrl,
      syncCode: cleanCode,
    });
    setSyncConnecting(false);
    if (!res?.ok) {
      setSyncFeedback({ ok: false, message: res?.error || 'Không thể kết nối Cloudflare Worker.' });
      return;
    }
    if (res.action === 'pull') {
      setSyncFeedback({ ok: true, message: 'Đã kết nối và kéo toàn bộ tiến độ mới nhất từ Cloudflare D1 về máy này!' });
    } else if (res.action === 'push') {
      setSyncFeedback({
        ok: true,
        message: 'Đã lưu cấu hình và đẩy tiến độ hiện tại lên Cloudflare D1! Giờ bấm "Copy link cài cho điện thoại" để mở 1 chạm trên Android.',
      });
    } else if (res.action === 'conflict') {
      setSyncFeedback({
        ok: false,
        message: 'Đã kết nối nhưng máy này và đám mây đều có dữ liệu khác nhau — hãy chọn bản muốn giữ ở hộp thông báo phía trên.',
      });
    } else {
      setSyncFeedback({ ok: true, message: 'Đã kết nối thành công! Dữ liệu trên máy và Cloudflare D1 đã khớp nhau.' });
    }
  };

  const handleCopySyncLink = async () => {
    const codeToUse = (syncCodeInput || syncConfig?.syncCode || '').trim();
    const urlToUse = effectiveUrl || savedEffectiveUrl;
    if (!codeToUse) {
      setSyncFeedback({ ok: false, message: 'Hãy dán Mã đồng bộ trước khi tạo link cài điện thoại.' });
      return;
    }
    if (!urlToUse) {
      setSyncFeedback({ ok: false, message: 'Hãy nhập địa chỉ Cloudflare Worker trước khi tạo link cài điện thoại.' });
      return;
    }
    onSaveSyncDraft?.({ apiUrl: urlToUse, syncCode: codeToUse });
    const url = buildSyncShareUrl(codeToUse, urlToUse);
    const ok = await copyTextToClipboard(url);
    if (ok) {
      setSyncLinkCopied(true);
      setSyncFeedback({
        ok: true,
        message:
          'Đã copy link cài đồng bộ! Gửi riêng cho chính bạn (ví dụ Zalo "Cloud của tôi") rồi mở 1 chạm trên Android — KHÔNG gửi mã của bạn cho người khác.',
      });
    } else {
      setSyncFeedback({ ok: false, message: 'Trình duyệt chặn tự động copy. Vui lòng thử lại.' });
    }
  };

  const handleManualSync = async (mode = 'auto') => {
    setSyncFeedback(null);
    if (mode === 'pull') {
      if (!window.confirm('Kéo dữ liệu từ Cloudflare D1 về sẽ ghi đè tiến độ hiện tại trên máy này. Tiếp tục?')) return;
      const res = await onForcePullSync?.();
      setSyncFeedback(
        res?.ok
          ? { ok: true, message: 'Đã kéo toàn bộ dữ liệu từ đám mây về máy này!' }
          : { ok: false, message: res?.error || 'Không thể kéo dữ liệu.' }
      );
      return;
    }
    if (mode === 'push') {
      if (!window.confirm('Đẩy dữ liệu từ máy này lên sẽ ghi đè bản trên Cloudflare D1. Tiếp tục?')) return;
      const res = await onForcePushSync?.();
      setSyncFeedback(
        res?.ok
          ? { ok: true, message: 'Đã đẩy toàn bộ dữ liệu máy này lên đám mây!' }
          : { ok: false, message: res?.error || 'Không thể đẩy dữ liệu.' }
      );
      return;
    }
    const res = await onSyncNow?.();
    if (!res?.ok) {
      setSyncFeedback({ ok: false, message: res?.error || 'Đồng bộ thất bại.' });
    } else if (res.action === 'pull') {
      setSyncFeedback({ ok: true, message: 'Đã cập nhật tiến độ mới nhất từ đám mây!' });
    } else if (res.action === 'push') {
      setSyncFeedback({ ok: true, message: 'Đã đẩy thay đổi mới lên đám mây!' });
    } else if (res.action === 'conflict') {
      setSyncFeedback({ ok: false, message: 'Có xung đột giữa 2 máy — chọn bản muốn giữ ở thông báo phía trên.' });
    } else {
      setSyncFeedback({ ok: true, message: 'Dữ liệu giữa 2 máy đã mới nhất!' });
    }
  };

  const isSyncConnected = Boolean(syncConfig?.enabled && savedEffectiveUrl && syncConfig?.syncCode);
  const syncCredentialsDirty =
    isSyncConnected &&
    (syncCodeInput.trim() !== (syncConfig?.syncCode || '') || effectiveUrl !== savedEffectiveUrl);
  const syncBusy = syncConnecting || syncStatus?.phase === 'syncing';

  const handleSaveAndTest = async (e) => {
    e.preventDefault();
    onSaveSettings({ geminiApiKey: apiKey.trim(), geminiModel: model });
    setTesting(true);
    setTestResult(null);
    const res = await testGeminiConnection(apiKey.trim(), model);
    setTestResult(res);
    setTesting(false);
  };

  const handleSaveOnly = () => {
    onSaveSettings({ geminiApiKey: apiKey.trim(), geminiModel: model });
    setTestResult({
      ok: Boolean(apiKey.trim()),
      message: apiKey.trim()
        ? 'Đã lưu API Key vào trình duyệt (localStorage).'
        : 'Đã xóa API Key khỏi trình duyệt.',
    });
  };

  const handleCopyShareLink = async () => {
    const cleanKey = apiKey.trim();
    if (!cleanKey) {
      setShareFeedback({
        ok: false,
        message: 'Vui lòng nhập API Key trước khi tạo link chia sẻ.',
      });
      return;
    }

    onSaveSettings({ geminiApiKey: cleanKey, geminiModel: model });
    const url = buildShareKeyUrl(cleanKey, model);

    const ok = await copyTextToClipboard(url);
    if (ok) {
      setShareCopied(true);
      setShareFeedback({
        ok: true,
        message:
          'Đã copy link chia sẻ! Gửi riêng qua Zalo/Messenger cho bạn của bạn — bấm vào link là tự lưu key (không đăng link này công khai).',
      });
    } else {
      setShareFeedback({
        ok: false,
        message:
          'Trình duyệt chặn tự động copy. Vui lòng thử lại hoặc sao chép key thủ công.',
      });
    }
  };

  const handleImportContentPack = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = mergeContentPack(appState, parsed, allSeedData);
      if (!res.ok) {
        setPackFeedback({ ok: false, message: res.error });
      } else {
        onRestoreState(res.state);
        const { vocab, grammar, listening, reading = 0 } = res.added;
        const totalAdded = vocab + grammar + listening + reading;
        setPackFeedback({
          ok: true,
          message:
            totalAdded > 0
              ? `Đã gộp thêm ${vocab} từ vựng, ${grammar} câu Part 5, ${listening} câu nghe, ${reading} bài đọc (giữ nguyên toàn bộ tiến độ của bạn)${res.skipped ? `, bỏ qua ${res.skipped} mục trùng` : ''}.`
              : 'Tất cả đề trong file này đều đã có sẵn trên máy của bạn.',
        });
      }
    } catch {
      setPackFeedback({ ok: false, message: 'File bộ đề không phải JSON hợp lệ.' });
    }
    e.target.value = '';
  };

  const customVocabCount = (appState.vocab.customItems || []).length;
  const customGrammarCount = (appState.grammar.customQuestions || []).length;
  const customListeningCount = (appState.listening.customItems || []).length;
  const customReadingCount = (appState.reading?.customPassages || []).length;
  const totalCustomCount = customVocabCount + customGrammarCount + customListeningCount + customReadingCount;

  const handleImportBackup = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const check = validateBackupData(parsed);
      if (!check.ok) {
        setRestoreFeedback({ ok: false, message: check.error });
      } else {
        onRestoreState(check.state);
        setApiKey(check.state.settings.geminiApiKey || '');
        setModel(check.state.settings.geminiModel || 'gemini-4-hydrogen');
        setRestoreFeedback({ ok: true, message: 'Khôi phục toàn bộ tiến độ và cài đặt thành công!' });
      }
    } catch {
      setRestoreFeedback({ ok: false, message: 'File sao lưu không phải JSON hợp lệ.' });
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      {/* Sound & Mobile App Install */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <Smartphone className="h-5 w-5 text-blue-600" aria-hidden="true" />
          <h2 className="text-lg font-bold text-slate-900">Âm thanh &amp; Ứng dụng điện thoại</h2>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              const next = !(appState.settings.soundEnabled ?? true);
              onSaveSettings({ soundEnabled: next });
              if (next) playCelebrateSound(true);
            }}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              appState.settings.soundEnabled !== false
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {appState.settings.soundEnabled !== false ? (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <VolumeX className="h-4 w-4" aria-hidden="true" />
            )}
            Hiệu ứng âm thanh: {appState.settings.soundEnabled !== false ? 'Bật' : 'Tắt'}
          </button>

          {appState.settings.soundEnabled !== false && (
            <button
              type="button"
              onClick={() => playCelebrateSound(true)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Nghe thử chuông
            </button>
          )}
        </div>
        <div className="mt-4">
          <PwaInstallCard alwaysShow />
        </div>
      </div>

      {/* Cloud Sync Section (Cloudflare Workers + D1) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cloud className="h-5 w-5 text-blue-600" aria-hidden="true" />
            <h2 className="text-lg font-bold text-slate-900">
              Đồng bộ tự động (Laptop ↔ Điện thoại)
            </h2>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
              syncStatus?.phase === 'syncing'
                ? 'bg-blue-50 text-blue-700'
                : syncStatus?.phase === 'synced'
                  ? 'bg-emerald-50 text-emerald-700'
                  : syncStatus?.phase === 'conflict'
                    ? 'bg-amber-50 text-amber-800'
                    : syncStatus?.phase === 'error'
                      ? 'bg-rose-50 text-rose-700'
                      : 'bg-slate-100 text-slate-600'
            }`}
          >
            {syncStatus?.phase === 'syncing' && <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />}
            {syncStatus?.phase === 'syncing'
              ? 'Đang đồng bộ...'
              : syncStatus?.phase === 'synced'
                ? 'Đã đồng bộ'
                : syncStatus?.phase === 'conflict'
                  ? 'Cần chọn bản'
                  : syncStatus?.phase === 'error'
                    ? 'Lỗi đồng bộ'
                    : 'Chưa bật'}
          </span>
        </div>

        <p className="mt-1 text-sm text-slate-500">
          Tự đồng bộ tiến độ học (từ vựng SRS, streak, XP, đáp án, ghi chú…) qua <strong>Cloudflare Workers + D1</strong> (gói Free). Mỗi người trong 2 bạn có 1 <strong>Mã đồng bộ</strong> riêng nên dữ liệu tách biệt hoàn toàn — mở app / quay lại tab tự kéo bản mới nhất, học xong ~2–3 giây hoặc ẩn tab tự đẩy ngầm lên.
        </p>

        {isSyncConnected && (
          <p className="mt-1.5 text-xs font-medium text-emerald-700">
            {syncConfig?.userId && (
              <>
                Tài khoản: <strong>{syncConfig.userId}</strong>
                {syncConfig?.lastSyncedVersion > 0 ? ` (v${syncConfig.lastSyncedVersion})` : ''} •{' '}
              </>
            )}
            {syncConfig?.lastSyncedAt > 0
              ? (
                <>
                  Lần đồng bộ gần nhất: <strong>{formatSyncDateTime(syncConfig.lastSyncedAt)}</strong>
                </>
              )
              : 'Đã lưu cấu hình đồng bộ trên máy này.'}
          </p>
        )}

        <div className="mt-3 rounded-xl border border-blue-100 bg-blue-50/70 p-3.5 text-xs leading-relaxed text-blue-950">
          <p className="font-bold text-blue-900">Cách bật nhanh (chỉ dán 1 lần):</p>
          <ol className="mt-1.5 list-decimal space-y-1 pl-4">
            {!DEFAULT_SYNC_API_URL && (
              <li>
                Dán <strong>Địa chỉ Cloudflare Worker</strong> của bạn (ví dụ <code>https://toeic-sync-worker.ten-ban.workers.dev</code>) vào ô bên dưới.
              </li>
            )}
            <li>
              Dán <strong>Mã đồng bộ bí mật</strong> của riêng bạn (đã cài trong Worker Secrets <code>SYNC_CODE_USER1</code> hoặc <code>SYNC_CODE_USER2</code>) rồi bấm <strong>Lưu &amp; Kết nối đồng bộ</strong>.
            </li>
            <li>
              Bấm <strong>Copy link cài cho điện thoại</strong> và gửi riêng qua Zalo <strong>&quot;Cloud của tôi&quot;</strong> → mở 1 chạm trên Android là tự đồng bộ luôn (mã sẽ tự ẩn khỏi thanh địa chỉ).
            </li>
          </ol>
          <p className="mt-2 font-medium text-blue-900/90">
            🔒 Mã đồng bộ chỉ lưu riêng trên máy bạn (không xuất vào file Backup JSON). Bạn của bạn dùng mã riêng của họ để tách biệt hoàn toàn tiến độ.
          </p>
        </div>

        <form onSubmit={handleConnectSync} className="mt-4 space-y-3">
          {DEFAULT_SYNC_API_URL && !showAdvancedWorkerUrl ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-600">
              <span className="truncate">
                Máy chủ đồng bộ: <strong className="text-slate-800">{effectiveUrl}</strong>
              </span>
              <button
                type="button"
                onClick={() => setShowAdvancedWorkerUrl(true)}
                className="font-semibold text-blue-600 hover:underline"
              >
                Đổi URL
              </button>
            </div>
          ) : (
            <div>
              <label htmlFor="sync-worker-url" className="block text-xs font-semibold text-slate-700">
                Địa chỉ Cloudflare Worker (URL)
              </label>
              <input
                id="sync-worker-url"
                type="url"
                autoComplete="url"
                value={workerUrlInput}
                onChange={(e) => setWorkerUrlInput(e.target.value)}
                placeholder="https://toeic-sync-worker.ten-ban.workers.dev"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>
          )}

          <div>
            <label htmlFor="sync-secret-code" className="block text-xs font-semibold text-slate-700">
              Mã đồng bộ bí mật (Sync Code)
            </label>
            <div className="relative mt-1.5">
              <input
                id="sync-secret-code"
                type={showSyncCode ? 'text' : 'password'}
                autoComplete="off"
                value={syncCodeInput}
                onChange={(e) => {
                  const raw = e.target.value;
                  const hashIdx = raw.indexOf('#');
                  if (hashIdx !== -1) {
                    const parsed = extractSyncConfigFromHash(raw.slice(hashIdx));
                    if (parsed?.syncCode) {
                      setSyncCodeInput(parsed.syncCode);
                      if (parsed.apiUrl) {
                        setWorkerUrlInput(parsed.apiUrl);
                      }
                      return;
                    }
                  }
                  setSyncCodeInput(raw);
                }}
                placeholder="Dán mã đồng bộ riêng của bạn vào đây..."
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pr-10 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowSyncCode((v) => !v)}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                aria-label="Hiện/ẩn Mã đồng bộ"
              >
                {showSyncCode ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5 pt-1">
            {(!isSyncConnected || syncCredentialsDirty) && (
              <button
                type="submit"
                disabled={syncBusy}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {syncBusy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Cloud className="h-4 w-4" aria-hidden="true" />}
                Lưu &amp; Kết nối đồng bộ
              </button>
            )}

            {isSyncConnected && (
              <button
                type="button"
                disabled={syncBusy}
                onClick={() => handleManualSync('auto')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                <RefreshCw className={`h-4 w-4 ${syncBusy ? 'animate-spin' : ''}`} aria-hidden="true" />
                Đồng bộ ngay
              </button>
            )}

            {(isSyncConnected || (syncCodeInput.trim() && effectiveUrl)) && (
              <button
                type="button"
                onClick={handleCopySyncLink}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-100"
              >
                {syncLinkCopied ? (
                  <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                ) : (
                  <Link2 className="h-4 w-4" aria-hidden="true" />
                )}
                {syncLinkCopied ? 'Đã copy link cài điện thoại' : 'Copy link cài cho điện thoại'}
              </button>
            )}

            {isSyncConnected && (
              <>
                <button
                  type="button"
                  disabled={syncBusy}
                  onClick={() => handleManualSync('pull')}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 sm:text-sm"
                >
                  <Download className="h-4 w-4" aria-hidden="true" /> Kéo về máy này
                </button>
                <button
                  type="button"
                  disabled={syncBusy}
                  onClick={() => handleManualSync('push')}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 sm:text-sm"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" /> Đẩy lên đám mây
                </button>
                <button
                  type="button"
                  disabled={syncBusy}
                  onClick={() => {
                    if (window.confirm('Ngắt kết nối đồng bộ trên máy này? Tiến độ học trên máy và trên Cloudflare D1 vẫn được giữ nguyên.')) {
                      onDisconnectCloudSync?.();
                      setSyncFeedback({ ok: true, message: 'Đã ngắt kết nối đồng bộ trên máy này (giữ nguyên dữ liệu học).' });
                    }
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60 sm:text-sm"
                >
                  <Unplug className="h-4 w-4" aria-hidden="true" /> Ngắt kết nối
                </button>
              </>
            )}
          </div>
        </form>

        <div role="status" aria-live="polite">
          {(syncFeedback || (syncStatus?.phase === 'error' && syncStatus?.message)) && (
            <div
              className={`mt-3 flex items-start gap-2 rounded-xl p-3 text-xs font-medium sm:text-sm ${
                (syncFeedback ? syncFeedback.ok : false)
                  ? 'bg-emerald-50 text-emerald-800'
                  : 'bg-rose-50 text-rose-800'
              }`}
            >
              {syncFeedback?.ok ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
              )}
              <span>{syncFeedback ? syncFeedback.message : syncStatus.message}</span>
            </div>
          )}
        </div>
      </div>

      {/* Gemini API Key Section */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-indigo-600" />
          <h2 className="text-lg font-bold text-slate-900">Cài đặt Gia sư AI TOEIC (Gemini API)</h2>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          API Key chỉ lưu cục bộ trong <code>localStorage</code> trên máy bạn. Lấy key miễn phí tại{' '}
          <a
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline"
          >
            Google AI Studio <ExternalLink className="h-3.5 w-3.5" />
          </a>
          .
        </p>

        <div className="mt-3 rounded-xl border border-indigo-100 bg-indigo-50/70 p-3.5 text-xs leading-relaxed text-indigo-950">
          <p className="font-bold text-indigo-900">
            API Key là gì? (Miễn phí — chỉ cần lấy 1 lần)
          </p>
          <p className="mt-1 text-indigo-900/90">
            Đây giống như "mật khẩu cá nhân" để trang web gọi trực tiếp AI của Google mà không tốn tiền chủ web. Vì web không có máy chủ riêng nên bạn và bạn của bạn mỗi người tự dán 1 key miễn phí dùng riêng:
          </p>
          <ol className="mt-1.5 list-decimal space-y-1 pl-4">
            <li>
              Mở{' '}
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noreferrer"
                className="font-bold text-blue-700 underline"
              >
                Google AI Studio
              </a>{' '}
              và đăng nhập bằng Gmail.
            </li>
            <li>
              Bấm nút <strong>Create API key</strong> → bấm Copy đoạn mã (bắt đầu bằng <code>AIza...</code> hoặc <code>AQ...</code>).
            </li>
            <li>Dán vào ô bên dưới rồi bấm <strong>Lưu &amp; Kiểm tra kết nối</strong> (máy tự nhớ cho các lần sau).</li>
            <li>
              Muốn chia sẻ cho bạn bè dùng chung? Bấm <strong>Copy link chia sẻ cho bạn bè</strong> và gửi riêng qua Zalo/Messenger — bạn của bạn mở link 1 lần là tự lưu key luôn.
            </li>
          </ol>
        </div>

        <form onSubmit={handleSaveAndTest} className="mt-4 space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Gemini API Key</label>
            <div className="mt-1.5 flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="Dán Gemini API Key của bạn vào đây (AIza... hoặc AQ...)"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pr-10 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label="Hiện/ẩn API Key"
                >
                  {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>

          <div className="max-w-xs">
            <label className="block text-xs font-semibold text-slate-700">Model Gemini</label>
            <select
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
            >
              {GEMINI_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              type="submit"
              disabled={testing}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {testing && <Loader2 className="h-4 w-4 animate-spin" />}
              Lưu & Kiểm tra kết nối
            </button>
            <button
              type="button"
              onClick={handleSaveOnly}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Chỉ lưu Key
            </button>
            <button
              type="button"
              onClick={handleCopyShareLink}
              disabled={!apiKey.trim()}
              className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm font-semibold text-indigo-700 hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {shareCopied ? <Check className="h-4 w-4 text-emerald-600" /> : <Link2 className="h-4 w-4" />}
              {shareCopied ? 'Đã copy link chia sẻ' : 'Copy link chia sẻ cho bạn bè'}
            </button>
          </div>
        </form>

        {shareFeedback && (
          <div
            className={`mt-3 flex items-start gap-2 rounded-xl p-3 text-xs font-medium sm:text-sm ${
              shareFeedback.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'
            }`}
          >
            {shareFeedback.ok ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            )}
            <span>{shareFeedback.message}</span>
          </div>
        )}

        {testResult && (
          <div
            className={`mt-3 flex items-start gap-2 rounded-xl p-3 text-xs font-medium sm:text-sm ${
              testResult.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'
            }`}
          >
            {testResult.ok ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            )}
            <span>{testResult.message}</span>
          </div>
        )}
      </div>

      {/* Share Custom Content Pack Between 2 Devices */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <Share2 className="h-5 w-5 text-blue-600" />
          <h3 className="text-base font-bold text-slate-900 sm:text-lg">
            Chia sẻ bộ đề tự thêm (cho 2 máy khác nhau)
          </h3>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          Xuất riêng phần từ vựng, câu Part 5 và câu nghe bạn đã nạp thêm để gửi qua Zalo/Messenger cho bạn học cùng nạp — <strong>không ghi đè tiến độ học hay API Key</strong> của người nhận.
        </p>
        <p className="mt-1.5 text-xs font-medium text-slate-600">
          Hiện có trên máy: <strong>{customVocabCount}</strong> từ vựng • <strong>{customGrammarCount}</strong> câu Part 5 • <strong>{customListeningCount}</strong> câu nghe • <strong>{customReadingCount}</strong> bài đọc tự nạp.
        </p>

        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={totalCustomCount === 0}
            onClick={() => exportContentPackJson(appState)}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-4 w-4" /> Xuất bộ đề gửi bạn (.json)
          </button>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            <Upload className="h-4 w-4" /> Nhập bộ đề từ bạn (.json)
            <input type="file" accept=".json,application/json" onChange={handleImportContentPack} className="hidden" />
          </label>
        </div>

        {packFeedback && (
          <div
            className={`mt-3 rounded-xl p-3 text-xs font-medium sm:text-sm ${
              packFeedback.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'
            }`}
          >
            {packFeedback.message}
          </div>
        )}
      </div>

      {/* Backup & Restore Section */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-base font-bold text-slate-900 sm:text-lg">
          Sao lưu & Khôi phục dữ liệu (Backup / Restore JSON)
        </h3>
        <p className="mt-1 text-sm text-slate-500">
          Xuất toàn bộ tiến độ học, lịch ôn SRS, sổ lỗi sai và sổ tay ra file JSON để chuyển sang điện thoại hoặc máy tính khác.
        </p>

        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => exportBackupJson(appState)}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Download className="h-4 w-4" /> Xuất dữ liệu sao lưu (.json)
          </button>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            <Upload className="h-4 w-4" /> Nhập file khôi phục (.json)
            <input type="file" accept=".json,application/json" onChange={handleImportBackup} className="hidden" />
          </label>

          <button
            type="button"
            onClick={() => {
              if (window.confirm('Bạn có chắc muốn đặt lại toàn bộ tiến độ học (giữ nguyên API Key)?')) {
                onResetProgress();
                setRestoreFeedback({ ok: true, message: 'Đã đặt lại tiến độ học về ban đầu.' });
              }
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700 hover:bg-rose-100"
          >
            <Trash2 className="h-4 w-4" /> Đặt lại tiến độ
          </button>
        </div>

        {restoreFeedback && (
          <div
            className={`mt-3 rounded-xl p-3 text-xs font-medium sm:text-sm ${
              restoreFeedback.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'
            }`}
          >
            {restoreFeedback.message}
          </div>
        )}
      </div>

      {/* Saved AI Notebook */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <Bookmark className="h-5 w-5 text-blue-600" />
          <h3 className="text-base font-bold text-slate-900 sm:text-lg">
            Sổ tay AI đã lưu ({appState.notebook.length})
          </h3>
        </div>

        {appState.notebook.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">
            Chưa có ghi chú nào. Khi trò chuyện với Gia sư AI, bấm nút "Lưu vào Sổ tay" để lưu mẹo hay tại đây.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {appState.notebook.map((note) => (
              <div key={note.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-blue-700">
                    {note.label} • {new Date(note.createdAt).toLocaleDateString('vi-VN')}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteNote(note.id)}
                    className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-rose-600"
                    title="Xóa ghi chú"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-slate-700 sm:text-sm">
                  {note.content}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
