"use client";

import { useLiveQuery } from 'dexie-react-hooks';
import type { LocalTask } from '@/lib/db';
import type { ITaskRepository } from '@/lib/repositories/types';

/**
 * Hook reaktif untuk membaca daftar task dari repository yang diberikan secara eksplisit.
 * Memanfaatkan useLiveQuery Dexie untuk memperbarui UI otomatis saat data berubah.
 */
export function useTasks(repo: ITaskRepository): LocalTask[] {
  const tasks = useLiveQuery(() => repo.getAllTasks(), [repo]);
  return tasks ?? [];
}
