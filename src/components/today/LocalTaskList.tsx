"use client";

import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/db';
import { addLocalTask, toggleLocalTaskCompletion, deleteLocalTask } from '@/lib/task-repository';

export function LocalTaskList() {
  const [newTitle, setNewTitle] = useState('');
  const [category, setCategory] = useState('Work');
  const [priority, setPriority] = useState<'LOW' | 'MED' | 'HIGH'>('MED');

  // Dexie Live Query: Otomatis memicu re-render UI setiap kali data IndexedDB berubah
  const tasks = useLiveQuery(() => db.tasks.orderBy('createdAt').reverse().toArray());

  if (!tasks) {
    return <div className="text-on-surface-variant font-body-md py-8 text-center">Loading local storage...</div>;
  }

  const activeTasks = tasks.filter((t) => !t.isCompleted);
  const completedTasks = tasks.filter((t) => t.isCompleted);

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    await addLocalTask({
      title: newTitle.trim(),
      category,
      priority,
      durationMins: 30,
      dueDate: new Date().toISOString(),
      reminderTime: null,
      isCompleted: false,
    });

    setNewTitle('');
  };

  return (
    <div className="flex flex-col gap-lg w-full">
      {/* Quick Add Form */}
      <form onSubmit={handleAddTask} className="card-level-2 p-md rounded-lg flex flex-col md:flex-row gap-md items-center">
        <input
          type="text"
          placeholder="Add a new deep work task..."
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          className="flex-1 bg-surface border border-outline-variant px-4 py-2.5 rounded-md text-on-surface font-body-md focus:outline-none focus:border-primary w-full"
        />
        <div className="flex gap-2 w-full md:w-auto justify-end">
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as 'LOW' | 'MED' | 'HIGH')}
            className="bg-surface border border-outline-variant px-3 py-2.5 rounded-md text-on-surface font-mono text-label-caps"
          >
            <option value="LOW">LOW</option>
            <option value="MED">MED</option>
            <option value="HIGH">HIGH</option>
          </select>
          <button
            type="submit"
            className="bg-primary-container text-background px-5 py-2.5 rounded-md font-body-md font-medium hover:bg-primary-fixed active:scale-95 transition-all cursor-pointer whitespace-nowrap"
          >
            Add Task
          </button>
        </div>
      </form>

      {/* Active Tasks Section */}
      <div className="flex flex-col gap-md">
        <h3 className="font-mono text-label-caps text-on-surface-variant tracking-wider uppercase">
          Active Focus ({activeTasks.length})
        </h3>
        {activeTasks.length === 0 ? (
          <div className="p-8 text-center text-on-surface-variant card-level-2 rounded-lg">
            No active tasks. Time to recharge or plan your next deep work session.
          </div>
        ) : (
          activeTasks.map((task) => (
            <div
              key={task.id}
              className="card-level-2 p-md rounded-lg flex items-center justify-between gap-md border-l-4 border-l-primary"
            >
              <div className="flex items-center gap-md">
                <button
                  onClick={() => toggleLocalTaskCompletion(task.id, true)}
                  className="w-6 h-6 rounded-full border-2 border-primary hover:bg-primary/20 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px] text-transparent hover:text-primary">check</span>
                </button>
                <div className="flex flex-col">
                  <span className="font-body-md text-on-surface font-medium">{task.title}</span>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="font-caption text-on-surface-variant bg-surface px-2 py-0.5 rounded border border-outline-variant/40">
                      {task.category}
                    </span>
                    <span className="font-mono text-[10px] text-primary">{task.priority}</span>
                  </div>
                </div>
              </div>

              <button
                onClick={() => deleteLocalTask(task.id)}
                className="text-on-surface-variant hover:text-error p-2 rounded-md transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]">delete</span>
              </button>
            </div>
          ))
        )}
      </div>

      {/* Completed Tasks Section */}
      {completedTasks.length > 0 && (
        <div className="flex flex-col gap-md mt-md">
          <h3 className="font-mono text-label-caps text-on-surface-variant tracking-wider uppercase">
            Completed ({completedTasks.length})
          </h3>
          <div className="flex flex-col gap-2 opacity-60">
            {completedTasks.map((task) => (
              <div key={task.id} className="flex items-center justify-between py-2 border-b border-outline-variant/30 px-2">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => toggleLocalTaskCompletion(task.id, false)}
                    className="text-primary cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[20px]">check_circle</span>
                  </button>
                  <span className="font-body-md text-on-surface-variant line-through">{task.title}</span>
                </div>
                <button onClick={() => deleteLocalTask(task.id)} className="text-outline hover:text-error">
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}