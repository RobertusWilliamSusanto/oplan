"use client";

import React, { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type LocalTask } from '@/lib/db';
import { addLocalTask, toggleLocalTaskCompletion, deleteLocalTask } from '@/lib/task-repository';
import { exportLocalData, importLocalData } from '@/lib/data-migration';

interface TodayBriefData {
  topPriorities: LocalTask[];
  urgentDeadlines: LocalTask[];
  atRiskTasks: LocalTask[];
  suggestedNextAction: string;
  totalFocusMins: number;
}

export default function OPlanApp() {
  const [timeStr, setTimeStr] = useState('');
  const [dateStr, setDateStr] = useState('');
  const [greeting, setGreeting] = useState('Good evening, friend.');
  
  // Modals State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<LocalTask | null>(null);
  
  // Filter Mode: ALL | TODAY | WEEK | MONTH
  const [filterMode, setFilterMode] = useState<'ALL' | 'TODAY' | 'WEEK' | 'MONTH'>('ALL');
  const [quickInputTitle, setQuickInputTitle] = useState('');
  const [showCompleted, setShowCompleted] = useState(false);

  // Form Task State
  const [title, setTitle] = useState('');
  const [deadlineDate, setDeadlineDate] = useState('');
  const [deadlineTime, setDeadlineTime] = useState('09:00');

  // Today Brief Engine State
  const [briefData, setBriefData] = useState<TodayBriefData | null>(null);

  // Dynamic Time & Greeting Engine (Asia/Jakarta)
  useEffect(() => {
    const updateClockAndGreeting = () => {
      const now = new Date();
      
      setTimeStr(
        now.toLocaleTimeString('en-US', {
          timeZone: 'Asia/Jakarta',
          hour12: false,
          hour: '2-digit',
          minute: '2-digit',
        }) + ' WIB'
      );
      
      setDateStr(
        now.toLocaleDateString('en-US', {
          timeZone: 'Asia/Jakarta',
          weekday: 'short',
          day: '2-digit',
          month: 'short',
        })
      );

      const jakartaHour = parseInt(
        now.toLocaleTimeString('en-US', {
          timeZone: 'Asia/Jakarta',
          hour12: false,
          hour: '2-digit',
        }),
        10
      );

      if (jakartaHour >= 5 && jakartaHour < 12) {
        setGreeting('Good morning, friend.');
      } else if (jakartaHour >= 12 && jakartaHour < 15) {
        setGreeting('Good afternoon, friend.');
      } else if (jakartaHour >= 15 && jakartaHour < 18) {
        setGreeting('Good evening, friend.');
      } else {
        setGreeting('Good night, friend.');
      }
    };

    updateClockAndGreeting();
    const interval = setInterval(updateClockAndGreeting, 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const today = new Date().toISOString().split('T')[0];
    if (!editingTask) {
      setDeadlineDate(today);
    }
  }, [isModalOpen, editingTask]);

  // Dexie IndexedDB Live Query
  const tasks = useLiveQuery(() => db.tasks.toArray()) || [];
  
  const sortByDeadlineAsc = (list: LocalTask[]) => {
    return [...list].sort((a, b) => {
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
    });
  };

  const activeTasks = tasks.filter((t) => !t.isCompleted);
  const completedTasks = sortByDeadlineAsc(tasks.filter((t) => t.isCompleted));

  const now = new Date();
  const todayISO = now.toISOString().split('T')[0];

  const tomorrowObj = new Date();
  tomorrowObj.setDate(tomorrowObj.getDate() + 1);
  const tomorrowISO = tomorrowObj.toISOString().split('T')[0];

  const nextWeekObj = new Date();
  nextWeekObj.setDate(nextWeekObj.getDate() + 7);

  const nextMonthObj = new Date();
  nextMonthObj.setDate(nextMonthObj.getDate() + 30);

  // Decision Engine
  useEffect(() => {
    if (activeTasks.length === 0) {
      setBriefData(null);
      return;
    }

    const currentTime = now.getTime();
    const endOfToday = new Date(`${todayISO}T23:59:59`).getTime();
    const next24Hours = currentTime + 24 * 60 * 60 * 1000;

    const scored = activeTasks.map((task) => {
      let score = 0;
      if (task.priority === 'HIGH') score += 50;
      if (task.priority === 'MED') score += 20;

      if (task.dueDate) {
        const dueTime = new Date(task.dueDate).getTime();
        if (dueTime < currentTime) score += 150;
        else if (dueTime <= endOfToday) score += 100;
        else if (dueTime <= next24Hours) score += 60;
      }
      return { task, score };
    });

    scored.sort((a, b) => b.score - a.score);
    const sortedTasks = scored.map((s) => s.task);

    const topPriorities = sortedTasks.slice(0, 3);
    const urgentDeadlines = activeTasks.filter(
      (t) => t.dueDate && new Date(t.dueDate).getTime() <= next24Hours
    );
    const atRiskTasks = activeTasks.filter(
      (t) => t.dueDate && new Date(t.dueDate).getTime() < currentTime
    );

    const totalFocusMins = activeTasks
      .filter((t) => t.dueDate && t.dueDate.startsWith(todayISO))
      .reduce((acc, curr) => acc + (curr.durationMins || 45), 0);

    let suggestedNextAction = 'Semua tugas terorganisir dengan baik.';
    if (topPriorities.length > 0) {
      const top = topPriorities[0];
      if (top.dueDate && new Date(top.dueDate).getTime() < currentTime) {
        suggestedNextAction = `'${top.title}' melewati deadline!`;
      } else {
        suggestedNextAction = `Fokus utama: '${top.title}'`;
      }
    }

    setBriefData({
      topPriorities,
      urgentDeadlines,
      atRiskTasks,
      suggestedNextAction,
      totalFocusMins: totalFocusMins || topPriorities.length * 45,
    });
  }, [tasks]);

  const getFilteredActiveTasks = () => {
    const filtered = activeTasks.filter((t) => {
      if (!t.dueDate) return filterMode === 'ALL';
      const taskDate = new Date(t.dueDate);

      if (filterMode === 'TODAY') {
        return t.dueDate.startsWith(todayISO);
      }
      if (filterMode === 'WEEK') {
        return taskDate >= new Date(todayISO) && taskDate <= nextWeekObj;
      }
      if (filterMode === 'MONTH') {
        return taskDate >= new Date(todayISO) && taskDate <= nextMonthObj;
      }
      return true;
    });

    return sortByDeadlineAsc(filtered);
  };

  const filteredTasks = getFilteredActiveTasks();

  const todayTasks = sortByDeadlineAsc(activeTasks.filter((t) => t.dueDate && t.dueDate.startsWith(todayISO)));
  const tomorrowTasks = sortByDeadlineAsc(activeTasks.filter((t) => t.dueDate && t.dueDate.startsWith(tomorrowISO)));
  const upcomingTasks = sortByDeadlineAsc(
    activeTasks.filter(
      (t) => !t.dueDate || (!t.dueDate.startsWith(todayISO) && !t.dueDate.startsWith(tomorrowISO))
    )
  );

  const handleSaveTask = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const taskTitle = title.trim() || quickInputTitle.trim();
    if (!taskTitle) return;

    const isoString = new Date(`${deadlineDate || todayISO}T${deadlineTime || '23:59'}:00`).toISOString();

    if (editingTask) {
      await db.tasks.update(editingTask.id, {
        title: taskTitle,
        dueDate: isoString,
        reminderTime: isoString,
      });
      setEditingTask(null);
    } else {
      await addLocalTask({
        title: taskTitle,
        category: 'General',
        priority: 'MED',
        durationMins: null,
        dueDate: isoString,
        reminderTime: isoString,
        isCompleted: false,
      });
    }

    setTitle('');
    setQuickInputTitle('');
    setIsModalOpen(false);
  };

  const handleDeleteEditingTask = async () => {
    if (editingTask) {
      await deleteLocalTask(editingTask.id);
      setEditingTask(null);
      setIsModalOpen(false);
    }
  };

  const handleOpenEdit = (task: LocalTask) => {
    setEditingTask(task);
    setTitle(task.title);
    if (task.dueDate) {
      const d = new Date(task.dueDate);
      setDeadlineDate(d.toISOString().split('T')[0]);
      setDeadlineTime(d.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit' }));
    }
    setIsModalOpen(true);
  };

  const handleOpenCreate = () => {
    setEditingTask(null);
    setTitle('');
    const today = new Date().toISOString().split('T')[0];
    setDeadlineDate(today);
    setDeadlineTime('09:00');
    setIsModalOpen(true);
  };

  const handleExportBackup = async () => {
    const jsonStr = await exportLocalData();
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `oplan-backup-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const text = await file.text();
    const res = await importLocalData(text);
    if (res.success) {
      alert(`Berhasil mengimpor ${res.count} tasks ke IndexedDB!`);
      setIsSettingsOpen(false);
    } else {
      alert('Format file backup tidak valid.');
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#0B0D12] text-[#F3F5F7] flex justify-center antialiased">
      {/* Container Max 960px untuk Desktop & Mobile */}
      <main className="w-full max-w-[960px] min-h-screen flex flex-col px-4 sm:px-8 py-4 pb-32 relative">
        
        {/* Top Header Bar */}
        <header className="w-full sticky top-0 z-30 bg-[#0B0D12]/90 backdrop-blur-md pb-4 pt-2 border-b border-[#232938]/50 mb-6">
          <div className="flex justify-between items-center mb-3">
            <button 
              onClick={() => setIsCalendarOpen(true)}
              className={`p-1.5 rounded-full transition-colors cursor-pointer flex items-center gap-1.5 ${
                filterMode !== 'ALL' ? 'text-[#8EA6FF] bg-[#161B25] px-3 py-1 border border-[#8EA6FF]/40' : 'text-[#A0A8B8] hover:text-white'
              }`} 
              aria-label="Filter Calendar View"
            >
              <span className="material-symbols-outlined text-[20px]">calendar_today</span>
              {filterMode !== 'ALL' && (
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider">
                  {filterMode === 'TODAY' ? 'Today' : filterMode === 'WEEK' ? '7 Days' : '30 Days'}
                </span>
              )}
            </button>

            <h1 className="font-semibold text-lg tracking-tight text-white">OPlan</h1>

            <button 
              onClick={() => setIsSettingsOpen(true)}
              className="text-[#A0A8B8] hover:text-white p-1.5 rounded-full transition-colors cursor-pointer" 
              aria-label="Settings & Backup"
            >
              <span className="material-symbols-outlined text-[20px]">settings</span>
            </button>
          </div>

          {/* Greeting & Real-time Clock */}
          <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1">
            <h2 className="text-xl sm:text-2xl font-semibold text-white tracking-tight">{greeting}</h2>
            <div className="flex items-center gap-2 text-xs font-mono text-[#A0A8B8]">
              <span>{dateStr}</span>
              <span>•</span>
              <span className="text-[#8EA6FF]">{timeStr}</span>
            </div>
          </div>
        </header>

        {/* Responsive Grid Layout */}
        <div className="flex-1 grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          
          {/* LEFT / MAIN COLUMN: Task Feed */}
          <div className="md:col-span-8 flex flex-col gap-6 w-full">
            
            {/* FILTERED MODE */}
            {filterMode !== 'ALL' ? (
              <section className="flex flex-col gap-3">
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <h3 className="text-xs font-mono font-bold tracking-widest uppercase text-[#8EA6FF]">
                      {filterMode === 'TODAY' ? 'Today' : filterMode === 'WEEK' ? 'Next 7 Days' : 'Next 30 Days'}
                    </h3>
                    <span className="px-2 py-0.5 rounded-full bg-[#161B25] text-[10px] font-mono font-bold text-[#A0A8B8] border border-[#232938]">
                      {filteredTasks.length}
                    </span>
                  </div>
                  <button 
                    onClick={() => setFilterMode('ALL')}
                    className="text-[11px] font-mono text-[#8EA6FF] hover:underline cursor-pointer"
                  >
                    Reset Filter
                  </button>
                </div>

                <div className="bg-[#11151D] rounded-2xl border border-[#232938] overflow-hidden">
                  {filteredTasks.length === 0 ? (
                    <div className="p-4 text-xs text-[#6E7686] italic text-center">No tasks found for this filter range.</div>
                  ) : (
                    filteredTasks.map((task) => (
                      <TaskRow key={task.id} task={task} onEdit={handleOpenEdit} showFullDate />
                    ))
                  )}
                </div>
              </section>
            ) : (
              /* DEFAULT GROUPED MODE */
              <>
                {/* Today Section */}
                <section className="flex flex-col gap-3">
                  <div className="flex items-center gap-2">
                    <h3 className="text-xs font-mono font-bold tracking-widest uppercase text-[#F4C95D]">Today</h3>
                    <span className="px-2 py-0.5 rounded-full bg-[#161B25] text-[10px] font-mono font-bold text-[#A0A8B8] border border-[#232938]">
                      {todayTasks.length}
                    </span>
                  </div>

                  <div className="bg-[#11151D] rounded-2xl border border-[#232938] overflow-hidden">
                    {todayTasks.length === 0 ? (
                      <div className="p-4 text-xs text-[#6E7686] italic text-center">No tasks scheduled for today.</div>
                    ) : (
                      todayTasks.map((task) => (
                        <TaskRow key={task.id} task={task} onEdit={handleOpenEdit} />
                      ))
                    )}
                  </div>
                </section>

                {/* Tomorrow Section */}
                {tomorrowTasks.length > 0 && (
                  <section className="flex flex-col gap-3">
                    <div className="flex items-center gap-2">
                      <h3 className="text-xs font-mono font-bold tracking-widest uppercase text-[#A0A8B8]">Tomorrow</h3>
                      <span className="px-2 py-0.5 rounded-full bg-[#161B25] text-[10px] font-mono font-bold text-[#A0A8B8] border border-[#232938]">
                        {tomorrowTasks.length}
                      </span>
                    </div>

                    <div className="bg-[#11151D] rounded-2xl border border-[#232938] overflow-hidden">
                      {tomorrowTasks.map((task) => (
                        <TaskRow key={task.id} task={task} onEdit={handleOpenEdit} />
                      ))}
                    </div>
                  </section>
                )}

                {/* Upcoming Section */}
                {upcomingTasks.length > 0 && (
                  <section className="flex flex-col gap-3">
                    <div className="flex items-center gap-2">
                      <h3 className="text-xs font-mono font-bold tracking-widest uppercase text-[#6E7686]">Upcoming</h3>
                      <span className="px-2 py-0.5 rounded-full bg-[#161B25] text-[10px] font-mono font-bold text-[#6E7686] border border-[#232938]">
                        {upcomingTasks.length}
                      </span>
                    </div>

                    <div className="bg-[#11151D] rounded-2xl border border-[#232938] overflow-hidden">
                      {upcomingTasks.map((task) => (
                        <TaskRow key={task.id} task={task} onEdit={handleOpenEdit} showFullDate />
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}

            {/* Completed Section (Accordion) */}
            {completedTasks.length > 0 && (
              <section className="flex flex-col gap-3 pt-2">
                <button
                  onClick={() => setShowCompleted(!showCompleted)}
                  className="flex items-center gap-2 text-xs font-mono font-bold tracking-widest uppercase text-[#6E7686] hover:text-white transition-colors cursor-pointer w-fit"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    {showCompleted ? 'expand_less' : 'expand_more'}
                  </span>
                  <span>Completed ({completedTasks.length})</span>
                </button>

                {showCompleted && (
                  <div className="bg-[#11151D]/60 rounded-2xl border border-[#232938]/60 overflow-hidden">
                    {completedTasks.map((task) => (
                      <TaskRow key={task.id} task={task} onEdit={handleOpenEdit} showFullDate />
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* Quick Input Row */}
            <div className="pt-2">
              <div className="relative w-full">
                <input
                  type="text"
                  placeholder="Add a new task... (Press Enter)"
                  value={quickInputTitle}
                  onChange={(e) => setQuickInputTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveTask();
                  }}
                  className="w-full bg-transparent border-0 border-b border-[#232938] py-3 pr-10 text-sm text-white placeholder-[#6E7686] focus:outline-none focus:border-[#8EA6FF] transition-colors"
                />
                <button
                  onClick={() => handleSaveTask()}
                  className="absolute right-0 top-1/2 -translate-y-1/2 text-[#6E7686] hover:text-[#8EA6FF] p-1 transition-colors cursor-pointer"
                  aria-label="Add Task"
                >
                  <span className="material-symbols-outlined text-[20px]">add</span>
                </button>
              </div>
            </div>

          </div>

          {/* RIGHT COLUMN: Minimalist OPlan OS Sidebar Card */}
          <div className="md:col-span-4 w-full md:sticky md:top-24 flex flex-col gap-4">
            {filterMode === 'ALL' && briefData && briefData.topPriorities.length > 0 && (
              <aside className="bg-[#11151D] border-l-2 border-l-[#8EA6FF] border-y border-r border-[#232938] rounded-r-2xl rounded-l-md p-4 flex flex-col gap-3.5 shadow-sm">
                
                {/* Header Widget */}
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[16px] text-[#8EA6FF]">bolt</span>
                    <h3 className="text-[11px] font-mono font-bold tracking-widest uppercase text-[#8EA6FF]">
                      OPlan OS
                    </h3>
                  </div>
                  <span className="text-[10px] font-mono text-[#A0A8B8] bg-[#161B25] px-2 py-0.5 rounded-full border border-[#232938]">
                    ~{briefData.totalFocusMins}m Focus
                  </span>
                </div>

                {/* Status Focus Banner */}
                <div className="text-xs font-medium text-[#F3F5F7] leading-snug">
                  {briefData.suggestedNextAction}
                </div>

                {/* Minimal Priority Item List */}
                <div className="flex flex-col gap-1.5 pt-1 border-t border-[#232938]">
                  <span className="text-[10px] font-mono text-[#6E7686] uppercase tracking-wider">Top Priorities</span>
                  <div className="flex flex-col gap-1.5">
                    {briefData.topPriorities.map((task, idx) => (
                      <div 
                        key={task.id || idx}
                        onClick={() => handleOpenEdit(task)}
                        className="flex items-center justify-between p-2 rounded-lg bg-[#161B25]/60 hover:bg-[#161B25] border border-[#232938] cursor-pointer transition-colors text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0 pr-2">
                          <span className="text-[#8EA6FF] font-mono font-bold text-[10px]">{idx + 1}.</span>
                          <span className="text-white font-medium truncate">{task.title}</span>
                        </div>
                        {task.dueDate && new Date(task.dueDate).getTime() < Date.now() && (
                          <span className="text-[9px] font-mono text-[#FFB4AB] bg-[#FFB4AB]/10 px-1 py-0.5 rounded shrink-0">OVERDUE</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

              </aside>
            )}
          </div>

        </div>

        {/* Floating Action Button (Mobile Only) */}
        <button
          onClick={handleOpenCreate}
          className="fixed bottom-6 right-6 w-14 h-14 rounded-full bg-[#8EA6FF] text-[#00164F] flex items-center justify-center shadow-xl shadow-[#8EA6FF]/10 active:scale-95 hover:scale-105 transition-all duration-200 z-40 cursor-pointer md:hidden"
          aria-label="Open New Task Form"
        >
          <span className="material-symbols-outlined text-[28px]">add</span>
        </button>

        {/* --- MODAL 1: CALENDAR / FILTER MODAL --- */}
        {isCalendarOpen && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-xs z-50 flex items-center justify-center p-4" onClick={() => setIsCalendarOpen(false)}>
            <div className="w-full max-w-[360px] bg-[#161B25] border border-[#232938] rounded-2xl p-6 flex flex-col gap-4 animate-slide-up" onClick={(e) => e.stopPropagation()}>
              <div className="flex justify-between items-center border-b border-[#232938] pb-3">
                <h3 className="font-semibold text-white text-base">Filter Deadline</h3>
                <button onClick={() => setIsCalendarOpen(false)} className="text-[#6E7686] hover:text-white cursor-pointer">
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              </div>

              <div className="flex flex-col gap-2">
                <button
                  onClick={() => { setFilterMode('ALL'); setIsCalendarOpen(false); }}
                  className={`p-3 rounded-xl font-mono text-xs text-left transition-colors flex justify-between items-center cursor-pointer ${
                    filterMode === 'ALL' ? 'bg-[#8EA6FF] text-[#00164F] font-bold' : 'bg-[#11151D] text-[#F3F5F7] hover:bg-[#232938]'
                  }`}
                >
                  <span>All Active Tasks</span>
                  {filterMode === 'ALL' && <span className="material-symbols-outlined text-[16px]">check</span>}
                </button>

                <button
                  onClick={() => { setFilterMode('TODAY'); setIsCalendarOpen(false); }}
                  className={`p-3 rounded-xl font-mono text-xs text-left transition-colors flex justify-between items-center cursor-pointer ${
                    filterMode === 'TODAY' ? 'bg-[#8EA6FF] text-[#00164F] font-bold' : 'bg-[#11151D] text-[#F3F5F7] hover:bg-[#232938]'
                  }`}
                >
                  <span>Today Only</span>
                  {filterMode === 'TODAY' && <span className="material-symbols-outlined text-[16px]">check</span>}
                </button>

                <button
                  onClick={() => { setFilterMode('WEEK'); setIsCalendarOpen(false); }}
                  className={`p-3 rounded-xl font-mono text-xs text-left transition-colors flex justify-between items-center cursor-pointer ${
                    filterMode === 'WEEK' ? 'bg-[#8EA6FF] text-[#00164F] font-bold' : 'bg-[#11151D] text-[#F3F5F7] hover:bg-[#232938]'
                  }`}
                >
                  <span>Next 7 Days (1 Minggu)</span>
                  {filterMode === 'WEEK' && <span className="material-symbols-outlined text-[16px]">check</span>}
                </button>

                <button
                  onClick={() => { setFilterMode('MONTH'); setIsCalendarOpen(false); }}
                  className={`p-3 rounded-xl font-mono text-xs text-left transition-colors flex justify-between items-center cursor-pointer ${
                    filterMode === 'MONTH' ? 'bg-[#8EA6FF] text-[#00164F] font-bold' : 'bg-[#11151D] text-[#F3F5F7] hover:bg-[#232938]'
                  }`}
                >
                  <span>Next 30 Days (1 Bulan)</span>
                  {filterMode === 'MONTH' && <span className="material-symbols-outlined text-[16px]">check</span>}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* --- MODAL 2: SETTINGS / BACKUP MODAL --- */}
        {isSettingsOpen && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-xs z-50 flex items-center justify-center p-4" onClick={() => setIsSettingsOpen(false)}>
            <div className="w-full max-w-[400px] bg-[#161B25] border border-[#232938] rounded-2xl p-6 flex flex-col gap-5 animate-slide-up" onClick={(e) => e.stopPropagation()}>
              <div className="flex justify-between items-center border-b border-[#232938] pb-3">
                <h3 className="font-semibold text-white text-base">Local Settings & Backup</h3>
                <button onClick={() => setIsSettingsOpen(false)} className="text-[#6E7686] hover:text-white cursor-pointer">
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              </div>

              <div className="flex flex-col gap-3">
                <div className="p-3 bg-[#11151D] rounded-xl border border-[#232938] flex justify-between items-center text-xs font-mono">
                  <span className="text-[#A0A8B8]">Engine</span>
                  <span className="text-[#7FD8A6]">IndexedDB (Offline)</span>
                </div>

                <button
                  onClick={handleExportBackup}
                  className="w-full bg-[#11151D] border border-[#232938] hover:border-[#8EA6FF] text-[#F3F5F7] py-3 rounded-xl font-mono text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">download</span>
                  <span>Export JSON Backup</span>
                </button>

                <label className="w-full bg-[#11151D] border border-[#232938] hover:border-[#8EA6FF] text-[#F3F5F7] py-3 rounded-xl font-mono text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer">
                  <span className="material-symbols-outlined text-[18px]">upload</span>
                  <span>Import JSON Backup</span>
                  <input type="file" accept=".json" onChange={handleImportBackup} className="hidden" />
                </label>
              </div>
            </div>
          </div>
        )}

        {/* --- MODAL 3: ADD / EDIT TASK BOTTOM SHEET (FIXED NATIVE PICKERS) --- */}
        {isModalOpen && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={() => setIsModalOpen(false)}>
            <div className="w-full max-w-[760px] bg-[#161B25] border-t sm:border border-[#232938] rounded-t-2xl sm:rounded-2xl p-6 animate-slide-up" onClick={(e) => e.stopPropagation()}>
              <div className="w-12 h-1 bg-[#444651] rounded-full mx-auto mb-6 sm:hidden" />
              
              <form onSubmit={handleSaveTask} className="flex flex-col gap-5">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-mono font-bold text-[#8EA6FF] uppercase tracking-wider">
                    {editingTask ? 'Edit Task' : 'New Task'}
                  </span>
                  <button type="button" onClick={() => setIsModalOpen(false)} className="text-[#6E7686] hover:text-white cursor-pointer p-1">
                    <span className="material-symbols-outlined text-[20px]">close</span>
                  </button>
                </div>

                <input
                  type="text"
                  required
                  autoFocus
                  placeholder="I want to..."
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full bg-transparent border-0 border-b border-[#232938] py-2 text-lg text-white placeholder-[#6E7686] focus:outline-none focus:border-[#8EA6FF]"
                />

                {/* Native Picker Trigger Interactivity Fix */}
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="flex-1 flex flex-col gap-1">
                    <label className="text-[10px] font-mono text-[#A0A8B8] uppercase">Deadline Date</label>
                    <input
                      type="date"
                      required
                      value={deadlineDate}
                      onChange={(e) => setDeadlineDate(e.target.value)}
                      onClick={(e) => e.currentTarget.showPicker && e.currentTarget.showPicker()}
                      className="w-full bg-[#11151D] border border-[#232938] rounded-xl px-4 py-2.5 text-xs font-mono text-white focus:outline-none focus:border-[#8EA6FF] cursor-pointer color-scheme-dark"
                    />
                  </div>

                  <div className="flex-1 flex flex-col gap-1">
                    <label className="text-[10px] font-mono text-[#A0A8B8] uppercase">Deadline Time</label>
                    <input
                      type="time"
                      required
                      value={deadlineTime}
                      onChange={(e) => setDeadlineTime(e.target.value)}
                      onClick={(e) => e.currentTarget.showPicker && e.currentTarget.showPicker()}
                      className="w-full bg-[#11151D] border border-[#232938] rounded-xl px-4 py-2.5 text-xs font-mono text-white focus:outline-none focus:border-[#8EA6FF] cursor-pointer color-scheme-dark"
                    />
                  </div>
                </div>

                <div className="flex justify-between items-center pt-3 border-t border-[#232938]">
                  {editingTask ? (
                    <button
                      type="button"
                      onClick={handleDeleteEditingTask}
                      className="text-xs font-mono text-[#FFB4AB] hover:underline cursor-pointer flex items-center gap-1"
                    >
                      <span className="material-symbols-outlined text-[16px]">delete</span>
                      <span>Delete Task</span>
                    </button>
                  ) : <div />}

                  <div className="flex gap-3 ml-auto">
                    <button type="button" onClick={() => setIsModalOpen(false)} className="text-xs font-mono text-[#6E7686] hover:text-white cursor-pointer px-3 py-2">
                      Cancel
                    </button>
                    <button type="submit" className="bg-[#8EA6FF] hover:bg-[#B6C4FF] text-[#00164F] font-semibold text-xs px-6 py-2.5 rounded-full active:scale-95 transition-all cursor-pointer">
                      {editingTask ? 'Update Task' : 'Save Task'}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        )}

      </main>
    </div>
  );
}

function TaskRow({ task, onEdit, showFullDate = false }: { task: LocalTask; onEdit: (task: LocalTask) => void; showFullDate?: boolean }) {
  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    toggleLocalTaskCompletion(task.id, !task.isCompleted);
  };

  const getFormattedDeadline = () => {
    if (!task.dueDate) return '';
    const d = new Date(task.dueDate);
    const timeStr = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
    
    if (showFullDate) {
      const dateStr = d.toLocaleDateString('en-US', { day: '2-digit', month: 'short' });
      return `${dateStr} · ${timeStr}`;
    }
    return timeStr;
  };

  return (
    <div 
      className={`flex items-center justify-between p-4 border-b border-[#232938] last:border-b-0 transition-all select-none ${
        task.isCompleted ? 'bg-[#11151D]/30 opacity-60' : 'hover:bg-[#161B25]/50'
      }`}
    >
      <div className="flex items-center gap-3.5 min-w-0 pr-3 flex-1 cursor-pointer" onClick={handleToggle}>
        <div 
          className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors shrink-0 ${
            task.isCompleted 
              ? 'bg-[#7FD8A6] border-[#7FD8A6] text-[#002111]' 
              : 'border-[#444651] hover:border-[#8EA6FF] text-transparent'
          }`}
        >
          <span className="material-symbols-outlined text-[14px] font-bold">check</span>
        </div>

        <span className={`text-sm font-medium truncate transition-all ${
          task.isCompleted ? 'line-through text-[#6E7686]' : 'text-[#F3F5F7]'
        }`}>
          {task.title}
        </span>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <span className="text-xs font-mono text-[#A0A8B8] mr-1">{getFormattedDeadline()}</span>
        
        <button
          onClick={(e) => {
            e.stopPropagation();
            onEdit(task);
          }}
          className="text-[#6E7686] hover:text-[#8EA6FF] p-1.5 rounded-md hover:bg-[#232938] transition-colors cursor-pointer"
          aria-label="Edit task"
        >
          <span className="material-symbols-outlined text-[16px]">edit</span>
        </button>
      </div>
    </div>
  );
}