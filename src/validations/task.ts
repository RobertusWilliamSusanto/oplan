import { z } from 'zod';

export const createTaskSchema = z.object({
  title: z.string().min(1, 'Judul tugas tidak boleh kosong').max(255, 'Maksimal 255 karakter'),
  category: z.string().min(1, 'Kategori wajib diisi').max(50),
  priority: z.enum(['LOW', 'MED', 'HIGH']),
  durationMins: z.number().int().positive().nullable().optional(),
  dueDate: z.string().optional(), // ISO string date
});

export type CreateTaskInput = z.infer<typeof createTaskSchema>;