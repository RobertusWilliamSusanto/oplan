"use client";

import { useLiveQuery } from 'dexie-react-hooks';
import type { LocalTask } from '@/lib/db';
import type { ITaskRepository } from '@/lib/repositories/types';

/**
 * Hook reaktif untuk membaca daftar task dari repository yang diberikan secara eksplisit.
 * Memanfaatkan useLiveQuery Dexie untuk memperbarui UI otomatis saat data berubah.
 * Mengembalikan undefined saat query awal sedang berjalan, dan LocalTask[] setelah data termuat.
 */
export function useTasks(repo: ITaskRepository): LocalTask[] | undefined {
  return useLiveQuery(() => repo.getAllTasks(), [repo]);
}
