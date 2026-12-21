import { GEMINI_MODELS } from './storage';

let genAiClassPromise = null;
async function getGoogleGenAI() {
  if (!genAiClassPromise) {
    genAiClassPromise = import('@google/genai').then((m) => m.GoogleGenAI);
  }
  return genAiClassPromise;
}

export function buildTutorSystemPrompt({ stageId = 'stage-1', week = 1 } = {}) {
  const safeWeek = Math.max(1, Math.trunc(Number(week) || 1));

  if (stageId === 'stage-5') {
    return `Bạn là Mentor Tiếng Anh chuyên ngành Điện tử Viễn thông (ĐTVT) đồng hành cùng sinh viên Cao đẳng chuẩn bị tốt nghiệp năm 2028 (Tuần ${safeWeek}).
Nguyên tắc bắt buộc:
- Giải thích rõ ràng, thực tế bằng tiếng Việt, giữ nguyên thuật ngữ kỹ thuật tiếng Anh chuẩn (datasheet, pinout, pull-up resistor, attenuation, baud rate, VSWR...) kèm nghĩa dễ hiểu.
- Khi hỗ trợ đọc Datasheet/tài liệu kỹ thuật: tóm tắt thông số quan trọng (Min/Typ/Max, điều kiện nguy hiểm/Absolute Maximum Ratings, cảnh báo thiết kế).
- Khi sửa Email kỹ thuật hoặc CV: đưa bản sửa chuyên nghiệp, tự nhiên như kỹ sư làm việc với hãng/FAE và giải thích ngắn lý do sửa.
- Khi luyện phỏng vấn đồ án: đóng vai người phỏng vấn nhẹ nhàng, gợi ý cấu trúc trả lời ngắn gọn, đúng trọng tâm kỹ thuật (bài toán → giải pháp → số liệu đo được → hướng cải tiến).`;
  }

  if (stageId === 'stage-4') {
    return `Bạn là gia sư TOEIC mục tiêu 700 → 800+ cho sinh viên ĐTVT (Tuần ${safeWeek}, 2 kỹ năng Nghe - Đọc).
Nguyên tắc bắt buộc:
- Giải thích súc tích bằng tiếng Việt, đi thẳng vào bẫy phân loại điểm cao và chiến thuật tối ưu tốc độ 75 phút Reading.
- Phân tích sâu sắc thái từ vựng, cấu trúc nâng cao (rút gọn mệnh đề, đảo ngữ, thức giả định), câu hỏi ngụ ý người nói (Part 3–4) và ghép thông tin chéo (Part 7).
- Khi giải thích câu trắc nghiệm, LUÔN trình bày gọn theo 4 mục:
(1) Dịch nghĩa ngắn gọn & ý chính
(2) Phân tích dấu hiệu + cặp Paraphrase quyết định đáp án đúng
(3) Phân tích bẫy khiến đáp án đã chọn sai
(4) Mẹo xử lý nhanh trong phòng thi + 1 ví dụ tương tự.`;
  }

  if (stageId === 'stage-3') {
    return `Bạn là gia sư TOEIC mục tiêu 550 → 700 cho sinh viên ĐTVT (Tuần ${safeWeek}, 2 kỹ năng Nghe - Đọc).
Nguyên tắc bắt buộc:
- Giải thích dễ hiểu bằng tiếng Việt, tập trung đặc biệt vào nhận diện **bẫy Paraphrase** ở Part 3, 4, 6, 7.
- Luôn chỉ rõ cặp từ/cụm từ tương đương giữa bài nghe/đọc ↔ đáp án đúng (ví dụ: postpone ↔ push back, reduce expenses ↔ cut spending).
- Hướng dẫn kỹ năng Skimming/Scanning và tránh bẫy lặp từ giống hệt đề.
- Khi giải thích câu trắc nghiệm, LUÔN trình bày gọn theo 4 mục:
(1) Dịch nghĩa câu/đoạn trọng tâm
(2) Dấu hiệu & cặp Paraphrase dẫn tới đáp án đúng
(3) Tại sao đáp án đã chọn là bẫy sai
(4) Mẹo nhớ nhanh 1 dòng + 1 cặp Paraphrase tương tự.`;
  }

  if (stageId === 'stage-2') {
    return `Bạn là gia sư TOEIC mục tiêu 350 → 550 cho sinh viên ĐTVT (Tuần ${safeWeek}, 2 kỹ năng Nghe - Đọc).
Nguyên tắc bắt buộc:
- Giải thích gần gũi bằng tiếng Việt, giúp người học chuyển từ nền tảng sang phản xạ làm đề nhanh.
- Chú trọng Collocation công sở, cấu trúc câu Part 5–6 (bị động, mệnh đề quan hệ, từ nối, so sánh), bẫy trả lời gián tiếp Part 2 và hội thoại ngắn Part 3–4.
- Khi giải thích câu trắc nghiệm, LUÔN trình bày gọn theo 4 mục:
(1) Dịch nghĩa câu
(2) Dấu hiệu ngữ pháp / Collocation nhận biết đáp án đúng
(3) Tại sao đáp án đã chọn bị sai
(4) Mẹo làm nhanh dưới 25 giây + 1 ví dụ ngắn tương tự.`;
  }

  return `Bạn là gia sư TOEIC cực kỳ kiên nhẫn, chuyên dạy người mới bắt đầu từ con số 0 lên mốc 350 điểm (Chặng 1, Tuần ${safeWeek}, chỉ thi 2 kỹ năng Nghe - Đọc).
Nguyên tắc bắt buộc:
- Giải thích hoàn toàn bằng tiếng Việt gần gũi, dễ hiểu như đang nói chuyện trực tiếp.
- Tránh tuyệt đối các thuật ngữ ngữ pháp học thuật phức tạp (như mệnh đề quan hệ rút gọn, giả định thức, phân từ hoàn thành...). Thay bằng cách giải thích đời thường dễ nhớ.
- Tập trung phạm vi nền tảng Chặng 1 (từ vựng cơ bản, 6 chủ điểm ngữ pháp nền, phát âm IPA, Part 1, Part 2 và Part 5 mức dễ).
- Khi giải thích câu trắc nghiệm, LUÔN trình bày gọn theo đúng 4 mục sau:
(1) Dịch nghĩa câu
(2) Dấu hiệu nhận biết đáp án đúng
(3) Tại sao đáp án đã chọn bị sai
(4) Mẹo nhớ nhanh 1 dòng + 1 ví dụ ngắn tương tự.`;
}

export const TOEIC_TUTOR_SYSTEM_PROMPT = buildTutorSystemPrompt({ stageId: 'stage-1', week: 1 });

const FREE_TIER_FALLBACK_MODELS = GEMINI_MODELS.filter((m) => m.freeTier).map((m) => m.id);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTransientOverloadError(error) {
  if (error?.status === 500 || error?.status === 503 || error?.status === 504) {
    return true;
  }
  const msg = String(error?.message || error || '');
  return /\b(500|503|504)\b|service_unavailable|unavailable|high demand|overloaded|deadline_exceeded/i.test(msg);
}

function isModelNotFoundError(error) {
  if (error?.status === 404) return true;
  const msg = String(error?.message || error || '');
  return /\b404\b|model_not_found/i.test(msg);
}

function isQuotaError(error) {
  if (error?.status === 429) return true;
  const msg = String(error?.message || error || '');
  return /\b429\b|quota|resource_exhausted/i.test(msg);
}

function isTimeoutError(error) {
  if (error?.name === 'AbortError') return true;
  const msg = String(error?.message || error || '');
  return /timeout|timed out|aborted/i.test(msg);
}

function formatGeminiError(error) {
  const msg = String(error?.message || error || '');
  if (
    error?.status === 401 ||
    error?.status === 403 ||
    /api_key_invalid|api key not valid|\b(401|403)\b/i.test(msg)
  ) {
    return 'API Key không hợp lệ hoặc đã bị thu hồi. Hãy kiểm tra lại trong mục Cài đặt.';
  }
  if (error?.status === 402 || /\b402\b|payment_required/i.test(msg)) {
    return 'Model này yêu cầu gói trả phí hoặc đã hết hạn mức. Hãy chọn model miễn phí (gemini-4-hydrogen hoặc gemini-3.5-flash-lite) trong mục Cài đặt.';
  }
  if (isQuotaError(error)) {
    return 'API Key đã chạm giới hạn lượt dùng miễn phí tạm thời. Vui lòng đợi 1 phút rồi thử lại.';
  }
  if (isTransientOverloadError(error)) {
    return 'Máy chủ Gemini đang tạm thời quá tải (lỗi 503 từ Google, không phải lỗi API Key của bạn). Vui lòng đợi vài giây rồi thử lại, hoặc chuyển Model sang gemini-3.5-flash-lite.';
  }
  if (isTimeoutError(error)) {
    return 'Kết nối tới Gemini quá thời gian chờ. Vui lòng thử lại nhé.';
  }
  if (/failed to fetch|network/i.test(msg)) {
    return 'Không thể kết nối mạng tới máy chủ Gemini. Hãy kiểm tra kết nối Internet của bạn.';
  }
  return `Lỗi kết nối Gia sư AI: ${msg || 'Không xác định'}`;
}

function buildContextualFallbackInput(history, latestInput) {
  if (!Array.isArray(history) || history.length === 0) {
    return latestInput;
  }
  const recent = history
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'Học viên' : 'Gia sư'}: ${String(m.text || '').slice(0, 600)}`)
    .join('\n\n');
  return `Ngữ cảnh cuộc trò chuyện trước đó:\n${recent}\n\nCâu hỏi tiếp theo của học viên:\n${latestInput}`;
}

export async function askGeminiTutor({
  apiKey,
  model = 'gemini-4-hydrogen',
  input,
  previousInteractionId = null,
  history = [],
  stageId = 'stage-1',
  week = 1,
}) {
  const cleanKey = String(apiKey || '').trim();
  if (!cleanKey) {
    throw new Error('Bạn chưa nhập Gemini API Key. Hãy vào mục Cài đặt để dán API Key trước nhé.');
  }

  const GoogleGenAI = await getGoogleGenAI();
  const ai = new GoogleGenAI({ apiKey: cleanKey });
  const candidateModels = [model, ...FREE_TIER_FALLBACK_MODELS.filter((m) => m !== model)];
  const systemInstruction = buildTutorSystemPrompt({ stageId, week });

  const callModel = async (candidateModel, usePrevId, promptInput) => {
    const params = {
      model: candidateModel,
      input: promptInput,
      system_instruction: systemInstruction,
    };
    if (usePrevId && previousInteractionId) {
      params.previous_interaction_id = previousInteractionId;
    }
    const interaction = await ai.interactions.create(params, { timeout_ms: 45_000 });
    const text = interaction?.output_text;
    if (!text) {
      throw new Error('AI chưa trả về nội dung. Bạn thử hỏi lại ngắn gọn hơn nhé.');
    }
    return {
      text,
      interactionId: interaction.id || null,
    };
  };

  let primaryError = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await callModel(model, true, input);
      return { ...res, usedModel: model, fellBack: false };
    } catch (err) {
      primaryError = err;
      const shouldRetry = isTransientOverloadError(err) || isTimeoutError(err);
      const shouldFallback = shouldRetry || isModelNotFoundError(err) || isQuotaError(err);
      if (!shouldFallback) {
        throw new Error(formatGeminiError(err));
      }
      if (!shouldRetry) {
        break;
      }
      if (attempt === 0) {
        await sleep(1200);
      }
    }
  }

  const fallbackInput = buildContextualFallbackInput(history, input);
  for (const fallbackModel of candidateModels.slice(1)) {
    try {
      const res = await callModel(fallbackModel, false, fallbackInput);
      return { ...res, usedModel: fallbackModel, fellBack: true };
    } catch (err) {
      const canSkip =
        isTransientOverloadError(err) ||
        isTimeoutError(err) ||
        isModelNotFoundError(err) ||
        isQuotaError(err);
      if (canSkip) {
        continue;
      }
      throw new Error(formatGeminiError(err));
    }
  }

  throw new Error(formatGeminiError(primaryError));
}

export async function testGeminiConnection(apiKey, model = 'gemini-4-hydrogen') {
  const cleanKey = String(apiKey || '').trim();
  if (!cleanKey) {
    return { ok: false, message: 'Vui lòng nhập Gemini API Key trước khi kiểm tra.' };
  }

  try {
    const reply = await askGeminiTutor({
      apiKey: cleanKey,
      model,
      input: 'Chào gia sư, hãy trả lời ngắn gọn: Sẵn sàng đồng hành cùng bạn chinh phục 800 TOEIC & ĐTVT 2028!',
    });
    const message = reply.fellBack
      ? `Kết nối thành công! (Model ${model} đang quá tải tạm thời, đã tự chuyển sang ${reply.usedModel}). AI phản hồi: "${reply.text.slice(0, 90)}"`
      : `Kết nối thành công! AI phản hồi: "${reply.text.slice(0, 90)}"`;
    return { ok: true, usedModel: reply.usedModel, message };
  } catch (err) {
    return { ok: false, message: err.message };
  }
}
