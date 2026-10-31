"use client";

import { useLiveQuery } from 'dexie-react-hooks';
import type { LocalTask } from '@/lib/db';
import type { ITaskRepository } from '@/lib/repositories/types';
import { getTaskRepository } from '@/lib/app-mode';

/**
 * Hook reaktif untuk membaca daftar task dari repository.
 * Memanfaatkan useLiveQuery Dexie untuk memperbarui UI otomatis saat data berubah.
 * Default menggunakan repository aktif dari getTaskRepository().
 */
export function useTasks(repo?: ITaskRepository): LocalTask[] {
  const activeRepo = repo ?? getTaskRepository();
  const tasks = useLiveQuery(() => activeRepo.getAllTasks(), [activeRepo]);
  return tasks ?? [];
}
