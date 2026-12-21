---
name: toeic-350-content
description: Dùng khi tạo thêm từ vựng, bài ngữ pháp, câu hỏi Part 1-7, đề thi thử cuối chặng hoặc tài liệu tiếng Anh chuyên ngành ĐTVT cho Web App TOEIC 0→800 & ĐTVT 2028.
---
# Quy tắc tạo nội dung TOEIC 0→800 & ĐTVT 2028 (5 chặng, 72 tuần)
- **Đối tượng:** Sinh viên Cao đẳng ngành Điện tử Viễn thông (tốt nghiệp 2028), bắt đầu từ con số 0, học 2 ca/ngày (30p sáng + 60p tối).
- **Phạm vi theo chặng:**
  - **Chặng 1 (Tuần 1–12, 0→350):** Từ vựng thông dụng/văn phòng cơ bản, 44 âm IPA, 6 chủ điểm ngữ pháp nền, Part 1, Part 2 và Part 5 mức dễ.
  - **Chặng 2 (Tuần 13–24, 350→550):** Collocation công sở, bị động, mệnh đề quan hệ, so sánh, bẫy trả lời gián tiếp Part 2, khởi động Part 3–4 và Part 6.
  - **Chặng 3 (Tuần 25–36, 550→700):** Cặp từ **Paraphrase** trong Part 3, 4, 6, 7; đọc lướt/đọc quét đoạn đơn - đoạn kép và câu hỏi suy luận.
  - **Chặng 4 (Tuần 37–48, 700→800+):** Rút gọn mệnh đề, đảo ngữ, thức giả định, câu hỏi ngụ ý người nói Part 3–4, đoạn ba Part 7 và luyện tốc độ.
  - **Chặng 5 (Tuần 49–72, ĐTVT đi làm 2028):** Datasheet linh kiện/MCU (Absolute Maximum Ratings, Pinout, UART/I2C/SPI), PCB & Oscilloscope, RF/Ăng-ten/Quang/5G/IoT, Email kỹ thuật, Bug Report, CV và phỏng vấn đồ án.
- **Giải thích:** Luôn dùng tiếng Việt rõ ràng, gần gũi. Mỗi câu trắc nghiệm TOEIC có đủ 4 phần: Dịch nghĩa, Dấu hiệu nhận biết / cặp Paraphrase, Lý do bẫy sai, Mẹo nhớ 1 dòng.
- **Định dạng:** Xuất đúng schema JSON trong `src/data/` (`vocab.json`, `grammar.json`, `listening.json`, `reading.json`, `stageExams.json`, `ipa.json`, `dtvtBites.json`). Hỗ trợ `week` từ `1` đến `72`. Kiểm tra không trùng lặp từ/câu cũ trước khi xuất.
- **Schema `vocab.json` mở rộng (tùy chọn):** `collocation` (cụm từ đi kèm), `paraphrase` (từ/cụm đồng nghĩa), `stage` (`stage-1`..`stage-5`), `tag` (`"toeic"` hoặc `"et-telecom"` cho từ chuyên ngành ĐTVT).
- **Schema `listening.json` mở rộng:** Hỗ trợ `part: 1 | 2 | 3 | 4`. Với Part 3/4 có thể thêm mảng `questions`: `{ id, question, options, correctIndex, explanation, paraphrase }`; lời thoại Part 3 dùng nhãn `Woman:` / `Man:` để giao diện Shadowing tự tách từng câu & hiển thị người nói.
- **Schema `reading.json`:** Gồm `id`, `week`, `stage`, `category` (`"part6" | "part7" | "datasheet"`), `tag` (`"toeic" | "et-telecom"`), `docType`, `title`, `passage`, `translation`, `paraphrases` (`{ inText, inQuestion, meaningVi }[]`), và `questions` (`{ id, question, options, correctIndex, explanation }[]`).
- **Schema `dtvtBites.json`:** Mỗi tuần xoay vòng 1 thẻ nhỏ gồm `id`, `topic`, `terms` (`{ word, ipa, pos, meaning }[]`), `sampleEn`, `sampleVi`.
- **Schema `stageExams.json`:** Mỗi bài thi thử có `stageId`, `title`, `subtitle`, `durationMinutes`, `scoring` (`type: "toeic"` kèm `floorScore`, `ceilScore`, `passScore`, `targetScore` hoặc `type: "career"` thang 100) và mảng `questions` (`id`, `section: "listening" | "reading"`, `partLabel`, tùy chọn `audioScript`/`speechRate` hoặc `passage`, `question`, `options`, `correctIndex`, `explanation`).
