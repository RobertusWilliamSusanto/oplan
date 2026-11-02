import { DexieTaskRepository } from './repositories/dexie-task-repository';
import type { ITaskRepository } from './repositories/types';
import type { AppMode } from './app-mode';

const REAL_DATABASE_NAME = 'OPlanDatabase';
const DEMO_DATABASE_NAME = 'oplan_demo';

/**
 * Factory untuk membuat instance task repository berdasarkan mode.
 * Dipanggil secara lazy di sisi klien per komponen / kebutuhan.
 * Tidak ada singleton tingkat modul.
 */
export function createTaskRepository(mode: AppMode): ITaskRepository {
  const dbName = mode === 'real' ? REAL_DATABASE_NAME : DEMO_DATABASE_NAME;
  return new DexieTaskRepository(dbName);
}
