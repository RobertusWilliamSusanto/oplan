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
    expectedValid: false,
  },
  {
    name: '2. Tasks bukan array',
    input: JSON.stringify({ ...validPayload, tasks: 'string_bukan_array' }),
    expectedValid: false,
  },
  {
    name: '3. Title berupa objek',
    input: JSON.stringify({
      ...validPayload,
      tasks: [{ ...validTask, title: { teks: 'tidak boleh objek' } }],
    }),
    expectedValid: false,
  },
  {
    name: '4. Priority tak dikenal',
    input: JSON.stringify({
      ...validPayload,
      tasks: [{ ...validTask, priority: 'SUPER_URGENT' }],
    }),
    expectedValid: false,
  },
  {
    name: '5. Tanggal ngawur',
    input: JSON.stringify({
      ...validPayload,
      tasks: [{ ...validTask, createdAt: 'tanggal-ngawur-bukan-iso' }],
    }),
    expectedValid: false,
  },
  {
    name: '6. 5001 tugas (melebihi batas 5000)',
    input: JSON.stringify({
      ...validPayload,
      tasks: Array.from({ length: 5001 }, (_, i) => ({ ...validTask, id: `task-${i}` })),
    }),
    expectedValid: false,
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
    expectedValid: false,
  },
  {
    name: '8. Version 2 (hanya version 1 yang didukung)',
    input: JSON.stringify({ ...validPayload, version: 2 }),
    expectedValid: false,
  },
  {
    name: '9. Fixture Valid (harus berhasil)',
    input: JSON.stringify(validPayload),
    expectedValid: true,
  },
  {
    name: '10. Title string kosong',
    input: JSON.stringify({
      ...validPayload,
      tasks: [{ ...validTask, title: '' }],
    }),
    expectedValid: false,
  },
  {
    name: '11. ID bukan string (berupa angka)',
    input: JSON.stringify({
      ...validPayload,
      tasks: [{ ...validTask, id: 12345 }],
    }),
    expectedValid: false,
  },
  {
    name: '12. JSON rusak (parse gagal)',
    input: '{ version: 1, exportedAt: "2026-11-02", tasks: [ invalid json syntax',
    expectedValid: false,
  },
  {
    name: '13. ID duplikat dalam berkas',
    input: JSON.stringify({
      ...validPayload,
      tasks: [
        { ...validTask, id: 'dup-id', title: 'Tugas Pertama' },
        { ...validTask, id: 'dup-id', title: 'Tugas Kedua (Duplikat ID)' },
      ],
    }),
    expectedValid: true, // Skema array meloloskan, Dexie put() akan meng-upsert (menimpa) entri pertama
    note: 'Perilaku: Validator meloloskan skema. Saat transaksi IndexedDB dibuka, operasi put() pada entri kedua akan menimpa entri pertama karena ID sama (upsert/merge).',
  },
];

console.log('=== HASIL PENGUJIAN VALIDATOR CADANGAN (13 KASUS) ===\n');

let allPassed = true;

for (const tc of testCases) {
  const result = validateBackupString(tc.input);
  const pass = tc.expectedValid ? result.success : !result.success;

  if (!pass) allPassed = false;

  console.log(`[${pass ? 'PASS' : 'FAIL'}] ${tc.name}`);
  if (result.success) {
    console.log(`       Hasil: Valid (Tasks: ${result.data.tasks.length}, Version: ${result.data.version})`);
    if (tc.note) {
      console.log(`       Catatan: ${tc.note}`);
    }
  } else {
    console.log(`       Hasil: Ditolak -> "${result.error}"`);
  }
}

console.log(`\nStatus Evaluasi: ${allPassed ? 'SEMUA 13 KASUS LOLOS SESUAI SPESIFIKASI' : 'ADA KASUS YANG GAGAL'}`);
process.exit(allPassed ? 0 : 1);
