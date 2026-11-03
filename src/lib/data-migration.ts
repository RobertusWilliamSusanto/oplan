import type { LocalTask, OPlanDatabase } from './db';

export interface BackupPayload {
  version: number;
  exportedAt: string;
  tasks: LocalTask[];
}

/**
 * Ekspor seluruh data dari IndexedDB ke file JSON terstruktur.
 * Parameter targetDb WAJIB diberikan eksplisit tanpa default fallback database.
 */
export async function exportLocalData(targetDb: OPlanDatabase): Promise<string> {
  const tasks = await targetDb.tasks.toArray();

  const payload: BackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    tasks,
  };

  return JSON.stringify(payload, null, 2);
}

/**
 * Impor data dari file JSON ke dalam IndexedDB.
 * Semantik: MERGE (upsert via targetDb.tasks.put).
 * Validator zod dimuat secara dinamis (lazy load) agar tidak membebani initial bundle.
 * Validasi ketat diselesaikan SEBELUM membuka transaksi Dexie.
 * Seluruh mutasi dieksekusi secara atomik dalam satu transaksi Dexie (all-or-nothing).
 * Parameter targetDb WAJIB diberikan eksplisit tanpa default fallback database.
 */
export async function importLocalData(
  jsonString: string,
  targetDb: OPlanDatabase
): Promise<{ success: boolean; count: number; error?: string }> {
  try {
    const { validateBackupString } = await import('@/validations/backup');
    const validation = validateBackupString(jsonString);
    if (!validation.success) {
      return { success: false, count: 0, error: validation.error };
    }

    const { tasks } = validation.data;

    // Transaksi atomik Dexie (all-or-nothing)
    await targetDb.transaction('rw', targetDb.tasks, async () => {
      for (const task of tasks) {
        await targetDb.tasks.put(task);
      }
    });

    return { success: true, count: tasks.length };
  } catch (err) {
    console.error('Failed to import local data:', err);
    return {
      success: false,
      count: 0,
      error: 'Terjadi kegagalan saat menulis data cadangan ke penyimpanan lokal',
    };
  }
}
