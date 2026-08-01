"use client";

import { AppShell } from '@/components/layout/AppShell';
import { db } from '@/lib/db';
import { useLiveQuery } from 'dexie-react-hooks';
import Link from 'next/link';
import { exportLocalData } from '@/lib/data-migration';

export default function DashboardPage() {
  const tasks = useLiveQuery(() => db.tasks.toArray());

  const totalTasks = tasks?.length || 0;
  const completedTasks = tasks?.filter((t) => t.isCompleted).length || 0;
  const progressPct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  const handleDownloadBackup = async () => {
    const jsonStr = await exportLocalData();
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `oplan-backup-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell>
      <main className="flex-1 w-full max-w-max-width-content mx-auto px-margin-mobile md:px-margin-desktop py-lg pb-24 md:pb-lg flex flex-col gap-lg">
        <div className="flex justify-between items-center">
          <h1 className="font-headline-lg text-on-surface">Dashboard</h1>
          <button
            onClick={handleDownloadBackup}
            className="bg-surface-container border border-outline-variant text-on-surface px-4 py-2 rounded-md font-mono text-label-caps flex items-center gap-2 hover:bg-surface-container-high transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">download</span>
            Export Backup
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-md md:gap-lg">
          <section className="card-level-2 rounded-lg p-md md:p-lg col-span-1 md:col-span-8 flex flex-col justify-between min-h-[200px]">
            <div className="flex justify-between items-start mb-md">
              <div>
                <h2 className="font-mono text-label-caps text-primary-container uppercase mb-xs tracking-wider">Today's Focus</h2>
                <p className="font-headline-md text-on-surface">Local-First High Performance System</p>
              </div>
            </div>
            <div className="mt-auto flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-surface-container flex items-center justify-center border border-outline-variant">
                  <span className="material-symbols-outlined text-primary">timer</span>
                </div>
                <div className="flex flex-col">
                  <span className="font-body-md text-on-surface">Deep Work Engine</span>
                  <span className="font-caption text-on-surface-variant">0ms Read/Write Latency</span>
                </div>
              </div>
              <Link href="/today" className="bg-primary-container text-background px-4 py-2 rounded font-body-md font-medium h-[44px] flex items-center justify-center min-w-[120px] active:scale-95 transition-transform">
                Start Focus
              </Link>
            </div>
          </section>

          <section className="card-level-2 rounded-lg p-md md:p-lg col-span-1 md:col-span-4 flex flex-col h-full">
            <h2 className="font-mono text-label-caps text-on-surface-variant uppercase mb-md tracking-wider">System Health</h2>
            <div className="flex flex-col gap-3 flex-1 justify-center">
              <div className="flex items-center justify-between p-3 rounded-md bg-surface border border-outline-variant/40">
                <span className="font-body-md text-on-surface">Storage Engine</span>
                <span className="font-mono text-label-caps text-primary">IndexedDB (Dexie)</span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-md bg-surface border border-outline-variant/40">
                <span className="font-body-md text-on-surface">Offline Mode</span>
                <span className="font-mono text-label-caps text-tertiary">Active (100%)</span>
              </div>
            </div>
          </section>

          <section className="card-level-2 rounded-lg p-md md:p-lg col-span-1 md:col-span-5 flex flex-col gap-md">
            <h2 className="font-mono text-label-caps text-on-surface-variant uppercase tracking-wider">Progress & Stats</h2>
            <div className="flex items-center gap-lg">
              <div className="flex flex-col items-center justify-center w-24 h-24 rounded-full border-4 border-primary-container relative">
                <span className="font-headline-lg text-primary-container">{progressPct}<span className="text-body-md">%</span></span>
              </div>
              <div className="flex flex-col gap-2 flex-1">
                <div className="flex justify-between items-center">
                  <span className="font-body-md text-on-surface">Task Progress</span>
                  <span className="font-body-md text-on-surface-variant">{completedTasks}/{totalTasks} tasks</span>
                </div>
                <div className="w-full h-1 rounded-full bg-[#2A3142] overflow-hidden">
                  <div className="h-full progress-fill rounded-full" style={{ width: `${progressPct}%` }} />
                </div>
              </div>
            </div>
          </section>
        </div>
      </main>
    </AppShell>
  );
}