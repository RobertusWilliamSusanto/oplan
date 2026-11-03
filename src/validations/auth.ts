import { z } from 'zod';

export const loginSchema = z.object({
  password: z.string().min(1, 'Password tidak boleh kosong').max(256, 'Maksimal 256 karakter'),
});

export type LoginInput = z.infer<typeof loginSchema>;
