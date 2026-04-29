import { useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { Play, Square, RotateCcw, Trash2, TerminalSquare, RefreshCw } from 'lucide-react';
import { Badge, Button, Card, SectionHeader } from '@/components/ui';
import { useAppStore, useCacheStore } from '@/app/store';
import { listContainers, startContainer, stopContainer, restartContainer, removeContainer } from '@/app/api';
import { formatDate, titleCase } from '@/app/utils';
export default function Containers() {
  const search = useAppStore((state) => state.search);
  const selectContainer = useAppStore((state) => state.selectContainer);
  const openConfirm = useAppStore((state) => state.openConfirm);
  const containers = useCacheStore((state) => state.containers);
  const setContainers = useCacheStore((state) => state.setContainers);
  const queryClient = useQueryClient();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['containers'],
    queryFn: listContainers,
    refetchInterval: 3_000,
  });

  useEffect(() => {
    if (data) setContainers(data);
  }, [data, setContainers]);

  const filtered = useMemo(() => {
    const value = search.trim().toLowerCase();
    const source = containers.length ? containers : data ?? [];
    if (!value) return source;
    return source.filter((container) =>
      [container.name, container.image, container.status, container.state, container.id].some((field) =>
        field.toLowerCase().includes(value),
      ),
    );
  }, [search, containers, data]);

  const act = async (label: string, action: () => Promise<void>) => {
    try {
      await action();
      toast.success(label);
      await queryClient.invalidateQueries({ queryKey: ['containers'] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Failed to ${label.toLowerCase()}`);
    }
  };

  const columns = 'grid-cols-[minmax(220px,1.4fr)_minmax(180px,1.2fr)_minmax(140px,1fr)_minmax(180px,1fr)_minmax(140px,1.1fr)_minmax(190px,1fr)]';

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Containers"
        subtitle="Running and stopped containers with live controls."
        children={
          <Button variant="outline" onClick={() => void refetch()}>
            <RefreshCw className="h-4 w-4" />
            Sync
          </Button>
        }
      />
      {error ? (
        <Card className="border-rose-500/20 bg-rose-500/5 p-4 text-sm text-rose-200">
          {error instanceof Error ? error.message : 'Failed to load containers'}
        </Card>
      ) : null}
      <Card className="overflow-hidden border-slate-200">
        <div className={`grid ${columns} gap-0 border-b border-slate-200 px-4 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500`}>
          <div>Name</div>
          <div>Image</div>
          <div>Status</div>
          <div>Ports</div>
          <div>Created</div>
          <div className="text-right">Actions</div>
        </div>
        {isLoading && !filtered.length ? <div className="p-6 text-sm text-slate-500">Loading containers...</div> : null}
        {!isLoading && !filtered.length ? (
          <div className="p-8 text-sm text-slate-500">No containers found.</div>
        ) : null}
        <div className="divide-y divide-slate-200">
          {filtered.map((container) => {
            const stateTone =
              container.state === 'running' ? 'green' : container.state === 'exited' || container.state === 'stopped' ? 'gray' : 'red';
            return (
              <div
                key={container.id}
                role="button"
                tabIndex={0}
                className={`table-row-hover grid w-full ${columns} items-start gap-0 px-4 py-4 text-left`}
                onClick={() => selectContainer(container.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    selectContainer(container.id);
                  }
                }}
              >
                <div className="min-w-0 pr-3 pt-0.5">
                  <div className="truncate font-medium text-slate-900">{container.name}</div>
                  <div className="mt-1 truncate text-xs text-slate-500">{container.id.slice(0, 12)}</div>
                </div>
                <div className="min-w-0 pr-3 pt-0.5 truncate text-slate-700">{container.image}</div>
                <div className="pr-3 pt-0.5">
                  <Badge tone={stateTone}>{titleCase(container.state)}</Badge>
                  <div className="mt-1 text-xs text-slate-500">{container.status}</div>
                </div>
                <div className="min-w-0 pr-3 pt-0.5 text-sm text-slate-700">
                  {container.ports.length
                    ? container.ports
                        .map((port) => `${port.public_port ? `${port.public_port}:` : ''}${port.private_port}/${port.type}`)
                        .join(', ')
                    : '—'}
                </div>
                <div className="pr-3 pt-0.5 text-sm text-slate-700">{formatDate(container.created_at)}</div>
                <div className="flex items-start justify-end gap-2 pt-0.5" onClick={(event) => event.stopPropagation()}>
                  <Button
                    variant="ghost"
                    onClick={() => void act('Container started', () => startContainer(container.id))}
                    title="Start"
                  >
                    <Play className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => void act('Container stopped', () => stopContainer(container.id))}
                    title="Stop"
                  >
                    <Square className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => void act('Container restarted', () => restartContainer(container.id))}
                    title="Restart"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() =>
                      openConfirm({
                        title: `Remove ${container.name}?`,
                        description: 'This deletes the container. Images and volumes are not removed.',
                        confirmLabel: 'Remove',
                        danger: true,
                        onConfirm: async () => act('Container removed', () => removeContainer(container.id)),
                      })
                    }
                    title="Remove"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" onClick={() => selectContainer(container.id)} title="Open details">
                    <TerminalSquare className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
