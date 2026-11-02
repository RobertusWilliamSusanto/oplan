import { z } from 'zod';

export const MAX_BACKUP_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_BACKUP_TASKS = 5000;

const isoDateString = z.string().refine(
  (val) => {
    if (typeof val !== 'string') return false;
    const d = new Date(val);
    return !isNaN(d.getTime()) && /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/.test(val);
  },
  { message: 'Format tanggal harus berupa string ISO 8601 yang valid' }
);

export const taskSchema = z.object({
  id: z.string().min(1, 'ID tugas tidak boleh kosong').max(128, 'ID tugas terlalu panjang'),
  title: z.string().min(1, 'Judul tugas tidak boleh kosong').max(500, 'Judul tugas maksimal 500 karakter'),
  category: z.string().max(100, 'Kategori maksimal 100 karakter'),
  priority: z.enum(['LOW', 'MED', 'HIGH'], {
    message: 'Prioritas harus LOW, MED, atau HIGH',
  }),
  durationMins: z.number().int().nonnegative().max(1440, 'Durasi maksimal 1440 menit').nullable(),
  dueDate: isoDateString.nullable(),
  reminderTime: isoDateString.nullable(),
  isCompleted: z.boolean(),
  createdAt: isoDateString,
  updatedAt: isoDateString,
  synced: z.boolean(),
});

export const backupPayloadSchema = z.object({
  version: z.literal(1, {
    message: 'Versi cadangan harus bernilai 1',
  }),
  exportedAt: isoDateString,
  tasks: z.array(taskSchema, {
    message: 'Daftar tugas harus berupa array',
  }).max(MAX_BACKUP_TASKS, `Jumlah tugas melebihi batas maksimum ${MAX_BACKUP_TASKS}`),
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
