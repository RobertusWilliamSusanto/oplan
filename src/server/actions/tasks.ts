"use server";

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/server/auth';
import { createTaskSchema, CreateTaskInput } from '@/validations/task';

export async function toggleTaskCompletion(taskId: string, isCompleted: boolean) {
  const session = await getSession();
  if (!session) throw new Error('Unauthorized');

  await prisma.task.update({
    where: { id: taskId, userId: session.userId },
    data: { isCompleted },
  });

  revalidatePath('/today');
  revalidatePath('/dashboard');
}

export async function createNewTask(input: CreateTaskInput) {
  const session = await getSession();
  if (!session) throw new Error('Unauthorized');

  const validated = createTaskSchema.parse(input);

  const newTask = await prisma.task.create({
    data: {
      title: validated.title,
      category: validated.category,
      priority: validated.priority,
      durationMins: validated.durationMins || null,
      dueDate: validated.dueDate ? new Date(validated.dueDate) : new Date(),
      userId: session.userId,
    },
  });

  revalidatePath('/today');
  revalidatePath('/dashboard');
  return newTask;
}