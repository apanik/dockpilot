import { Card } from '@/components/ui';

export default function Compose() {
  return (
    <Card className="border-slate-200 p-6">
      <div className="text-lg font-semibold text-slate-900">Compose Projects</div>
      <div className="mt-2 text-sm text-slate-500">
        Compose project view is planned for the next iteration. This MVP focuses on containers, images, logs, stats,
        and exec.
      </div>
    </Card>
  );
}
