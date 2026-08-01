'use server';

import { revalidatePath } from 'next/cache';

/**
 * Server Action untuk mengubah status kelengkapan task (completed / pending).
 * Sesuaikan logika internal dengan DB (Prisma/Drizzle/Supabase) yang Anda gunakan.
 */
export async function toggleTaskCompletion(taskId: string, isCompleted: boolean) {
  try {
    // TODO: Masukkan logika update ke Database Anda di sini
    // Contoh jika menggunakan Prisma:
    // await db.task.update({ where: { id: taskId }, data: { isCompleted } });

    console.log(`[Server Action] Task ${taskId} status updated to: ${isCompleted}`);

    // Revalidate halaman tempat komponen ini digunakan agar data ter-refresh
    revalidatePath('/today'); 

    return { success: true, isCompleted };
  } catch (error) {
    console.error('Failed to toggle task completion:', error);
    return { success: false, error: 'Failed to update task' };
  }
}