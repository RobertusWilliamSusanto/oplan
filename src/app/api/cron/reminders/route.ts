import { NextResponse } from 'next/server';
import webpush from 'web-push';
import { prisma } from '@/lib/prisma';

webpush.setVapidDetails(
  process.env.VAPID_SUBJECT || 'mailto:obet@oplan.local',
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
  process.env.VAPID_PRIVATE_KEY!
);

export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return new NextResponse('Unauthorized', { status: 401 });
  }

  const now = new Date();
  
  const pendingReminders = await prisma.task.findMany({
    where: {
      isCompleted: false,
      reminderTime: {
        lte: now,
      },
    },
    select: {
      id: true,
      title: true,
      category: true,
      userId: true,
    },
    take: 20,
  });

  if (pendingReminders.length === 0) {
    return NextResponse.json({ processed: 0 });
  }

  const notifications = pendingReminders.map(async (task) => {
    const sessions = await prisma.session.findMany({
      where: { userId: task.userId },
      select: { userAgent: true },
    });

    const payload = JSON.stringify({
      title: `OPlan: ${task.category}`,
      body: task.title,
      taskId: task.id,
      url: '/today',
    });

    // Kirim push notification jika session tersimpan
    for (const session of sessions) {
      if (session.userAgent) {
        try {
          const pushSubscription = JSON.parse(session.userAgent);
          await webpush.sendNotification(pushSubscription, payload);
        } catch {
          // Abaikan token yang kadaluarsa
        }
      }
    }

    await prisma.task.update({
      where: { id: task.id },
      data: { reminderTime: null },
    });
  });

  await Promise.all(notifications);

  return NextResponse.json({ processed: pendingReminders.length });
}