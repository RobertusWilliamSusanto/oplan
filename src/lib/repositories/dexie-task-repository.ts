import { getDatabase, type LocalTask, type OPlanDatabase } from '@/lib/db';
import { exportLocalData, importLocalData } from '@/lib/data-migration';
import type { ITaskRepository, CreateTaskDTO } from './types';

export class DexieTaskRepository implements ITaskRepository {
  readonly dbName: string;

  constructor(dbName = 'OPlanDatabase') {
    this.dbName = dbName;
  }

  getDb(): OPlanDatabase {
    return getDatabase(this.dbName);
  }

  async getAllTasks(): Promise<LocalTask[]> {
    return await this.getDb().tasks.toArray();
  }

  async addTask(taskData: CreateTaskDTO): Promise<string> {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    const newTask: LocalTask = {
      ...taskData,
      id,
      createdAt: now,
      updatedAt: now,
      synced: false,
    };

    await this.getDb().tasks.add(newTask);
    return id;
  }

  async updateTask(id: string, updates: Partial<LocalTask>): Promise<void> {
    await this.getDb().tasks.update(id, {
      ...updates,
      updatedAt: new Date().toISOString(),
    });
  }

  async toggleTaskCompletion(id: string, isCompleted: boolean): Promise<void> {
    await this.getDb().tasks.update(id, {
      isCompleted,
      updatedAt: new Date().toISOString(),
    });
  }

  async deleteTask(id: string): Promise<void> {
    await this.getDb().tasks.delete(id);
  }

  async exportBackup(): Promise<string> {
    return await exportLocalData(this.getDb());
  }

  async importBackup(jsonString: string): Promise<{ success: boolean; count: number }> {
    return await importLocalData(jsonString, this.getDb());
  }
}

export const defaultTaskRepository = new DexieTaskRepository('OPlanDatabase');
