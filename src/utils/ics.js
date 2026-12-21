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

function parseTime(timeStr, fallbackHour, fallbackMinute) {
  const [hhRaw, mmRaw] = String(timeStr || '').split(':');
  const parsedHour = Number(hhRaw);
  const parsedMinute = Number(mmRaw);
  const hour = Number.isFinite(parsedHour) ? Math.min(23, Math.max(0, Math.trunc(parsedHour))) : fallbackHour;
  const minute = Number.isFinite(parsedMinute) ? Math.min(59, Math.max(0, Math.trunc(parsedMinute))) : fallbackMinute;
  return { hour, minute };
}

function buildDailyEvent({ uid, nowStamp, hour, minute, durationMinutes, summary, description, alarmMinutes, alarmDesc }) {
  const start = new Date();
  start.setHours(hour, minute, 0, 0);
  const startStamp = formatLocalStamp(start);

  return [
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART:${startStamp}`,
    `DURATION:PT${durationMinutes}M`,
    'RRULE:FREQ=DAILY',
    `SUMMARY:${summary}`,
    `DESCRIPTION:${description}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${alarmDesc}`,
    `TRIGGER:-PT${alarmMinutes}M`,
    'END:VALARM',
    'END:VEVENT',
  ];
}

export function generateDailyReminderICS(config = '20:00') {
  const opts =
    typeof config === 'string'
      ? { morningTime: '05:30', eveningTime: config, morningEnabled: true, eveningEnabled: true }
      : {
          morningTime: config?.morningTime || '05:30',
          eveningTime: config?.eveningTime || config?.time || '20:00',
          morningEnabled: config?.morningEnabled !== false,
          eveningEnabled: config?.eveningEnabled !== false,
        };

  const includeBothFallback = !opts.morningEnabled && !opts.eveningEnabled;
  const includeMorning = includeBothFallback || opts.morningEnabled;
  const includeEvening = includeBothFallback || opts.eveningEnabled;
  const nowStamp = formatUtcStamp(new Date());

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TOEIC 800 DTVT 2028//Personal Study App//VI',
    'CALSCALE:GREGORIAN',
  ];

  if (includeMorning) {
    const m = parseTime(opts.morningTime, 5, 30);
    lines.push(
      ...buildDailyEvent({
        uid: `toeic-morning-${m.hour}-${m.minute}@toeic800.local`,
        nowStamp,
        hour: m.hour,
        minute: m.minute,
        durationMinutes: 30,
        summary: 'Ca sáng TOEIC (30p: 15p SRS + 15p Nghe)',
        description: 'Ca sáng 30 phút: 15 phút ôn Từ vựng SRS + 15 phút Nghe lại/Shadowing. Ngày bận thi chỉ cần 15p SRS để giữ chuỗi.',
        alarmMinutes: 5,
        alarmDesc: 'Đến giờ Ca sáng TOEIC (30 phút) rồi!',
      })
    );
  }

  if (includeEvening) {
    const e = parseTime(opts.eveningTime, 20, 0);
    lines.push(
      ...buildDailyEvent({
        uid: `toeic-evening-${e.hour}-${e.minute}@toeic800.local`,
        nowStamp,
        hour: e.hour,
        minute: e.minute,
        durationMinutes: 60,
        summary: 'Ca tối TOEIC (60p: Luyện sâu theo thứ)',
        description: 'T2-T4-T6: Ngữ pháp / Reading + Sổ lỗi sai. T3-T5-T7: Luyện nghe chuyên sâu (Dictation + Shadowing). CN: Tổng ôn tuần hoặc Full Test.',
        alarmMinutes: 10,
        alarmDesc: 'Chuẩn bị vào Ca tối TOEIC (60 phút) nhé!',
      })
    );
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function downloadICS(config = '20:00') {
  const icsContent = generateDailyReminderICS(config);
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'lich-hoc-toeic-2-ca.ics';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
