import { AppShell } from '@/components/layout/AppShell';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/server/auth';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const session = await getSession();

  const [totalTasks, completedTasks] = await Promise.all([
    prisma.task.count({ where: { userId: session?.userId } }),
    prisma.task.count({ where: { userId: session?.userId, isCompleted: true } }),
  ]);

  const progressPct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  return (
    <AppShell>
      <main className="flex-1 w-full max-w-max-width-content mx-auto px-margin-mobile md:px-margin-desktop py-lg pb-24 md:pb-lg flex flex-col gap-lg">
        <h1 className="font-headline-lg text-on-surface">Dashboard</h1>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-md md:gap-lg">
          <section className="card-level-2 rounded-lg p-md md:p-lg col-span-1 md:col-span-8 flex flex-col justify-between min-h-[200px]">
            <div className="flex justify-between items-start mb-md">
              <div>
                <h2 className="font-mono text-label-caps text-primary-container uppercase mb-xs tracking-wider">Today's Focus</h2>
                <p className="font-headline-md text-on-surface">Complete System Integration & Testing</p>
              </div>
            </div>
            <div className="mt-auto flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-surface-container flex items-center justify-center border border-outline-variant">
                  <span className="material-symbols-outlined text-primary">timer</span>
                </div>
                <div className="flex flex-col">
                  <span className="font-body-md text-on-surface">Deep Work Block</span>
                  <span className="font-caption text-on-surface-variant">2h 30m remaining</span>
                </div>
              </div>
              <Link href="/today" className="bg-primary-container text-background px-4 py-2 rounded font-body-md font-medium h-[44px] flex items-center justify-center min-w-[120px] active:scale-95 transition-transform">
                Start Focus
              </Link>
            </div>
          </section>

          <section className="card-level-2 rounded-lg p-md md:p-lg col-span-1 md:col-span-4 flex flex-col h-full">
            <h2 className="font-mono text-label-caps text-on-surface-variant uppercase mb-md tracking-wider">Next Upcoming</h2>
            <div className="flex flex-col gap-4 flex-1">
              <div className="flex items-start gap-3 p-3 rounded-md border border-outline-variant bg-surface border-l-4 border-l-tertiary">
                <span className="font-mono text-label-caps text-on-surface-variant">14:00</span>
                <div>
                  <p className="font-body-md text-on-surface font-medium">Sync with Architecture Team</p>
                  <p className="font-caption text-on-surface-variant flex items-center gap-1 mt-1">
                    <span className="material-symbols-outlined text-[14px]">videocam</span> Google Meet
                  </p>
                </div>
              </div>
            </div>
          </section>

          <section className="card-level-2 rounded-lg p-md md:p-lg col-span-1 md:col-span-5 flex flex-col gap-md">
            <h2 className="font-mono text-label-caps text-on-surface-variant uppercase tracking-wider">Progress & Streak</h2>
            <div className="flex items-center gap-lg">
              <div className="flex flex-col items-center justify-center w-24 h-24 rounded-full border-4 border-primary-container relative">
                <span className="font-headline-lg text-primary-container">{progressPct}<span className="text-body-md">%</span></span>
              </div>
              <div className="flex flex-col gap-2 flex-1">
                <div className="flex justify-between items-center">
                  <span className="font-body-md text-on-surface">Task Goal</span>
                  <span className="font-body-md text-on-surface-variant">{completedTasks}/{totalTasks} tasks</span>
                </div>
                <div className="w-full h-1 rounded-full bg-[#2A3142] overflow-hidden">
                  <div className="h-full progress-fill rounded-full" style={{ width: `${progressPct}%` }} />
                </div>
                <div className="mt-2 flex items-center gap-2 text-tertiary">
                  <span className="material-symbols-outlined">local_fire_department</span>
                  <span className="font-body-md font-medium">12 Day Deep Work Streak</span>
                </div>
              </div>
            </div>
          </section>
        </div>
      </main>
    </AppShell>
  );
}