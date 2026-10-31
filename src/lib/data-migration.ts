import { getDatabase, type LocalTask, type OPlanDatabase } from './db';

export interface BackupPayload {
  version: number;
  exportedAt: string;
  tasks: LocalTask[];
}

/**
 * Ekspor seluruh data dari IndexedDB ke file JSON terstruktur
 */
export async function exportLocalData(targetDb?: OPlanDatabase): Promise<string> {
  const database = targetDb ?? getDatabase('OPlanDatabase');
  const tasks = await database.tasks.toArray();

  const payload: BackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    tasks,
  };

  return JSON.stringify(payload, null, 2);
}

/**
 * Impor data dari file JSON ke dalam IndexedDB
 */
export async function importLocalData(
  jsonString: string,
  targetDb?: OPlanDatabase
): Promise<{ success: boolean; count: number }> {
  try {
    const data: BackupPayload = JSON.parse(jsonString);

    if (!data.tasks || !Array.isArray(data.tasks)) {
      throw new Error('Invalid backup format');
    }

    const database = targetDb ?? getDatabase('OPlanDatabase');

    await database.transaction('rw', database.tasks, async () => {
      for (const task of data.tasks) {
        await database.tasks.put(task);
      }
    });

    return { success: true, count: data.tasks.length };
  } catch (err) {
    console.error('Failed to import local data:', err);
    return { success: false, count: 0 };
  }
}
