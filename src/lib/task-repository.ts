import { DexieTaskRepository, defaultTaskRepository } from './repositories/dexie-task-repository';
import type { LocalTask } from './db';
import type { CreateTaskDTO } from './repositories/types';

export { DexieTaskRepository, defaultTaskRepository };

export async function getLocalTasks(): Promise<LocalTask[]> {
  return await defaultTaskRepository.getAllTasks();
}

export async function addLocalTask(taskData: CreateTaskDTO): Promise<string> {
  return await defaultTaskRepository.addTask(taskData);
}

export async function toggleLocalTaskCompletion(id: string, isCompleted: boolean): Promise<void> {
  await defaultTaskRepository.toggleTaskCompletion(id, isCompleted);
}

export async function deleteLocalTask(id: string): Promise<void> {
  await defaultTaskRepository.deleteTask(id);
}
