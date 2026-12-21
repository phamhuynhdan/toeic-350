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

export default function SettingsModule({
  appState,
  allSeedData,
  onSaveSettings,
  onRestoreState,
  onResetProgress,
  onDeleteNote,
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

  useEffect(() => {
    setApiKey(appState.settings.geminiApiKey || '');
    setModel(appState.settings.geminiModel || 'gemini-4-hydrogen');
  }, [appState.settings.geminiApiKey, appState.settings.geminiModel]);

  useEffect(() => {
    if (!shareCopied) return undefined;
    const timer = setTimeout(() => setShareCopied(false), 2500);
    return () => clearTimeout(timer);
  }, [shareCopied]);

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
