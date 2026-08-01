'use client';

import { useTransition, useState } from 'react';
import { toggleTaskCompletion } from '@/server/actions/tasks';

interface TaskItemProps {
  id: string;
  title: string;
  isCompleted: boolean;
}

export default function TaskItem({ id, title, isCompleted: initialStatus }: TaskItemProps) {
  const [isPending, startTransition] = useTransition();
  const [completed, setCompleted] = useState(initialStatus);

  const handleToggle = () => {
    // Optimistic UI update (ubah tampilan langsung di client)
    const nextStatus = !completed;
    setCompleted(nextStatus);

    startTransition(async () => {
      const result = await toggleTaskCompletion(id, nextStatus);
      
      // Jika server action gagal, kembalikan ke status semula
      if (!result.success) {
        setCompleted(!nextStatus);
        alert('Gagal mengupdate status task.');
      }
    });
  };

  return (
    <div className="flex items-center gap-3 p-3 border-b border-gray-100">
      <input
        type="checkbox"
        checked={completed}
        onChange={handleToggle}
        disabled={isPending}
        className="w-4 h-4 cursor-pointer accent-blue-600 disabled:opacity-50"
      />
      <span className={completed ? 'line-through text-gray-400' : 'text-gray-800'}>
        {title}
      </span>
      {isPending && <span className="text-xs text-gray-400">Updating...</span>}
    </div>
  );
}