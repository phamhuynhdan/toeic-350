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

function formatGeminiError(error) {
  const msg = String(error?.message || error || '');
  const lower = msg.toLowerCase();
  if (lower.includes('api_key_invalid') || lower.includes('api key not valid') || lower.includes('401') || lower.includes('403')) {
    return 'API Key không hợp lệ hoặc đã bị thu hồi. Hãy kiểm tra lại trong mục Cài đặt.';
  }
  if (lower.includes('429') || lower.includes('quota') || lower.includes('resource_exhausted')) {
    return 'API Key đã chạm giới hạn lượt dùng miễn phí tạm thời. Vui lòng đợi 1 phút rồi thử lại.';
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
  const params = {
    model,
    input,
    system_instruction: TOEIC_TUTOR_SYSTEM_PROMPT,
  };
  if (previousInteractionId) {
    params.previous_interaction_id = previousInteractionId;
  }

  try {
    const interaction = await ai.interactions.create(params);
    const text = interaction?.output_text;
    if (!text) {
      throw new Error('AI chưa trả về nội dung. Bạn thử hỏi lại ngắn gọn hơn nhé.');
    }
    return {
      text,
      interactionId: interaction.id || null,
    };
  } catch (err) {
    throw new Error(formatGeminiError(err));
  }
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
    return { ok: true, message: `Kết nối thành công! AI phản hồi: "${reply.text.slice(0, 90)}"` };
  } catch (err) {
    return { ok: false, message: err.message };
  }
}
