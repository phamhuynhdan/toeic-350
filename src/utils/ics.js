function pad2(n) {
  return String(n).padStart(2, '0');
}

function formatLocalStamp(date) {
  return (
    `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}` +
    `T${pad2(date.getHours())}${pad2(date.getMinutes())}00`
  );
}

function formatUtcStamp(date) {
  return (
    `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}` +
    `T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`
  );
}

export function generateDailyReminderICS(timeStr = '20:00') {
  const [hhRaw, mmRaw] = String(timeStr || '20:00').split(':');
  const parsedHour = Number(hhRaw);
  const parsedMinute = Number(mmRaw);
  const hour = Number.isFinite(parsedHour) ? Math.min(23, Math.max(0, Math.trunc(parsedHour))) : 20;
  const minute = Number.isFinite(parsedMinute) ? Math.min(59, Math.max(0, Math.trunc(parsedMinute))) : 0;

  const start = new Date();
  start.setHours(hour, minute, 0, 0);

  const nowStamp = formatUtcStamp(new Date());
  const startStamp = formatLocalStamp(start);

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TOEIC 350 12 Weeks//Personal Study App//VI',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:toeic-350-daily-${hour}-${minute}@toeic350.local`,
    `DTSTAMP:${nowStamp}`,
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
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
