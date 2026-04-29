import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { Card, SectionHeader, Badge, Button } from '@/components/ui';
import { dockerHealth, pruneDocker } from '@/app/api';
import { useAppStore } from '@/app/store';

export default function Settings() {
  const openConfirm = useAppStore((state) => state.openConfirm);
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: ['docker-health'],
    queryFn: dockerHealth,
    refetchInterval: 5_000,
  });

  const runPrune = async (kind: 'all' | 'containers' | 'images' | 'volumes' | 'networks') => {
    try {
      const result = await pruneDocker(kind);
      toast.success('Prune complete');
      await queryClient.invalidateQueries();
      return result;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to prune resources');
      throw error;
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader title="Settings" subtitle="Local Docker access and app behavior." />
      <Card className="space-y-4 border-slate-200 p-6">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <div className="font-medium text-slate-900">Docker connection</div>
            <div className="mt-1 text-sm text-slate-500">Uses the Unix socket at /var/run/docker.sock. No TCP exposure.</div>
          </div>
          {data?.ok ? <Badge tone="green">Connected</Badge> : <Badge tone="red">Disconnected</Badge>}
        </div>
        <div className="grid gap-3 text-sm text-slate-600">
          <div>Group access required: add your user to `docker` and sign out/in.</div>
          <div>Secrets are masked in inspect views using key patterns like PASSWORD, TOKEN, SECRET, API_KEY, and KEY.</div>
          <div>Destructive actions always ask for confirmation in the UI before they run.</div>
        </div>
      </Card>
      <Card className="space-y-4 border-slate-200 p-6">
        <div>
          <div className="font-medium text-slate-900">Prune unused resources</div>
          <div className="mt-1 text-sm text-slate-500">Use carefully. This removes unused Docker data from the local engine.</div>
        </div>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['all', 'Prune All'],
              ['containers', 'Prune Containers'],
              ['images', 'Prune Images'],
              ['volumes', 'Prune Volumes'],
              ['networks', 'Prune Networks'],
            ] as const
          ).map(([kind, label]) => (
            <Button
              key={kind}
              variant="outline"
              onClick={() =>
                openConfirm({
                  title: label,
                  description: 'This action deletes unused local Docker resources and cannot be undone.',
                  confirmLabel: 'Prune',
                  danger: true,
                  onConfirm: async () => {
                    await runPrune(kind);
                  },
                })
              }
            >
              {label}
            </Button>
          ))}
        </div>
      </Card>
    </div>
  );
}
