import { TasksApp } from '@/components/TasksApp';
import { getSession } from '@/server/auth';
import { logoutAction } from '@/server/actions/auth';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function OwnerPage() {
  const session = await getSession();
  if (!session) {
    redirect('/login');
  }

  return <TasksApp mode="real" logoutAction={logoutAction} />;
}
