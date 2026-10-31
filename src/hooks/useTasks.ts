"use client";

import { useLiveQuery } from 'dexie-react-hooks';
import type { LocalTask } from '@/lib/db';
import type { ITaskRepository } from '@/lib/repositories/types';
import { defaultTaskRepository } from '@/lib/repositories/dexie-task-repository';

/**
 * Hook reaktif untuk membaca daftar task dari repository.
 * Memanfaatkan useLiveQuery Dexie untuk memperbarui UI otomatis saat data berubah.
 */
export function useTasks(repo: ITaskRepository = defaultTaskRepository): LocalTask[] {
  const tasks = useLiveQuery(() => repo.getAllTasks(), [repo]);
  return tasks ?? [];
}
