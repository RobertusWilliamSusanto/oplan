import type { LocalTask } from '@/lib/db';

export type CreateTaskDTO = Omit<LocalTask, 'id' | 'createdAt' | 'updatedAt' | 'synced'>;

export interface ITaskRepository {
  getAllTasks(): Promise<LocalTask[]>;
  addTask(taskData: CreateTaskDTO): Promise<string>;
  updateTask(id: string, updates: Partial<LocalTask>): Promise<void>;
  toggleTaskCompletion(id: string, isCompleted: boolean): Promise<void>;
  deleteTask(id: string): Promise<void>;
  exportBackup(): Promise<string>;
  importBackup(jsonString: string): Promise<{ success: boolean; count: number; error?: string }>;
}
