const MAX_BODY_BYTES = 900 * 1024; // 900 KB (an toàn dưới giới hạn 1 MB/hàng của Cloudflare D1)
const DEFAULT_ALLOWED_ORIGINS = ['https://phamhuynhdan.github.io'];
const LOCAL_DEV_ORIGIN_RE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/i;

function parseAllowedOrigins(rawValue) {
  const configured = String(rawValue || '')
    .split(',')
    .map((item) => item.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return configured.length > 0 ? configured : DEFAULT_ALLOWED_ORIGINS;
}

export function resolveCorsOrigin(originHeader, allowedOriginsRaw) {
  if (!originHeader) {
    return { allowed: true, allowOrigin: '' };
  }
  const normalized = String(originHeader).trim().replace(/\/+$/, '');
  if (LOCAL_DEV_ORIGIN_RE.test(normalized)) {
    return { allowed: true, allowOrigin: normalized };
  }
  const allowedList = parseAllowedOrigins(allowedOriginsRaw);
  if (allowedList.includes(normalized)) {
    return { allowed: true, allowOrigin: normalized };
  }
  return { allowed: false, allowOrigin: '' };
}

function buildResponseHeaders(allowOrigin, extra = {}) {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
    ...extra,
  });
  if (allowOrigin) {
    headers.set('Access-Control-Allow-Origin', allowOrigin);
    headers.set('Access-Control-Allow-Methods', 'GET, PUT, POST, OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    headers.set('Access-Control-Max-Age', '86400');
  }
  return headers;
}

function jsonResponse(body, status, allowOrigin) {
  return new Response(JSON.stringify(body), {
    status,
    headers: buildResponseHeaders(allowOrigin),
  });
}

async function timingSafeCompareStrings(provided, expected) {
  const encoder = new TextEncoder();
  const [providedHash, expectedHash] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(provided)),
    crypto.subtle.digest('SHA-256', encoder.encode(expected)),
  ]);
  if (typeof crypto.subtle.timingSafeEqual === 'function') {
    return crypto.subtle.timingSafeEqual(providedHash, expectedHash);
  }
  const a = new Uint8Array(providedHash);
  const b = new Uint8Array(expectedHash);
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export function extractBearerToken(request) {
  const auth = request.headers.get('Authorization') || '';
  const match = auth.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

export async function authenticateSyncCode(providedCode, env) {
  const cleanProvided = String(providedCode || '').trim();
  if (!cleanProvided) return null;

  const candidates = [
    { userId: 'user1', secret: String(env?.SYNC_CODE_USER1 || '').trim() },
    { userId: 'user2', secret: String(env?.SYNC_CODE_USER2 || '').trim() },
  ].filter((entry) => entry.secret.length > 0);

  if (candidates.length === 0) return null;

  // So sánh cả 2 khóa bằng constant-time để không lộ thông tin qua thời gian phản hồi
  const matches = await Promise.all(
    candidates.map(async (entry) => ({
      userId: entry.userId,
      matched: await timingSafeCompareStrings(cleanProvided, entry.secret),
    }))
  );

  const hit = matches.find((item) => item.matched);
  return hit ? hit.userId : null;
}

async function readBoundedJsonBody(request, maxBytes = MAX_BODY_BYTES) {
  const contentLengthHeader = request.headers.get('Content-Length');
  if (contentLengthHeader !== null) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return { ok: false, status: 413, error: 'Dữ liệu đồng bộ vượt quá dung lượng cho phép (900 KB).' };
    }
  }

  let rawText = '';
  if (request.body && typeof request.body.getReader === 'function') {
    const reader = request.body.getReader();
    const decoder = new TextDecoder();
    let totalBytes = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel().catch(() => {});
          return { ok: false, status: 413, error: 'Dữ liệu đồng bộ vượt quá dung lượng cho phép (900 KB).' };
        }
        rawText += decoder.decode(value, { stream: true });
      }
      rawText += decoder.decode();
    } catch {
      return { ok: false, status: 400, error: 'Không thể đọc nội dung yêu cầu.' };
    }
  } else {
    rawText = await request.text();
    const actualBytes = new TextEncoder().encode(rawText).byteLength;
    if (actualBytes > maxBytes) {
      return { ok: false, status: 413, error: 'Dữ liệu đồng bộ vượt quá dung lượng cho phép (900 KB).' };
    }
  }

  if (!rawText.trim()) {
    return { ok: false, status: 400, error: 'Thiếu dữ liệu JSON gửi lên.' };
  }

  try {
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, status: 400, error: 'Payload đồng bộ phải là một object JSON.' };
    }
    return { ok: true, body: parsed };
  } catch {
    return { ok: false, status: 400, error: 'Nội dung gửi lên không phải JSON hợp lệ.' };
  }
}

function isValidAppStateObject(candidate) {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return false;
  return 'vocab' in candidate || 'grammar' in candidate || 'settings' in candidate;
}

function parseStoredRow(row) {
  if (!row) return null;
  let data = null;
  try {
    data = JSON.parse(row.data);
  } catch {
    data = null;
  }
  return {
    version: Number(row.version) || 0,
    updatedAt: Number(row.updated_at) || 0,
    data,
  };
}

async function selectUserRow(db, userId) {
  return db
    .prepare('SELECT user_id, data, version, updated_at FROM user_progress WHERE user_id = ?1')
    .bind(userId)
    .first();
}

async function handleGetSync(db, userId, allowOrigin) {
  const row = await selectUserRow(db, userId);
  if (!row) {
    return jsonResponse(
      { ok: true, empty: true, userId, version: 0, updatedAt: 0, data: null },
      200,
      allowOrigin
    );
  }
  const parsed = parseStoredRow(row);
  if (!parsed || !parsed.data) {
    return jsonResponse(
      { ok: true, empty: true, userId, version: parsed?.version || 0, updatedAt: parsed?.updatedAt || 0, data: null },
      200,
      allowOrigin
    );
  }
  return jsonResponse(
    {
      ok: true,
      empty: false,
      userId,
      version: parsed.version,
      updatedAt: parsed.updatedAt,
      data: parsed.data,
    },
    200,
    allowOrigin
  );
}

async function handleWriteSync(request, db, userId, allowOrigin) {
  const readRes = await readBoundedJsonBody(request, MAX_BODY_BYTES);
  if (!readRes.ok) {
    return jsonResponse({ ok: false, error: readRes.error }, readRes.status, allowOrigin);
  }

  const { data, expectedVersion, expectedUpdatedAt, force = false } = readRes.body;
  if (!isValidAppStateObject(data)) {
    return jsonResponse(
      { ok: false, error: 'Dữ liệu tiến độ học không đúng cấu trúc ứng dụng TOEIC.' },
      400,
      allowOrigin
    );
  }

  const serializedData = JSON.stringify(data);
  const serializedBytes = new TextEncoder().encode(serializedData).byteLength;
  if (serializedBytes > MAX_BODY_BYTES) {
    return jsonResponse(
      { ok: false, error: 'Dữ liệu tiến độ vượt quá dung lượng cho phép (900 KB).' },
      413,
      allowOrigin
    );
  }

  const serverNow = Date.now();
  const isForced = Boolean(force);

  if (isForced) {
    await db
      .prepare(
        `INSERT INTO user_progress (user_id, data, version, updated_at)
         VALUES (?1, ?2, 1, ?3)
         ON CONFLICT(user_id) DO UPDATE SET
           data = excluded.data,
           version = user_progress.version + 1,
           updated_at = MAX(excluded.updated_at, user_progress.updated_at + 1)`
      )
      .bind(userId, serializedData, serverNow)
      .run();

    const saved = await selectUserRow(db, userId);
    return jsonResponse(
      {
        ok: true,
        userId,
        version: Number(saved?.version) || 1,
        updatedAt: Number(saved?.updated_at) || serverNow,
      },
      200,
      allowOrigin
    );
  }

  const hasExpectedVersion =
    expectedVersion !== undefined &&
    expectedVersion !== null &&
    Number.isInteger(Number(expectedVersion)) &&
    Number(expectedVersion) >= 0;
  const hasExpectedUpdatedAt =
    expectedUpdatedAt !== undefined &&
    expectedUpdatedAt !== null &&
    Number.isFinite(Number(expectedUpdatedAt)) &&
    Number(expectedUpdatedAt) >= 0;

  const targetVersion = hasExpectedVersion ? Number(expectedVersion) : 0;

  const buildConflictResponse = async () => {
    const existingRow = await selectUserRow(db, userId);
    const existing = parseStoredRow(existingRow);
    return jsonResponse(
      {
        ok: false,
        conflict: true,
        error: 'Dữ liệu trên đám mây đã có phiên bản mới hơn.',
        userId,
        version: existing?.version || 0,
        updatedAt: existing?.updatedAt || 0,
        data: existing?.data || null,
      },
      409,
      allowOrigin
    );
  };

  // Trường hợp 1: Client gửi theo version (mặc định, chính xác và không lệ thuộc đồng hồ máy khách)
  if (hasExpectedVersion || !hasExpectedUpdatedAt) {
    if (targetVersion === 0) {
      const insertRes = await db
        .prepare(
          `INSERT OR IGNORE INTO user_progress (user_id, data, version, updated_at)
           VALUES (?1, ?2, 1, ?3)`
        )
        .bind(userId, serializedData, serverNow)
        .run();

      if ((insertRes?.meta?.changes || 0) === 1) {
        return jsonResponse({ ok: true, userId, version: 1, updatedAt: serverNow }, 200, allowOrigin);
      }
      return buildConflictResponse();
    }

    const updateRes = await db
      .prepare(
        `UPDATE user_progress
         SET data = ?1,
             version = version + 1,
             updated_at = MAX(?2, updated_at + 1)
         WHERE user_id = ?3 AND version = ?4`
      )
      .bind(serializedData, serverNow, userId, targetVersion)
      .run();

    if ((updateRes?.meta?.changes || 0) === 1) {
      const saved = await selectUserRow(db, userId);
      return jsonResponse(
        {
          ok: true,
          userId,
          version: Number(saved?.version) || targetVersion + 1,
          updatedAt: Number(saved?.updated_at) || serverNow,
        },
        200,
        allowOrigin
      );
    }

    // Nếu bảng bị làm trống (chưa có hàng), chèn mới thay vì kẹt xung đột
    const existingRow = await selectUserRow(db, userId);
    if (!existingRow) {
      const insertRes = await db
        .prepare(
          `INSERT OR IGNORE INTO user_progress (user_id, data, version, updated_at)
           VALUES (?1, ?2, 1, ?3)`
        )
        .bind(userId, serializedData, serverNow)
        .run();

      if ((insertRes?.meta?.changes || 0) === 1) {
        return jsonResponse({ ok: true, userId, version: 1, updatedAt: serverNow }, 200, allowOrigin);
      }
    }
    return buildConflictResponse();
  }

  // Trường hợp 2: Fallback kiểm tra theo updatedAt khi không gửi expectedVersion
  const targetUpdatedAt = Math.trunc(Number(expectedUpdatedAt));
  if (targetUpdatedAt === 0) {
    const insertRes = await db
      .prepare(
        `INSERT OR IGNORE INTO user_progress (user_id, data, version, updated_at)
         VALUES (?1, ?2, 1, ?3)`
      )
      .bind(userId, serializedData, serverNow)
      .run();

    if ((insertRes?.meta?.changes || 0) === 1) {
      return jsonResponse({ ok: true, userId, version: 1, updatedAt: serverNow }, 200, allowOrigin);
    }
    return buildConflictResponse();
  }

  const updateByTimeRes = await db
    .prepare(
      `UPDATE user_progress
       SET data = ?1,
           version = version + 1,
           updated_at = MAX(?2, updated_at + 1)
       WHERE user_id = ?3 AND updated_at <= ?4`
    )
    .bind(serializedData, serverNow, userId, targetUpdatedAt)
    .run();

  if ((updateByTimeRes?.meta?.changes || 0) === 1) {
    const saved = await selectUserRow(db, userId);
    return jsonResponse(
      {
        ok: true,
        userId,
        version: Number(saved?.version) || 1,
        updatedAt: Number(saved?.updated_at) || serverNow,
      },
      200,
      allowOrigin
    );
  }
  return buildConflictResponse();
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const originHeader = request.headers.get('Origin');
    const cors = resolveCorsOrigin(originHeader, env?.ALLOWED_ORIGINS);

    if (originHeader && !cors.allowed) {
      console.log(JSON.stringify({ event: 'cors_blocked', path: url.pathname }));
      return jsonResponse({ ok: false, error: 'Origin không được phép truy cập.' }, 403, '');
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: buildResponseHeaders(cors.allowOrigin),
      });
    }

    if (url.pathname === '/health' && request.method === 'GET') {
      return jsonResponse({ ok: true, service: 'toeic-sync-worker' }, 200, cors.allowOrigin);
    }

    if (url.pathname !== '/sync') {
      return jsonResponse({ ok: false, error: 'Không tìm thấy endpoint.' }, 404, cors.allowOrigin);
    }

    try {
      if (!env?.DB) {
        console.error(JSON.stringify({ event: 'missing_d1_binding', path: url.pathname }));
        return jsonResponse(
          { ok: false, error: 'Worker chưa gắn D1 database (binding DB).' },
          500,
          cors.allowOrigin
        );
      }

      const token = extractBearerToken(request);
      const userId = await authenticateSyncCode(token, env);
      if (!userId) {
        console.log(JSON.stringify({ event: 'auth_failed', method: request.method, path: url.pathname }));
        return jsonResponse(
          { ok: false, error: 'Mã đồng bộ không đúng hoặc chưa được cài trên Cloudflare Worker.' },
          401,
          cors.allowOrigin
        );
      }

      if (request.method === 'GET') {
        const res = await handleGetSync(env.DB, userId, cors.allowOrigin);
        console.log(JSON.stringify({ event: 'sync_get', userId, status: res.status }));
        return res;
      }

      if (request.method === 'PUT' || request.method === 'POST') {
        const res = await handleWriteSync(request, env.DB, userId, cors.allowOrigin);
        console.log(JSON.stringify({ event: 'sync_write', userId, method: request.method, status: res.status }));
        return res;
      }

      return jsonResponse({ ok: false, error: 'Phương thức HTTP không được hỗ trợ.' }, 405, cors.allowOrigin);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(JSON.stringify({ event: 'unhandled_error', method: request.method, path: url.pathname, error: message }));
      return jsonResponse({ ok: false, error: 'Lỗi máy chủ đồng bộ Cloudflare.' }, 500, cors.allowOrigin);
    }
  },
};
