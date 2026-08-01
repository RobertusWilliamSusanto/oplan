import { AppShell } from '@/components/layout/AppShell';
import { LocalTaskList } from '@/components/today/LocalTaskList';

export default function TodayPage() {
  return (
    <AppShell>
      <div className="flex-1 px-margin-mobile md:px-margin-desktop py-lg max-w-max-width-content w-full mx-auto pb-24 md:pb-lg">
        <div className="mb-lg">
          <h2 className="font-headline-lg text-on-surface mb-xs">Today's Focus</h2>
          <p className="font-body-md text-on-surface-variant">Local-First High-Performance Workspace</p>
        </div>

        <LocalTaskList />
      </div>
    </AppShell>
  );
}