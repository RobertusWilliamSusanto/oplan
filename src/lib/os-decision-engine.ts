import type { LocalTask, OPlanDatabase } from './db';

export interface TodayBriefData {
  topPriorities: LocalTask[];
  urgentDeadlines: LocalTask[];
  atRiskTasks: LocalTask[];
  suggestedNextAction: string;
  totalFocusMins: number;
}

export async function generateTodayBrief(database: OPlanDatabase): Promise<TodayBriefData> {
  const allTasks = await database.tasks.toArray();
  const activeTasks = allTasks.filter((t) => !t.isCompleted);

  const now = new Date();
  const todayISO = now.toISOString().split('T')[0];
  const endOfToday = new Date(`${todayISO}T23:59:59`).getTime();
  const next24Hours = now.getTime() + 24 * 60 * 60 * 1000;

  // Algoritma Scoring Deterministik
  const scoredTasks = activeTasks.map((task) => {
    let score = 0;

    // Priority Score
    if (task.priority === 'HIGH') score += 50;
    if (task.priority === 'MED') score += 20;

    // Deadline Score
    if (task.dueDate) {
      const dueTime = new Date(task.dueDate).getTime();
      if (dueTime < now.getTime()) score += 150; // Overdue (At-Risk)
      else if (dueTime <= endOfToday) score += 100; // Today
      else if (dueTime <= next24Hours) score += 60; // Next 24 Hours
    }

    return { task, score };
  });

  // Urutkan berdasarkan skor tertinggi
  scoredTasks.sort((a, b) => b.score - a.score);

  const sortedActive = scoredTasks.map((s) => s.task);

  // Filter Kategori
  const topPriorities = sortedActive.slice(0, 3);
  
  const urgentDeadlines = activeTasks.filter(
    (t) => t.dueDate && new Date(t.dueDate).getTime() <= next24Hours
  );

  const atRiskTasks = activeTasks.filter(
    (t) => t.dueDate && new Date(t.dueDate).getTime() < now.getTime()
  );

  // Estimasi Focus Mins
  const totalFocusMins = activeTasks
    .filter((t) => t.dueDate && t.dueDate.startsWith(todayISO))
    .reduce((acc, curr) => acc + (curr.durationMins || 45), 0);

  // Suggested Next Action Rule
  let suggestedNextAction = 'Tidak ada tugas aktif. Istirahat atau rencanakan target esok.';
  if (topPriorities.length > 0) {
    const top = topPriorities[0];
    if (top.dueDate && new Date(top.dueDate).getTime() < now.getTime()) {
      suggestedNextAction = `🚨 SEGERA: Selesaikan '${top.title}' yang sudah melewati deadline!`;
    } else {
      suggestedNextAction = `🎯 FOKUS UTAMA: Kerjakan '${top.title}' terlebih dahulu hari ini.`;
    }
  }

  return {
    topPriorities,
    urgentDeadlines,
    atRiskTasks,
    suggestedNextAction,
    totalFocusMins: totalFocusMins || (topPriorities.length * 45),
  };
}
