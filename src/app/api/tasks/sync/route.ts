import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/server/auth';

interface PendingOperation {
  action: 'CREATE' | 'UPDATE' | 'DELETE';
  payload: {
    id: string;
    title?: string;
    category?: string;
    priority?: 'LOW' | 'MED' | 'HIGH';
    durationMins?: number | null;
    isCompleted?: boolean;
    [key: string]: unknown;
  };
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return new NextResponse('Unauthorized', { status: 401 });

  try {
    const body = await request.json();
    const { pendingOperations } = body as { pendingOperations: PendingOperation[] };

    if (!Array.isArray(pendingOperations) || pendingOperations.length === 0) {
      return NextResponse.json({ success: true, processed: 0 });
    }

    await prisma.$transaction(
      pendingOperations.map((op: PendingOperation) => {
        if (op.action === 'CREATE') {
          return prisma.task.create({
            data: {
              id: op.payload.id,
              title: (op.payload.title as string) || 'Untitled Task',
              category: (op.payload.category as string) || 'General',
              priority: op.payload.priority || 'MED',
              durationMins: op.payload.durationMins || null,
              userId: session.userId,
            }
          });
        }
        if (op.action === 'UPDATE') {
          return prisma.task.update({
            where: { id: op.payload.id, userId: session.userId },
            data: {
              ...(op.payload.title && { title: op.payload.title as string }),
              ...(op.payload.category && { category: op.payload.category as string }),
              ...(op.payload.priority && { priority: op.payload.priority }),
              ...(op.payload.isCompleted !== undefined && { isCompleted: op.payload.isCompleted as boolean }),
            },
          });
        }
        return prisma.task.delete({
          where: { id: op.payload.id, userId: session.userId }
        });
      })
    );

    return NextResponse.json({ success: true, processed: pendingOperations.length });
  } catch {
    return NextResponse.json({ error: 'Gagal melakukan sinkronisasi data' }, { status: 500 });
  }
}