import { db, type LocalTask } from './db';

export async function getLocalTasks(): Promise<LocalTask[]> {
  return await db.tasks.orderBy('createdAt').reverse().toArray();
}

export async function addLocalTask(taskData: Omit<LocalTask, 'id' | 'createdAt' | 'updatedAt' | 'synced'>): Promise<string> {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  
  const newTask: LocalTask = {
    ...taskData,
    id,
    createdAt: now,
    updatedAt: now,
    synced: false,
  };

  await db.tasks.add(newTask);
  return id;
}

export async function toggleLocalTaskCompletion(id: string, isCompleted: boolean): Promise<void> {
  await db.tasks.update(id, {
    isCompleted,
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteLocalTask(id: string): Promise<void> {
  await db.tasks.delete(id);
}