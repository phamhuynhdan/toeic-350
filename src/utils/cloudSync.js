import { mergeWithDefault, reconcileStreakFreeze, getTodayKey } from './storage.js';

export const SYNC_STORAGE_KEY = 'toeic350_cloud_sync_v1';
export const LEGACY_GIST_SYNC_KEY = 'toeic350_sync_v1';
export const SYNC_SCHEMA_VERSION = 2;
const KEEPALIVE_MAX_BYTES = 60000;

export function normalizeSyncApiUrl(raw) {
  const text = String(raw || '').trim();
  if (!text) return '';
  try {
    const parsed = new URL(text);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    const cleanPath = parsed.pathname.replace(/\/+(sync|health)\/?$/i, '').replace(/\/+$/, '');
    return `${parsed.origin}${cleanPath}`;
  } catch {
    return '';
  }
}

export const DEFAULT_SYNC_API_URL = normalizeSyncApiUrl(
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SYNC_API_URL) || ''
);

export function getEffectiveSyncApiUrl(config) {
  return normalizeSyncApiUrl(config?.apiUrl) || DEFAULT_SYNC_API_URL;
}

export function getDefaultSyncConfig() {
  return {
    enabled: false,
    apiUrl: DEFAULT_SYNC_API_URL,
    syncCode: '',
    userId: '',
    lastSyncedAt: 0,
    lastSyncedVersion: 0,
    lastSyncedRemoteUpdatedAt: 0,
    lastSyncedDigest: '',
    localUpdatedAt: 0,
  };
}

export function loadSyncConfig() {
  try {
    const raw = localStorage.getItem(SYNC_STORAGE_KEY);
    if (!raw) return getDefaultSyncConfig();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return getDefaultSyncConfig();
    const def = getDefaultSyncConfig();
    const apiUrl = normalizeSyncApiUrl(parsed.apiUrl) || DEFAULT_SYNC_API_URL;
    const syncCode = String(parsed.syncCode || '').trim();
    const lastSyncedVersion = Number.isInteger(Number(parsed.lastSyncedVersion))
      ? Math.max(0, Number(parsed.lastSyncedVersion))
      : 0;
    return {
      ...def,
      enabled: Boolean(parsed.enabled && syncCode && apiUrl),
      apiUrl,
      syncCode,
      userId: typeof parsed.userId === 'string' ? parsed.userId.trim() : '',
      lastSyncedAt: Number.isFinite(Number(parsed.lastSyncedAt)) ? Number(parsed.lastSyncedAt) : 0,
      lastSyncedVersion,
      lastSyncedRemoteUpdatedAt: Number.isFinite(Number(parsed.lastSyncedRemoteUpdatedAt))
        ? Number(parsed.lastSyncedRemoteUpdatedAt)
        : 0,
      lastSyncedDigest: typeof parsed.lastSyncedDigest === 'string' ? parsed.lastSyncedDigest : '',
      localUpdatedAt: Number.isFinite(Number(parsed.localUpdatedAt)) ? Number(parsed.localUpdatedAt) : 0,
    };
  } catch {
    return getDefaultSyncConfig();
  }
}

export function saveSyncConfig(config) {
  try {
    localStorage.setItem(SYNC_STORAGE_KEY, JSON.stringify(config));
    localStorage.removeItem(LEGACY_GIST_SYNC_KEY);
    return true;
  } catch {
    return false;
  }
}

export function clearSyncConfig() {
  const def = getDefaultSyncConfig();
  try {
    localStorage.removeItem(SYNC_STORAGE_KEY);
    localStorage.removeItem(LEGACY_GIST_SYNC_KEY);
  } catch {
    // Ignore storage removal errors
  }
  return def;
}

export function extractSyncConfigFromHash(hashString) {
  const raw = String(hashString || '').replace(/^#/, '');
  if (!raw) return null;
  const params = new URLSearchParams(raw);
  const syncCode = (params.get('sync') || '').trim();
  if (!syncCode) return null;
  const rawApi = (params.get('api') || params.get('syncUrl') || '').trim();
  const apiUrl = normalizeSyncApiUrl(rawApi);
  return {
    syncCode,
    ...(apiUrl ? { apiUrl } : {}),
  };
}

export function buildSyncShareUrl(syncCode, apiUrl = DEFAULT_SYNC_API_URL, baseUrl = '') {
  const cleanCode = String(syncCode || '').trim();
  if (!cleanCode) return '';
  const cleanApi = normalizeSyncApiUrl(apiUrl);
  const params = new URLSearchParams({ sync: cleanCode });
  if (cleanApi && cleanApi !== DEFAULT_SYNC_API_URL) {
    params.set('api', cleanApi);
  }
  const resolvedBase =
    baseUrl ||
    (typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '');
  return `${resolvedBase}#${params.toString()}`;
}

export function stripVolatileFieldsForSync(state) {
  const merged = mergeWithDefault(state);
  const reminder = { ...(merged.reminder || {}) };
  delete reminder.lastNotifiedDate;
  delete reminder.lastNotifiedMorning;
  delete reminder.lastNotifiedEvening;
  return {
    ...merged,
    reminder,
  };
}

export function serializeSyncState(state) {
  return JSON.stringify(stripVolatileFieldsForSync(state));
}

export function isEffectivelyEmptyState(state) {
  const s = mergeWithDefault(state);
  const hasStreak = (s.streak?.count || 0) > 0 || (s.streak?.studyDates || []).length > 0;
  const hasDailyLog = Object.keys(s.dailyLog || {}).length > 0;
  const hasVocab =
    Object.keys(s.vocab?.srs || {}).length > 0 ||
    (s.vocab?.customItems || []).length > 0 ||
    (s.vocab?.masteredIpaIds || []).length > 0;
  const hasGrammar =
    Object.keys(s.grammar?.answers || {}).length > 0 ||
    (s.grammar?.customQuestions || []).length > 0;
  const hasReading =
    Object.keys(s.reading?.answers || {}).length > 0 ||
    (s.reading?.customPassages || []).length > 0;
  const hasListening =
    (s.listening?.completedIds || []).length > 0 ||
    (s.listening?.customItems || []).length > 0;
  const hasGamification = (s.gamification?.xp || 0) > 0;
  const hasQuickChecks = (s.quickChecks?.history || []).length > 0;
  const hasStageExams = Object.keys(s.stageExams?.history || {}).length > 0;
  const hasNotebook = (s.notebook || []).length > 0;
  const movedWeek = (s.currentWeek || 1) > 1;
  return !(
    movedWeek ||
    hasStreak ||
    hasDailyLog ||
    hasVocab ||
    hasGrammar ||
    hasReading ||
    hasListening ||
    hasGamification ||
    hasQuickChecks ||
    hasStageExams ||
    hasNotebook
  );
}

export function mergeRemoteIntoLocal(remoteState, localState, todayKey = getTodayKey()) {
  const remoteMerged = mergeWithDefault(remoteState);
  const localMerged = mergeWithDefault(localState);
  const merged = {
    ...remoteMerged,
    reminder: {
      ...remoteMerged.reminder,
      lastNotifiedDate: localMerged.reminder?.lastNotifiedDate ?? null,
      lastNotifiedMorning: localMerged.reminder?.lastNotifiedMorning ?? null,
      lastNotifiedEvening: localMerged.reminder?.lastNotifiedEvening ?? null,
    },
    settings: {
      ...remoteMerged.settings,
      geminiApiKey: remoteMerged.settings?.geminiApiKey || localMerged.settings?.geminiApiKey || '',
    },
  };
  return reconcileStreakFreeze(merged, todayKey);
}

function buildAuthHeaders(syncCode, hasJsonBody = false) {
  const headers = {
    Accept: 'application/json',
    Authorization: `Bearer ${String(syncCode || '').trim()}`,
  };
  if (hasJsonBody) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}

function mapWorkerError(status, serverMessage = '') {
  if (status === 401) {
    return 'Mã đồng bộ không đúng hoặc chưa được cài trong Worker Secrets (401).';
  }
  if (status === 403) {
    return 'Tên miền hiện tại chưa được phép gọi Worker (CORS 403). Kiểm tra ALLOWED_ORIGINS trong wrangler.toml.';
  }
  if (status === 404) {
    return 'Không tìm thấy endpoint /sync (404). Kiểm tra lại địa chỉ Cloudflare Worker.';
  }
  if (status === 413) {
    return 'Dữ liệu học vượt quá giới hạn 900 KB của một bản ghi đồng bộ (413).';
  }
  if (status >= 500) {
    return (
      serverMessage ||
      `Lỗi máy chủ Cloudflare Worker / D1 (${status}). Kiểm tra đã chạy schema.sql và gắn binding DB chưa.`
    );
  }
  return serverMessage || `Lỗi đồng bộ Cloudflare (${status}).`;
}

async function readErrorBody(res) {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

export async function fetchRemoteProgress(apiUrl, syncCode, fetchImpl = fetch) {
  const cleanUrl = normalizeSyncApiUrl(apiUrl);
  const cleanCode = String(syncCode || '').trim();
  if (!cleanUrl) {
    return { ok: false, error: 'Vui lòng nhập địa chỉ Cloudflare Worker (URL).' };
  }
  if (!cleanCode) {
    return { ok: false, error: 'Vui lòng nhập Mã đồng bộ (Sync Code).' };
  }

  let res;
  try {
    res = await fetchImpl(`${cleanUrl}/sync`, {
      method: 'GET',
      cache: 'no-store',
      headers: buildAuthHeaders(cleanCode, false),
    });
  } catch {
    return { ok: false, error: 'Không thể kết nối Cloudflare Worker. Kiểm tra mạng hoặc địa chỉ Worker.' };
  }

  const body = await readErrorBody(res);
  if (!res.ok) {
    return { ok: false, status: res.status, error: mapWorkerError(res.status, body?.error || '') };
  }

  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Phản hồi từ Cloudflare Worker không hợp lệ.' };
  }

  const version = Number.isInteger(Number(body.version)) ? Math.max(0, Number(body.version)) : 0;
  const updatedAt = Number.isFinite(Number(body.updatedAt)) ? Math.max(0, Number(body.updatedAt)) : 0;
  const userId = typeof body.userId === 'string' ? body.userId : '';

  if (body.empty || !body.data || typeof body.data !== 'object') {
    return { ok: true, empty: true, userId, version, updatedAt, state: null };
  }

  return {
    ok: true,
    empty: false,
    userId,
    version,
    updatedAt,
    state: mergeWithDefault(body.data),
  };
}

export function buildPushRequestBody(state, { expectedVersion = 0, expectedUpdatedAt = 0, force = false } = {}) {
  return JSON.stringify({
    schemaVersion: SYNC_SCHEMA_VERSION,
    expectedVersion: Math.max(0, Math.trunc(Number(expectedVersion) || 0)),
    expectedUpdatedAt: Math.max(0, Math.trunc(Number(expectedUpdatedAt) || 0)),
    force: Boolean(force),
    data: stripVolatileFieldsForSync(state),
  });
}

function getUtf8ByteLength(text) {
  return typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(text).byteLength : text.length;
}

export async function pushRemoteProgress(
  apiUrl,
  syncCode,
  state,
  { expectedVersion = 0, expectedUpdatedAt = 0, force = false, allowKeepalive = false } = {},
  fetchImpl = fetch
) {
  const cleanUrl = normalizeSyncApiUrl(apiUrl);
  const cleanCode = String(syncCode || '').trim();
  if (!cleanUrl || !cleanCode) {
    return { ok: false, error: 'Thiếu địa chỉ Worker hoặc Mã đồng bộ.' };
  }

  const bodyStr = buildPushRequestBody(state, { expectedVersion, expectedUpdatedAt, force });
  const init = {
    method: allowKeepalive ? 'POST' : 'PUT',
    headers: buildAuthHeaders(cleanCode, true),
    body: bodyStr,
  };
  if (allowKeepalive && getUtf8ByteLength(bodyStr) < KEEPALIVE_MAX_BYTES) {
    init.keepalive = true;
  }

  let res;
  try {
    res = await fetchImpl(`${cleanUrl}/sync`, init);
  } catch {
    return { ok: false, error: 'Không thể đẩy tiến độ lên Cloudflare Worker. Kiểm tra kết nối mạng.' };
  }

  const body = await readErrorBody(res);

  if (res.status === 409) {
    const remoteVersion = Number.isInteger(Number(body?.version)) ? Math.max(0, Number(body.version)) : 0;
    const remoteUpdatedAt = Number.isFinite(Number(body?.updatedAt)) ? Math.max(0, Number(body.updatedAt)) : 0;
    const hasRemoteData = Boolean(body?.data && typeof body.data === 'object');
    return {
      ok: false,
      conflict: true,
      status: 409,
      error: body?.error || 'Dữ liệu trên đám mây đã có bản mới hơn.',
      remote: {
        ok: true,
        empty: !hasRemoteData,
        userId: typeof body?.userId === 'string' ? body.userId : '',
        version: remoteVersion,
        updatedAt: remoteUpdatedAt,
        state: hasRemoteData ? mergeWithDefault(body.data) : null,
      },
    };
  }

  if (!res.ok) {
    return { ok: false, status: res.status, error: mapWorkerError(res.status, body?.error || '') };
  }

  const nextVersion = Number.isInteger(Number(body?.version)) ? Math.max(1, Number(body.version)) : expectedVersion + 1;
  const nextUpdatedAt = Number.isFinite(Number(body?.updatedAt)) && Number(body.updatedAt) > 0
    ? Number(body.updatedAt)
    : Date.now();

  return {
    ok: true,
    userId: typeof body?.userId === 'string' ? body.userId : '',
    version: nextVersion,
    updatedAt: nextUpdatedAt,
  };
}

// Dùng fetchLater() (Chrome 135+ / Android Chrome) làm lưới an toàn nếu tab bị đóng đột ngột
// trong khoảng chờ debounce 2.5s; AbortController hủy ngay khi đẩy bình thường hoặc keepalive chạy.
export function scheduleDeferredPush(
  apiUrl,
  syncCode,
  state,
  { expectedVersion = 0, expectedUpdatedAt = 0 } = {}
) {
  if (typeof globalThis.fetchLater !== 'function' || typeof AbortController === 'undefined') {
    return null;
  }
  const cleanUrl = normalizeSyncApiUrl(apiUrl);
  const cleanCode = String(syncCode || '').trim();
  if (!cleanUrl || !cleanCode) return null;

  const bodyStr = buildPushRequestBody(state, { expectedVersion, expectedUpdatedAt, force: false });
  if (getUtf8ByteLength(bodyStr) >= KEEPALIVE_MAX_BYTES) return null;

  const controller = new AbortController();
  try {
    globalThis.fetchLater(`${cleanUrl}/sync`, {
      method: 'POST',
      headers: buildAuthHeaders(cleanCode, true),
      body: bodyStr,
      signal: controller.signal,
    });
    return controller;
  } catch {
    return null;
  }
}

export function decideSyncAction({
  localState,
  localDirty = false,
  lastSyncedVersion = 0,
  lastSyncedRemoteUpdatedAt = 0,
  remote,
}) {
  if (!remote || !remote.ok) {
    return { action: 'noop', reason: 'remote_error' };
  }
  if (remote.empty || !remote.state) {
    return { action: 'push', reason: 'remote_empty' };
  }

  const localEmpty = isEffectivelyEmptyState(localState);
  const remoteEmpty = isEffectivelyEmptyState(remote.state);
  const neverSyncedBefore = !lastSyncedVersion && !lastSyncedRemoteUpdatedAt;
  if (localEmpty && !remoteEmpty && (!localDirty || neverSyncedBefore)) {
    return { action: 'pull', reason: 'local_empty' };
  }

  if (serializeSyncState(localState) === serializeSyncState(remote.state)) {
    return { action: 'noop', reason: 'identical' };
  }

  const remoteVersion = Number(remote.version) || 0;
  const knownVersion = Number(lastSyncedVersion) || 0;
  const remoteUpdatedAt = Number(remote.updatedAt) || 0;
  const knownUpdatedAt = Number(lastSyncedRemoteUpdatedAt) || 0;

  const remoteChanged =
    (remoteVersion > 0 && remoteVersion !== knownVersion) || remoteUpdatedAt > knownUpdatedAt;

  if (remoteChanged) {
    if (!localDirty) {
      return { action: 'pull', reason: 'remote_newer' };
    }
    return { action: 'conflict', reason: 'both_changed' };
  }

  if (localDirty) {
    return { action: 'push', reason: 'local_newer' };
  }

  return { action: 'noop', reason: 'up_to_date' };
}

export function formatSyncTime(ts) {
  if (!ts || !Number.isFinite(Number(ts))) return '';
  try {
    return new Date(Number(ts)).toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function formatSyncDateTime(ts) {
  if (!ts || !Number.isFinite(Number(ts))) return 'không rõ';
  try {
    return new Date(Number(ts)).toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
    });
  } catch {
    return 'không rõ';
  }
}
