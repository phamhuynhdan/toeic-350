import React, { useState } from 'react';
import {
  Flame,
  Target,
  Clock,
  Calendar,
  Bell,
  Download,
  CheckCircle2,
  ArrowRight,
  Plus,
  BookOpen,
  FileText,
  Headphones,
} from 'lucide-react';
import roadmapData from '../data/roadmap.json';
import { downloadICS } from '../utils/ics';
import { calculateEstimatedScore, getActiveStreakCount, getTodayKey } from '../utils/storage';

const AREA_ICONS = {
  vocab: BookOpen,
  grammar: FileText,
  listening: Headphones,
};

const STAGE_STYLES = {
  blue: {
    badge: 'bg-blue-100 text-blue-700',
    border: 'border-blue-200 bg-blue-50/50',
    activeRing: 'ring-2 ring-blue-500 border-blue-400',
  },
  indigo: {
    badge: 'bg-indigo-100 text-indigo-700',
    border: 'border-indigo-200 bg-indigo-50/50',
    activeRing: 'ring-2 ring-indigo-500 border-indigo-400',
  },
  emerald: {
    badge: 'bg-emerald-100 text-emerald-700',
    border: 'border-emerald-200 bg-emerald-50/50',
    activeRing: 'ring-2 ring-emerald-500 border-emerald-400',
  },
};

export default function Dashboard({
  appState,
  onNavigate,
  onSelectWeek,
  onLogMinutes,
  onUpdateReminder,
  onSendNotification,
  totalVocabCount,
  totalGrammarCount,
  totalListeningCount,
}) {
  const [notifMsg, setNotifMsg] = useState('');
  const todayKey = getTodayKey();
  const displayStreak = getActiveStreakCount(appState.streak, todayKey);
  const todayLog = appState.dailyLog[todayKey] || {
    vocabMinutes: 0,
    grammarMinutes: 0,
    listeningMinutes: 0,
  };

  const areaMinutes = {
    vocab: todayLog.vocabMinutes || 0,
    grammar: todayLog.grammarMinutes || 0,
    listening: todayLog.listeningMinutes || 0,
  };

  const rawTotalMinutes = areaMinutes.vocab + areaMinutes.grammar + areaMinutes.listening;
  const cappedGoalMinutes =
    Math.min(15, areaMinutes.vocab) +
    Math.min(15, areaMinutes.grammar) +
    Math.min(15, areaMinutes.listening);

  const estimatedScore = calculateEstimatedScore(
    appState,
    totalVocabCount,
    totalGrammarCount,
    totalListeningCount
  );
  const scorePercent = Math.round((estimatedScore / 350) * 100);

  const activeWeekInfo =
    roadmapData.weeks.find((w) => w.week === appState.currentWeek) || roadmapData.weeks[0];

  const handleToggleNotification = async () => {
    setNotifMsg('');
    if (appState.reminder.enabled) {
      onUpdateReminder({ enabled: false });
      return;
    }

    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifMsg('Trình duyệt này không hỗ trợ Web Notification. Hãy dùng nút Xuất lịch .ics bên dưới nhé.');
      return;
    }

    let perm = Notification.permission;
    if (perm === 'default') {
      perm = await Notification.requestPermission();
    }
    if (perm !== 'granted') {
      setNotifMsg('Bạn đã chặn thông báo trình duyệt. Hãy bật lại quyền thông báo hoặc xuất lịch .ics.');
      return;
    }

    onUpdateReminder({ enabled: true });
    setNotifMsg(`Đã bật nhắc học hằng ngày lúc ${appState.reminder.time}.`);
  };

  const handleTestNotification = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifMsg('Trình duyệt không hỗ trợ Notification.');
      return;
    }
    if (Notification.permission === 'granted') {
      const ok = await onSendNotification?.(
        'Nhắc học TOEIC 350',
        'Đến giờ hoàn thành mục tiêu 45 phút hôm nay rồi (15p Từ vựng + 15p Ngữ pháp + 15p Nghe)!'
      );
      setNotifMsg(
        ok
          ? 'Đã gửi thông báo thử nghiệm!'
          : 'Trình duyệt di động không hỗ trợ bắn thông báo trực tiếp. Hãy dùng nút Xuất lịch .ics bên cạnh nhé.'
      );
    } else {
      setNotifMsg('Hãy bật "Thông báo trên trình duyệt" trước khi thử.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Hero: Score 350 & Streak */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                <Target className="h-3.5 w-3.5" />
                Mục tiêu 12 tuần: 0 → 350 TOEIC (Nghe - Đọc)
              </span>
              <h2 className="mt-2.5 text-xl font-bold text-slate-900 sm:text-2xl">
                Ước tính hiện tại: {estimatedScore} / 350 điểm
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Đang ở <strong className="text-slate-700">Tuần {activeWeekInfo.week}</strong>: {activeWeekInfo.title}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 px-3.5 py-2 text-right">
              <div className="text-xs text-slate-500">Tiến độ chạm mốc</div>
              <div className="text-xl font-bold text-blue-600">{scorePercent}%</div>
            </div>
          </div>

          <div className="mt-4">
            <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-blue-500 to-emerald-500 transition-all duration-500"
                style={{ width: `${Math.max(4, scorePercent)}%` }}
              />
            </div>
            <div className="mt-1.5 flex justify-between text-xs font-medium text-slate-400">
              <span>0 điểm</span>
              <span>150 (Hết chặng 1)</span>
              <span>260 (Hết chặng 2)</span>
              <span className="text-emerald-600">350 TOEIC</span>
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-amber-900">Chuỗi ngày học liên tiếp</span>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
              <Flame className="h-5 w-5" />
            </span>
          </div>
          <div className="my-3">
            <span className="text-4xl font-bold text-amber-600">{displayStreak}</span>
            <span className="ml-2 text-sm font-medium text-amber-800">ngày</span>
          </div>
          <p className="text-xs text-amber-800/80">
            {appState.streak.lastStudyDate === todayKey
              ? 'Tuyệt vời! Hôm nay bạn đã duy trì chuỗi học.'
              : displayStreak > 0
                ? 'Học ít nhất 1 thẻ từ, 1 câu ngữ pháp hoặc 1 câu nghe để giữ chuỗi hôm nay.'
                : 'Bắt đầu học 1 thẻ từ, 1 câu ngữ pháp hoặc 1 câu nghe để mở chuỗi ngày mới!'}
          </p>
        </div>
      </div>

      {/* Daily 45-Minute Goal */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-blue-600" />
            <h3 className="text-base font-bold text-slate-900 sm:text-lg">
              Mục tiêu 45 phút hôm nay
            </h3>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
            {cappedGoalMinutes}/45 phút mục tiêu ({rawTotalMinutes}p tổng)
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          {roadmapData.dailyPlan.map((item) => {
            const Icon = AREA_ICONS[item.id] || BookOpen;
            const mins = areaMinutes[item.id] || 0;
            const pct = Math.min(100, Math.round((mins / item.targetMinutes) * 100));
            const done = mins >= item.targetMinutes;

            return (
              <div
                key={item.id}
                className={`rounded-xl border p-4 transition ${
                  done ? 'border-emerald-200 bg-emerald-50/40' : 'border-slate-200 bg-slate-50/60'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Icon className={`h-4 w-4 ${done ? 'text-emerald-600' : 'text-blue-600'}`} />
                    <span className="text-sm font-semibold text-slate-800">{item.label}</span>
                  </div>
                  {done && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
                </div>
                <div className="mt-2 flex items-baseline justify-between text-xs text-slate-600">
                  <span>
                    <strong className="text-sm text-slate-900">{mins}</strong> / {item.targetMinutes} phút
                  </span>
                  <span>{pct}%</span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={`h-full rounded-full transition-all ${
                      done ? 'bg-emerald-500' : 'bg-blue-600'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate(item.id)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
                  >
                    Học ngay <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onLogMinutes(item.id, 5)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
                    title="Ghi nhận thêm 5 phút tự học"
                  >
                    <Plus className="h-3 w-3" /> 5p
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3-Stage 12-Week Roadmap */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900 sm:text-lg">
              Lộ trình 3 chặng trong 12 tuần
            </h3>
            <p className="text-xs text-slate-500 sm:text-sm">
              Bấm chọn tuần đang học để theo dõi trọng tâm từng giai đoạn.
            </p>
          </div>
          <span className="rounded-lg bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
            Đang chọn: Tuần {appState.currentWeek}/12
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
          {roadmapData.stages.map((stage) => {
            const st = STAGE_STYLES[stage.color] || STAGE_STYLES.blue;
            const stageWeeks = roadmapData.weeks.filter((w) => w.stageId === stage.id);
            const hasActiveWeek = stageWeeks.some((w) => w.week === appState.currentWeek);

            return (
              <div
                key={stage.id}
                className={`rounded-xl border p-4 transition ${st.border} ${
                  hasActiveWeek ? st.activeRing : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${st.badge}`}>
                    {stage.weekRange}
                  </span>
                  <span className="text-xs font-bold text-slate-700">{stage.scoreGoal}</span>
                </div>
                <h4 className="mt-2.5 text-base font-bold text-slate-900">{stage.title}</h4>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{stage.description}</p>

                <div className="mt-3 grid grid-cols-4 gap-1.5">
                  {stageWeeks.map((w) => {
                    const isCurrent = w.week === appState.currentWeek;
                    return (
                      <button
                        key={w.week}
                        type="button"
                        onClick={() => onSelectWeek(w.week)}
                        className={`rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
                          isCurrent
                            ? 'bg-slate-900 text-white shadow-sm'
                            : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
                        }`}
                        title={`${w.title}: ${w.focus}`}
                      >
                        T{w.week}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
          <span className="font-semibold text-slate-800">
            Trọng tâm Tuần {activeWeekInfo.week} ({activeWeekInfo.title}):
          </span>{' '}
          <span className="text-slate-600">{activeWeekInfo.focus}</span>
        </div>
      </div>

      {/* Daily Reminder & .ics Export */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <Calendar className="h-5 w-5 text-blue-600" />
          <h3 className="text-base font-bold text-slate-900 sm:text-lg">
            Nhắc học hằng ngày
          </h3>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          Chọn khung giờ cố định để trình duyệt báo nhắc, hoặc tải file <code>.ics</code> thêm vào Google Calendar / Lịch điện thoại để luôn báo chuông kể cả khi tắt web.
        </p>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
            <span className="font-medium text-slate-700">Giờ học cố định:</span>
            <input
              type="time"
              value={appState.reminder.time}
              onChange={(e) => onUpdateReminder({ time: e.target.value })}
              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm font-semibold text-slate-800 focus:border-blue-500 focus:outline-none"
            />
          </label>

          <button
            type="button"
            onClick={handleToggleNotification}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              appState.reminder.enabled
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Bell className="h-4 w-4" />
            {appState.reminder.enabled ? 'Đang bật Web Notification' : 'Bật Web Notification'}
          </button>

          {appState.reminder.enabled && (
            <button
              type="button"
              onClick={handleTestNotification}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Thử thông báo
            </button>
          )}

          <button
            type="button"
            onClick={() => downloadICS(appState.reminder.time)}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
          >
            <Download className="h-4 w-4" />
            Xuất lịch nhắc hằng ngày (.ics)
          </button>
        </div>

        {notifMsg && (
          <p className="mt-3 rounded-lg bg-blue-50 px-3 py-2 text-xs font-medium text-blue-800">
            {notifMsg}
          </p>
        )}
      </div>
    </div>
  );
}
