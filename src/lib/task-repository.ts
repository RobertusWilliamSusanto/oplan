import { getTaskRepository } from './app-mode';
import type { LocalTask } from './db';
import type { CreateTaskDTO } from './repositories/types';
import { DexieTaskRepository } from './repositories/dexie-task-repository';

export { DexieTaskRepository };

export async function getLocalTasks(): Promise<LocalTask[]> {
  return await getTaskRepository().getAllTasks();
}

export async function addLocalTask(taskData: CreateTaskDTO): Promise<string> {
  return await getTaskRepository().addTask(taskData);
}

export async function toggleLocalTaskCompletion(id: string, isCompleted: boolean): Promise<void> {
  await getTaskRepository().toggleTaskCompletion(id, isCompleted);
}

export async function deleteLocalTask(id: string): Promise<void> {
  await getTaskRepository().deleteTask(id);
}
