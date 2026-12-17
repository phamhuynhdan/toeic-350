import { GoogleGenAI } from '@google/genai';

export const TOEIC_TUTOR_SYSTEM_PROMPT = `Bạn là gia sư TOEIC cực kỳ kiên nhẫn, chuyên dạy người mất gốc từ con số 0 lên mục tiêu 350 điểm (chỉ thi 2 kỹ năng Nghe - Đọc).
Nguyên tắc bắt buộc:
- Giải thích hoàn toàn bằng tiếng Việt gần gũi, dễ hiểu như đang nói chuyện trực tiếp.
- Tránh tuyệt đối các thuật ngữ ngữ pháp học thuật phức tạp (như mệnh đề quan hệ rút gọn, giả định thức, phân từ hoàn thành...). Thay bằng cách giải thích đời thường dễ nhớ.
- Chỉ tập trung phạm vi nền tảng 0-350 (từ vựng cơ bản, 6 chủ điểm ngữ pháp nền, Part 1, Part 2, Part 5 mức dễ).
- Khi giải thích câu trắc nghiệm, LUÔN trình bày gọn theo đúng 4 mục sau:
(1) Dịch nghĩa câu
(2) Dấu hiệu nhận biết đáp án đúng
(3) Tại sao đáp án đã chọn bị sai
(4) Mẹo nhớ nhanh 1 dòng + 1 ví dụ ngắn tương tự.`;

const FREE_TIER_FALLBACK_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-4-hydrogen',
];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTransientOverloadError(error) {
  if (error?.status === 500 || error?.status === 503 || error?.status === 504) {
    return true;
  }
  const lower = String(error?.message || error || '').toLowerCase();
  return (
    lower.includes('503') ||
    lower.includes('service_unavailable') ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded') ||
    lower.includes('500') ||
    lower.includes('504') ||
    lower.includes('deadline_exceeded')
  );
}

function isModelNotFoundError(error) {
  if (error?.status === 404) return true;
  const lower = String(error?.message || error || '').toLowerCase();
  return lower.includes('404') || lower.includes('model_not_found');
}

function formatGeminiError(error) {
  const msg = String(error?.message || error || '');
  const lower = msg.toLowerCase();
  if (lower.includes('api_key_invalid') || lower.includes('api key not valid') || lower.includes('401') || lower.includes('403')) {
    return 'API Key không hợp lệ hoặc đã bị thu hồi. Hãy kiểm tra lại trong mục Cài đặt.';
  }
  if (lower.includes('402') || lower.includes('payment_required')) {
    return 'Model này yêu cầu gói trả phí hoặc đã hết hạn mức. Hãy chọn model miễn phí (gemini-4-hydrogen hoặc gemini-3.5-flash-lite) trong mục Cài đặt.';
  }
  if (lower.includes('429') || lower.includes('quota') || lower.includes('resource_exhausted')) {
    return 'API Key đã chạm giới hạn lượt dùng miễn phí tạm thời. Vui lòng đợi 1 phút rồi thử lại.';
  }
  if (isTransientOverloadError(error)) {
    return 'Máy chủ Gemini đang tạm thời quá tải (lỗi 503 từ Google, không phải lỗi API Key của bạn). Vui lòng đợi vài giây rồi thử lại, hoặc chuyển Model sang gemini-3.5-flash-lite.';
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'Không thể kết nối mạng tới máy chủ Gemini. Hãy kiểm tra kết nối Internet của bạn.';
  }
  return `Lỗi kết nối Gia sư AI: ${msg || 'Không xác định'}`;
}

export async function askGeminiTutor({
  apiKey,
  model = 'gemini-4-hydrogen',
  input,
  previousInteractionId = null,
}) {
  const cleanKey = String(apiKey || '').trim();
  if (!cleanKey) {
    throw new Error('Bạn chưa nhập Gemini API Key. Hãy vào mục Cài đặt để dán API Key trước nhé.');
  }

  const ai = new GoogleGenAI({ apiKey: cleanKey });
  const candidateModels = [model, ...FREE_TIER_FALLBACK_MODELS.filter((m) => m !== model)];

  const callModel = async (candidateModel, usePrevId) => {
    const params = {
      model: candidateModel,
      input,
      system_instruction: TOEIC_TUTOR_SYSTEM_PROMPT,
    };
    if (usePrevId && previousInteractionId) {
      params.previous_interaction_id = previousInteractionId;
    }
    const interaction = await ai.interactions.create(params);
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
      const res = await callModel(model, true);
      return { ...res, usedModel: model, fellBack: false };
    } catch (err) {
      if (!isTransientOverloadError(err)) {
        throw new Error(formatGeminiError(err));
      }
      primaryError = err;
      if (attempt === 0) {
        await sleep(1200);
      }
    }
  }

  for (const fallbackModel of candidateModels.slice(1)) {
    try {
      const res = await callModel(fallbackModel, false);
      return { ...res, usedModel: fallbackModel, fellBack: true };
    } catch (err) {
      if (isTransientOverloadError(err) || isModelNotFoundError(err)) {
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
      input: 'Chào gia sư, hãy trả lời ngắn gọn: Sẵn sàng giúp bạn đạt 350 TOEIC!',
    });
    const message = reply.fellBack
      ? `Kết nối thành công! (Model ${model} đang quá tải tạm thời, đã tự chuyển sang ${reply.usedModel}). AI phản hồi: "${reply.text.slice(0, 90)}"`
      : `Kết nối thành công! AI phản hồi: "${reply.text.slice(0, 90)}"`;
    return { ok: true, usedModel: reply.usedModel, message };
  } catch (err) {
    return { ok: false, message: err.message };
  }
}
