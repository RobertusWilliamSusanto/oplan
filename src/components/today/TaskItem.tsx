"use client";

import { useTransition, useState } from 'react';
import { toggleTaskCompletion } from '@/server/actions/tasks';

interface TaskItemProps {
  id: string;
  title: string;
  category: string;
  priority: 'LOW' | 'MED' | 'HIGH';
  durationMins: number | null;
  isCompleted: boolean;
}

export function TaskItem({ id, title, category, priority, durationMins, isCompleted: initialCompleted }: TaskItemProps) {
  const [isPending, startTransition] = useTransition();
  const [completed, setCompleted] = useState(initialCompleted);

  const handleToggle = () => {
    const nextState = !completed;
    setCompleted(nextState); // Optimistic Update (0ms latency UI)

    startTransition(async () => {
      try {
        await toggleTaskCompletion(id, nextState);
      } catch {
        setCompleted(!nextState); // Rollback jika server error
      }
    });
  };

  return (
    <div className={`group card-level-2 rounded-lg p-4 flex items-start gap-4 transition-all duration-150 ${completed ? 'opacity-50' : 'hover:border-primary-container/50'}`}>
      <div className="pt-1 flex-shrink-0">
        <input
          type="checkbox"
          checked={completed}
          disabled={isPending}
          onChange={handleToggle}
          className="w-5 h-5 rounded-[4px] border-[#2A3142] bg-[#151922] text-primary-container focus:ring-primary-container cursor-pointer"
        />
      </div>
      <div className="flex-1 min-w-0 flex flex-col justify-center min-h-[44px]">
        <div className="flex items-center justify-between mb-1">
          <h3 className={`font-body-lg text-on-surface font-medium truncate ${completed ? 'line-through text-on-surface-variant' : ''}`}>
            {title}
          </h3>
          <span className={`ml-2 flex-shrink-0 px-2 py-0.5 rounded text-[10px] uppercase font-bold tracking-wider ${
            priority === 'HIGH' ? 'bg-error-container/20 text-error border-error/20' : 'bg-tertiary-container/20 text-tertiary border-tertiary/20'
          } border`}>
            {priority}
          </span>
        </div>
        <div className="flex items-center gap-3 font-caption text-on-surface-variant">
          <span className="flex items-center gap-1">
            <span className="material-symbols-outlined text-[14px]">work</span> {category}
          </span>
          <span className="w-1 h-1 rounded-full bg-outline-variant" />
          <span className="flex items-center gap-1">
            <span className="material-symbols-outlined text-[14px]">schedule</span> {durationMins ? `${durationMins}m` : '30m'}
          </span>
        </div>
      </div>
    </div>
  );
}