import { DexieTaskRepository } from './repositories/dexie-task-repository';
import type { ITaskRepository } from './repositories/types';

export type AppMode = 'demo' | 'real';

/**
 * Satu-satunya penentu mode aplikasi.
 * Bernilai 'real' HANYA jika NEXT_PUBLIC_OPLAN_MODE secara presisi bernilai 'real'.
 * Selain itu (tidak disetel, kosong, atau nilai lain), selalu kembali ke 'demo' (fail-safe).
 */
export function getAppMode(): AppMode {
  return process.env.NEXT_PUBLIC_OPLAN_MODE === 'real' ? 'real' : 'demo';
}

export function isDemoMode(): boolean {
  return getAppMode() === 'demo';
}

let repositoryInstance: ITaskRepository | null = null;

/**
 * Mengambil instans ITaskRepository secara lazy dan memoized.
 * Hanya cabang mode aktif yang akan membuat instans repository dan database terkait:
 * - Mode Demo: 'oplan_demo'
 * - Mode Real: 'OPlanDatabase'
 */
export function getTaskRepository(): ITaskRepository {
  if (!repositoryInstance) {
    const mode = getAppMode();
    const dbName = mode === 'real' ? 'OPlanDatabase' : 'oplan_demo';
    repositoryInstance = new DexieTaskRepository(dbName);
  }
  return repositoryInstance;
}

/**
 * Reset instans repository (khusus pengujian / pergantian mode dinamis)
 */
export function resetTaskRepository(): void {
  repositoryInstance = null;
}
