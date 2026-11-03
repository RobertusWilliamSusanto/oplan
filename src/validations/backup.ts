import { z } from 'zod';

export const MAX_BACKUP_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_BACKUP_TASKS = 5000;

const isoDateString = z.string({ error: 'Format tanggal harus berupa teks' }).refine(
  (val) => {
    if (typeof val !== 'string') return false;
    const d = new Date(val);
    return !isNaN(d.getTime()) && /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/.test(val);
  },
  { error: 'Format tanggal harus berupa string ISO 8601 yang valid' }
);

export const taskSchema = z.object({
  id: z.string({ error: 'ID tugas harus berupa teks' })
    .min(1, { error: 'ID tugas tidak boleh kosong' })
    .max(128, { error: 'ID tugas maksimal 128 karakter' }),
  title: z.string({ error: 'Judul tugas harus berupa teks' })
    .min(1, { error: 'Judul tugas tidak boleh kosong' })
    .max(500, { error: 'Judul tugas maksimal 500 karakter' }),
  category: z.string({ error: 'Kategori harus berupa teks' })
    .max(100, { error: 'Kategori maksimal 100 karakter' }),
  priority: z.enum(['LOW', 'MED', 'HIGH'], {
    error: 'Prioritas harus bernilai LOW, MED, atau HIGH',
  }),
  durationMins: z.number({ error: 'Durasi harus berupa angka' })
    .int({ error: 'Durasi harus berupa bilangan bulat' })
    .nonnegative({ error: 'Durasi tidak boleh bernilai negatif' })
    .max(1440, { error: 'Durasi maksimal 1440 menit' })
    .nullable(),
  dueDate: isoDateString.nullable(),
  reminderTime: isoDateString.nullable(),
  isCompleted: z.boolean({ error: 'Status selesai harus berupa nilai boolean (true/false)' }),
  createdAt: isoDateString,
  updatedAt: isoDateString,
  synced: z.boolean({ error: 'Status sinkronisasi harus berupa nilai boolean (true/false)' }),
});

export const backupPayloadSchema = z.object({
  version: z.literal(1, {
    error: 'Versi cadangan harus bernilai 1',
  }),
  exportedAt: isoDateString,
  tasks: z.array(taskSchema, {
    error: 'Daftar tugas harus berupa array',
  }).max(MAX_BACKUP_TASKS, { error: `Jumlah tugas melebihi batas maksimum ${MAX_BACKUP_TASKS}` }),
}).superRefine((data, ctx) => {
  const seenIds = new Set<string>();
  for (let i = 0; i < data.tasks.length; i++) {
    const id = data.tasks[i].id;
    if (seenIds.has(id)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Ditemukan ID tugas duplikat di dalam berkas cadangan',
        path: ['tasks', i, 'id'],
      });
      return;
    }
    seenIds.add(id);
  }
});

export type ValidatedBackupPayload = z.infer<typeof backupPayloadSchema>;

export type ValidationResult =
  | { success: true; data: ValidatedBackupPayload }
  | { success: false; error: string };

/**
 * Validasi string JSON data cadangan sebelum diurai ke database.
 * Memeriksa batas ukuran byte file sebelum parsing JSON.
 */
export function validateBackupString(jsonString: string): ValidationResult {
  if (typeof jsonString !== 'string') {
    return { success: false, error: 'Data cadangan harus berupa teks JSON' };
  }

  // Cek ukuran sebelum parsing (2 MB)
  const byteLength = typeof Buffer !== 'undefined'
    ? Buffer.byteLength(jsonString, 'utf8')
    : new TextEncoder().encode(jsonString).length;

  if (byteLength > MAX_BACKUP_SIZE_BYTES) {
    return {
      success: false,
      error: 'Ukuran berkas cadangan melebihi batas maksimum 2 MB',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonString);
  } catch {
    return {
      success: false,
      error: 'Format JSON berkas cadangan rusak atau tidak valid',
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      success: false,
      error: 'Struktur cadangan harus berupa objek JSON',
    };
  }

  const result = backupPayloadSchema.safeParse(parsed);
  if (!result.success) {
    const firstIssue = result.error.issues[0];
    const pathStr = firstIssue.path.length > 0 ? ` pada '${firstIssue.path.join('.')}'` : '';
    return {
      success: false,
      error: `Validasi cadangan gagal${pathStr}: ${firstIssue.message}`,
    };
  }

  return { success: true, data: result.data as ValidatedBackupPayload };
}
