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
 * Parameter targetDb WAJIB diberikan eksplisit tanpa default fallback database.
 */
export async function importLocalData(
  jsonString: string,
  targetDb: OPlanDatabase
): Promise<{ success: boolean; count: number }> {
  try {
    const data: BackupPayload = JSON.parse(jsonString);

    if (!data.tasks || !Array.isArray(data.tasks)) {
      throw new Error('Invalid backup format');
    }

    await targetDb.transaction('rw', targetDb.tasks, async () => {
      for (const task of data.tasks) {
        await targetDb.tasks.put(task);
      }
    });

    return { success: true, count: data.tasks.length };
  } catch (err) {
    console.error('Failed to import local data:', err);
    return { success: false, count: 0 };
  }
}
