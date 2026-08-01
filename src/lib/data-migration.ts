import { db, type LocalTask } from './db';

export interface BackupPayload {
  version: number;
  exportedAt: string;
  tasks: LocalTask[];
}

/**
 * Ekspor seluruh data dari IndexedDB ke file JSON terenkripsi/terstruktur
 */
export async function exportLocalData(): Promise<string> {
  const tasks = await db.tasks.toArray();
  const studyPlans = await db.studyPlans.toArray();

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
export async function importLocalData(jsonString: string): Promise<{ success: boolean; count: number }> {
  try {
    const data: BackupPayload = JSON.parse(jsonString);

    if (!data.tasks || !Array.isArray(data.tasks)) {
      throw new Error('Invalid backup format');
    }

    await db.transaction('rw', db.tasks, async () => {
      for (const task of data.tasks) {
        await db.tasks.put(task); // put() akan overwrite jika ID sama atau add jika baru
      }
    });

    return { success: true, count: data.tasks.length };
  } catch (err) {
    console.error('Failed to import local data:', err);
    return { success: false, count: 0 };
  }
}