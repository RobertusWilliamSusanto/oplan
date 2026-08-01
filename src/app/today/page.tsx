import { AppShell } from '@/components/layout/AppShell';
import { TaskItem } from '@/components/today/TaskItem';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/server/auth';

export const dynamic = 'force-dynamic';

export default async function TodayPage() {
  const session = await getSession();

  const tasks = await prisma.task.findMany({
    where: { userId: session?.userId },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      title: true,
      category: true,
      priority: true,
      durationMins: true,
      isCompleted: true,
    },
  });

  const activeTasks = tasks.filter((t) => !t.isCompleted);
  const completedTasks = tasks.filter((t) => t.isCompleted);

  return (
    <AppShell>
      <div className="flex-1 px-margin-mobile md:px-margin-desktop py-lg max-w-max-width-content w-full mx-auto pb-24 md:pb-lg">
        <div className="mb-lg flex justify-between items-end">
          <div>
            <h2 className="font-headline-lg text-on-surface mb-xs">Today's Focus</h2>
            <p className="font-body-md text-on-surface-variant">Wednesday, October 25th</p>
          </div>
          <div className="hidden md:flex gap-2">
            <span className="bg-surface-container px-3 py-1 rounded-full border border-outline-variant font-mono text-label-caps text-primary">
              {completedTasks.length} / {tasks.length} Completed
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-md mb-xl">
          {activeTasks.length === 0 ? (
            <div className="p-8 text-center text-on-surface-variant card-level-2 rounded-lg">
              Belum ada tugas aktif untuk hari ini.
            </div>
          ) : (
            activeTasks.map((task) => (
              <TaskItem
                key={task.id}
                id={task.id}
                title={task.title}
                category={task.category}
                priority={task.priority}
                durationMins={task.durationMins}
                isCompleted={task.isCompleted}
              />
            ))
          )}
        </div>

        {completedTasks.length > 0 && (
          <div className="mt-xl">
            <h3 className="font-mono text-label-caps text-on-surface-variant mb-4">Completed Tasks ({completedTasks.length})</h3>
            <div className="flex flex-col gap-2 opacity-60">
              {completedTasks.map((task) => (
                <div key={task.id} className="flex items-center justify-between py-2 border-b border-outline-variant/30">
                  <div className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-primary text-[18px]">check_circle</span>
                    <span className="font-body-md text-on-surface-variant line-through">{task.title}</span>
                  </div>
                  <span className="font-caption text-outline">{task.durationMins || 30}m</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}