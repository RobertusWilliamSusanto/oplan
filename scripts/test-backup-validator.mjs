import { validateBackupString } from '../src/validations/backup.ts';

const validTask = {
  id: 'task-1',
  title: 'Tugas Contoh Valid',
  category: 'Belajar',
  priority: 'HIGH',
  durationMins: 45,
  dueDate: '2026-11-02T14:00:00.000Z',
  reminderTime: '2026-11-02T13:30:00.000Z',
  isCompleted: false,
  createdAt: '2026-11-02T10:00:00.000Z',
  updatedAt: '2026-11-02T10:00:00.000Z',
  synced: true,
};

const validPayload = {
  version: 1,
  exportedAt: '2026-11-02T10:00:00.000Z',
  tasks: [validTask],
};

const testCases = [
  {
    name: '1. Bukan objek (string biasa)',
    input: '"ini bukan objek JSON yang valid"',
  },
  {
    name: '2. Tasks bukan array',
    input: JSON.stringify({ ...validPayload, tasks: 'string_bukan_array' }),
  },
  {
    name: '3. Title berupa objek',
    input: JSON.stringify({
      ...validPayload,
      tasks: [{ ...validTask, title: { teks: 'tidak boleh objek' } }],
    }),
  },
  {
    name: '4. Priority tak dikenal',
    input: JSON.stringify({
      ...validPayload,
      tasks: [{ ...validTask, priority: 'SUPER_URGENT' }],
    }),
  },
  {
    name: '5. Tanggal ngawur',
    input: JSON.stringify({
      ...validPayload,
      tasks: [{ ...validTask, createdAt: 'tanggal-ngawur-bukan-iso' }],
    }),
  },
  {
    name: '6. 5001 tugas (melebihi batas 5000)',
    input: JSON.stringify({
      ...validPayload,
      tasks: Array.from({ length: 5001 }, (_, i) => ({ ...validTask, id: `task-${i}` })),
    }),
  },
  {
    name: '7. File 3 MB (melebihi batas 2 MB)',
    input: JSON.stringify({
      ...validPayload,
      tasks: [
        {
          ...validTask,
          title: 'x'.repeat(3 * 1024 * 1024),
        },
      ],
    }),
  },
  {
    name: '8. Version 2 (hanya version 1 yang didukung)',
    input: JSON.stringify({ ...validPayload, version: 2 }),
  },
  {
    name: '9. Fixture Valid (harus berhasil)',
    input: JSON.stringify(validPayload),
  },
];

console.log('=== HASIL PENGUJIAN VALIDATOR CADANGAN ===\n');

let allPassed = true;

for (const tc of testCases) {
  const result = validateBackupString(tc.input);
  const isExpectedValid = tc.name.includes('Valid');
  const pass = isExpectedValid ? result.success : !result.success;

  if (!pass) allPassed = false;

  console.log(`[${pass ? 'PASS' : 'FAIL'}] ${tc.name}`);
  if (result.success) {
    console.log(`       Hasil: Valid (Tasks: ${result.data.tasks.length}, Version: ${result.data.version})`);
  } else {
    console.log(`       Hasil: Ditolak -> "${result.error}"`);
  }
}

console.log(`\nStatus Evaluasi: ${allPassed ? 'SEMUA 9 KASUS LOLOS SESUAI SPESIFIKASI' : 'ADA KASUS YANG GAGAL'}`);
process.exit(allPassed ? 0 : 1);
