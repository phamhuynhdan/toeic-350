function pad2(n) {
  return String(n).padStart(2, '0');
}

function formatLocalStamp(date) {
  return (
    `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}` +
    `T${pad2(date.getHours())}${pad2(date.getMinutes())}00`
  );
}

export function generateDailyReminderICS(timeStr = '20:00') {
  const [hhRaw, mmRaw] = String(timeStr || '20:00').split(':');
  const hour = Math.min(23, Math.max(0, Number(hhRaw) || 20));
  const minute = Math.min(59, Math.max(0, Number(mmRaw) || 0));

  const start = new Date();
  start.setHours(hour, minute, 0, 0);

  const nowStamp = formatLocalStamp(new Date());
  const startStamp = formatLocalStamp(start);

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TOEIC 350 12 Weeks//Personal Study App//VI',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:toeic-350-daily-${hour}-${minute}@toeic350.local`,
    `DTSTAMP:${nowStamp}Z`,
    `DTSTART:${startStamp}`,
    'DURATION:PT45M',
    'RRULE:FREQ=DAILY',
    'SUMMARY:Học TOEIC 350 (45 phút mỗi ngày)',
    'DESCRIPTION:Mục tiêu hôm nay: 15 phút Từ vựng SRS + 15 phút Ngữ pháp Part 5 + 15 phút Nghe Part 1-2.',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:Đến giờ học TOEIC 350 rồi!',
    'TRIGGER:-PT5M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return lines.join('\r\n');
}

export function downloadICS(timeStr = '20:00') {
  const icsContent = generateDailyReminderICS(timeStr);
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'lich-hoc-toeic-350.ics';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
