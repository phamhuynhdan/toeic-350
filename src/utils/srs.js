const DAY_MS = 24 * 60 * 60 * 1000;

function startOfLocalDay(ts, addDays = 0) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + addDays);
  return d.getTime();
}

export function rateCard(prevRecord, rating, now = Date.now()) {
  const prevReps = prevRecord?.reps || 0;
  const prevInterval = prevRecord?.intervalDays || 0;
  const prevEase = prevRecord?.ease || 2.3;

  if (rating === 'forgot') {
    return {
      reps: 0,
      intervalDays: 0,
      ease: Math.max(1.3, Number((prevEase - 0.2).toFixed(2))),
      status: 'learning',
      lastReviewedAt: now,
      nextReviewAt: now,
    };
  }

  if (rating === 'hard') {
    const intervalDays = prevInterval > 0 ? Math.max(1, Math.round(prevInterval * 1.2)) : 1;
    return {
      reps: Math.max(1, prevReps),
      intervalDays,
      ease: Math.max(1.3, Number((prevEase - 0.1).toFixed(2))),
      status: 'learning',
      lastReviewedAt: now,
      nextReviewAt: startOfLocalDay(now, intervalDays),
    };
  }

  // 'good' (Nhớ)
  const reps = prevReps + 1;
  let intervalDays = 1;
  if (reps === 1) intervalDays = 1;
  else if (reps === 2) intervalDays = 3;
  else intervalDays = Math.max(4, Math.round(prevInterval * prevEase));

  return {
    reps,
    intervalDays,
    ease: Math.min(2.8, Number((prevEase + 0.1).toFixed(2))),
    status: reps >= 2 ? 'mastered' : 'learning',
    lastReviewedAt: now,
    nextReviewAt: startOfLocalDay(now, intervalDays),
  };
}

export function isCardDue(record, now = Date.now()) {
  if (!record) return true;
  return (record.nextReviewAt || 0) <= now;
}

export function getNextLabel(prevRecord, rating) {
  const preview = rateCard(prevRecord, rating, 0);
  if (preview.intervalDays === 0) return 'Ôn lại ngay';
  if (preview.intervalDays === 1) return '1 ngày';
  return `${preview.intervalDays} ngày`;
}
