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

  constructor(dbName = 'OPlanDatabase') {
    super(dbName);
    
    // Schema IndexedDB dengan Indeks Performa Tinggi (persis dan tidak diubah)
    this.version(1).stores({
      tasks: 'id, category, priority, isCompleted, dueDate, reminderTime, synced, createdAt',
      studyPlans: 'id, subject, targetDate',
      settings: 'key',
    });
  }
}

const instances = new Map<string, OPlanDatabase>();

/**
 * Pembuatan instans database lazy dan memoized per nama database.
 * Tidak ada instans yang dibuat sebelum fungsi ini dipanggil dengan nama terkait.
 */
export function getDatabase(dbName = 'OPlanDatabase'): OPlanDatabase {
  let instance = instances.get(dbName);
  if (!instance) {
    instance = new OPlanDatabase(dbName);
    instances.set(dbName, instance);
  }
  return instance;
}

/**
 * Lazy proxy untuk backward compatibility agar tidak memicu instantiasi saat modul di-import.
 */
export const db = new Proxy({} as OPlanDatabase, {
  get(_target, prop, receiver) {
    return Reflect.get(getDatabase('OPlanDatabase'), prop, receiver);
  },
});
