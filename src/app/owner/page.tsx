import { TasksApp } from '@/components/TasksApp';
import { cookies } from 'next/headers';
import { logoutAction } from '@/server/actions/auth';

export const dynamic = 'force-dynamic';

export default async function OwnerPage() {
  // Akses cookies() menandai rute ini sebagai dinamis (ƒ)
  await cookies();
  return <TasksApp mode="real" logoutAction={logoutAction} />;
}
