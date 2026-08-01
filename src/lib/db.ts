import Dexie, { type Table } from 'dexie';

export interface LocalTask {
  id: string;
  title: string;
  category: string;
  priority: 'LOW' | 'MED' | 'HIGH';
  durationMins: number | null;
  dueDate: string | null; // ISO string
  reminderTime: string | null; // ISO string
  isCompleted: boolean;
  createdAt: string; // ISO string
  updatedAt: string; // ISO string
  synced: boolean;   // Status sinkronisasi ke cloud
}

export interface LocalStudyPlan {
  id: string;
  subject: string;
  topic: string;
  progressPct: number;
  targetDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LocalUserSetting {
  key: string;
  value: string;
}

export class OPlanDatabase extends Dexie {
  tasks!: Table<LocalTask>;
  studyPlans!: Table<LocalStudyPlan>;
  settings!: Table<LocalUserSetting>;

  constructor() {
    super('OPlanDatabase');
    
    // Schema IndexedDB dengan Indeks Performa Tinggi
    this.version(1).stores({
      tasks: 'id, category, priority, isCompleted, dueDate, reminderTime, synced, createdAt',
      studyPlans: 'id, subject, targetDate',
      settings: 'key',
    });
  }
}

export const db = new OPlanDatabase();