import type { LocalTask } from './db';
import type { DexieTaskRepository } from './repositories/dexie-task-repository';

export const SEED_FLAG_KEY = 'oplan_demo_seeded_v1';

function formatRelativeISO(daysOffset: number, timeStr: string): string {
  const date = new Date();
  date.setDate(date.getDate() + daysOffset);
  const [hours, minutes] = timeStr.split(':').map(Number);
  date.setHours(hours, minutes, 0, 0);
  return date.toISOString();
}

export function generateSeedTasks(): LocalTask[] {
  const now = new Date().toISOString();

  return [
    {
      id: crypto.randomUUID(),
      title: 'Revisi bab 3 metodologi penelitian',
      category: 'Akademik',
      priority: 'HIGH',
      durationMins: 90,
      dueDate: formatRelativeISO(0, '14:00'),
      reminderTime: formatRelativeISO(0, '14:00'),
      isCompleted: false,
      createdAt: now,
      updatedAt: now,
      synced: false,
    },
    {
      id: crypto.randomUUID(),
      title: 'Review pull request arsitektur repositori',
      category: 'Proyek',
      priority: 'HIGH',
      durationMins: 45,
      dueDate: formatRelativeISO(0, '17:00'),
      reminderTime: formatRelativeISO(0, '17:00'),
      isCompleted: false,
      createdAt: now,
      updatedAt: now,
      synced: false,
    },
    {
      id: crypto.randomUUID(),
      title: 'Beli kebutuhan dapur mingguan',
      category: 'Pribadi',
      priority: 'MED',
      durationMins: 30,
      dueDate: formatRelativeISO(0, '19:30'),
      reminderTime: formatRelativeISO(0, '19:30'),
      isCompleted: false,
      createdAt: now,
      updatedAt: now,
      synced: false,
    },
    {
      id: crypto.randomUUID(),
      title: 'Sinkronisasi mingguan tim pengembang',
      category: 'Kerja',
      priority: 'HIGH',
      durationMins: 60,
      dueDate: formatRelativeISO(1, '10:00'),
      reminderTime: formatRelativeISO(1, '10:00'),
      isCompleted: false,
      createdAt: now,
      updatedAt: now,
      synced: false,
    },
    {
      id: crypto.randomUUID(),
      title: 'Latihan interval kardio 30 menit',
      category: 'Kesehatan',
      priority: 'LOW',
      durationMins: 30,
      dueDate: formatRelativeISO(1, '16:30'),
      reminderTime: formatRelativeISO(1, '16:30'),
      isCompleted: false,
      createdAt: now,
      updatedAt: now,
      synced: false,
    },
    {
      id: crypto.randomUUID(),
      title: 'Submit draft laporan bulanan',
      category: 'Kerja',
      priority: 'HIGH',
      durationMins: 60,
      dueDate: formatRelativeISO(3, '17:00'),
      reminderTime: formatRelativeISO(3, '17:00'),
      isCompleted: false,
      createdAt: now,
      updatedAt: now,
      synced: false,
    },
    {
      id: crypto.randomUUID(),
      title: 'Bayar tagihan internet dan listrik',
      category: 'Keuangan',
      priority: 'MED',
      durationMins: 15,
      dueDate: formatRelativeISO(5, '12:00'),
      reminderTime: formatRelativeISO(5, '12:00'),
      isCompleted: false,
      createdAt: now,
      updatedAt: now,
      synced: false,
    },
    {
      id: crypto.randomUUID(),
      title: 'Eksplorasi dokumentasi Tailwind CSS v4',
      category: 'Belajar',
      priority: 'LOW',
      durationMins: 45,
      dueDate: formatRelativeISO(7, '20:00'),
      reminderTime: formatRelativeISO(7, '20:00'),
      isCompleted: false,
      createdAt: now,
      updatedAt: now,
      synced: false,
    },
    {
      id: crypto.randomUUID(),
      title: 'Setup workspace dan audit dependensi awal',
      category: 'Proyek',
      priority: 'MED',
      durationMins: 45,
      dueDate: formatRelativeISO(0, '09:00'),
      reminderTime: formatRelativeISO(0, '09:00'),
      isCompleted: true,
      createdAt: now,
      updatedAt: now,
      synced: false,
    },
    {
      id: crypto.randomUUID(),
      title: 'Rangkum catatan materi sistem terdistribusi',
      category: 'Akademik',
      priority: 'LOW',
      durationMins: 60,
      dueDate: formatRelativeISO(-1, '15:00'),
      reminderTime: formatRelativeISO(-1, '15:00'),
      isCompleted: true,
      createdAt: now,
      updatedAt: now,
      synced: false,
    },
  ];
}

let isSeedingInProgress = false;

/**
 * Seeding tugas contoh hanya jika belum pernah di-seed dan database demo kosong.
 * Berjalan dalam transaksi tunggal read-write Dexie dan dilindungi flag localStorage
 * serta mutex in-memory terhadap React StrictMode double effect.
 */
export async function ensureDemoSeeded(repo: DexieTaskRepository): Promise<void> {
  if (typeof window === 'undefined') return;
  if (localStorage.getItem(SEED_FLAG_KEY)) return;
  if (isSeedingInProgress) return;

  isSeedingInProgress = true;
  try {
    const db = repo.getDb();
    await db.transaction('rw', db.tasks, async () => {
      const count = await db.tasks.count();
      if (count === 0 && !localStorage.getItem(SEED_FLAG_KEY)) {
        const seedTasks = generateSeedTasks();
        await db.tasks.bulkAdd(seedTasks);
        localStorage.setItem(SEED_FLAG_KEY, 'true');
      }
    });
  } finally {
    isSeedingInProgress = false;
  }
}

/**
 * Reset data demo: menghapus semua tugas di 'oplan_demo' dan mengisi ulang seed.
 * Hanya menyentuh database demo dan flag localStorage demo.
 */
export async function resetDemoData(repo: DexieTaskRepository): Promise<void> {
  if (typeof window === 'undefined') return;
  const db = repo.getDb();
  await db.transaction('rw', db.tasks, async () => {
    await db.tasks.clear();
    const seedTasks = generateSeedTasks();
    await db.tasks.bulkAdd(seedTasks);
    localStorage.setItem(SEED_FLAG_KEY, 'true');
  });
}
