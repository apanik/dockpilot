import { useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { Trash2, RefreshCw, X } from 'lucide-react';
import { Badge, Button, Card, SectionHeader } from '@/components/ui';
import { useAppStore, useCacheStore } from '@/app/store';
import { inspectVolume, listVolumes, removeVolume } from '@/app/api';
import JsonView from '@/components/JsonView';

export default function Volumes() {
  const search = useAppStore((state) => state.search);
  const openConfirm = useAppStore((state) => state.openConfirm);
  const selectedVolumeName = useAppStore((state) => state.selectedVolumeName);
  const selectVolume = useAppStore((state) => state.selectVolume);
  const volumes = useCacheStore((state) => state.volumes);
  const setVolumes = useCacheStore((state) => state.setVolumes);
  const queryClient = useQueryClient();

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['volumes'],
    queryFn: listVolumes,
    refetchInterval: 10_000,
  });

  useEffect(() => {
    if (data) setVolumes(data);
  }, [data, setVolumes]);

  const filtered = useMemo(() => {
    const value = search.trim().toLowerCase();
    const source = volumes.length ? volumes : data ?? [];
    if (!value) return source;
    return source.filter((volume) => [volume.name, volume.driver, volume.mountpoint].some((entry) => entry?.toLowerCase().includes(value)));
  }, [search, volumes, data]);

  const selectedQuery = useQuery({
    queryKey: ['volume-inspect', selectedVolumeName],
    queryFn: () => (selectedVolumeName ? inspectVolume(selectedVolumeName) : Promise.resolve({})),
    enabled: Boolean(selectedVolumeName),
  });

  const onRemove = async (name: string) => {
    try {
      await removeVolume(name);
      toast.success('Volume removed');
      await queryClient.invalidateQueries({ queryKey: ['volumes'] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to remove volume');
    }
  };

  const columns = 'grid-cols-[minmax(220px,1.2fr)_minmax(140px,1fr)_minmax(260px,1.6fr)_minmax(120px,0.7fr)]';

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Volumes"
        subtitle="List and remove Docker volumes."
        children={
          <Button variant="outline" onClick={() => void refetch()}>
            <RefreshCw className="h-4 w-4" />
            Sync
          </Button>
        }
      />
      <Card className="overflow-hidden border-slate-200">
        <div className={`grid ${columns} gap-0 border-b border-slate-200 px-4 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500`}>
          <div>Name</div>
          <div>Driver</div>
          <div>Mountpoint</div>
          <div className="text-right">Actions</div>
        </div>
        {isLoading && !filtered.length ? <div className="p-6 text-sm text-slate-500">Loading volumes...</div> : null}
        {!isLoading && !filtered.length ? <div className="p-8 text-sm text-slate-500">No volumes found.</div> : null}
        <div className="divide-y divide-slate-200">
          {filtered.map((volume) => (
            <div
              key={volume.name}
              role="button"
              tabIndex={0}
              className={`table-row-hover grid w-full ${columns} items-start gap-0 px-4 py-4 text-left`}
              onClick={() => selectVolume(volume.name)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  selectVolume(volume.name);
                }
              }}
            >
              <div className="min-w-0 pr-3 pt-0.5 font-medium text-slate-900">{volume.name}</div>
              <div className="min-w-0 pr-3 pt-0.5 text-sm text-slate-700">{volume.driver}</div>
              <div className="min-w-0 pr-3 pt-0.5 truncate text-sm text-slate-700">{volume.mountpoint}</div>
              <div className="flex justify-end pt-0.5" onClick={(event) => event.stopPropagation()}>
                <Button
                  variant="ghost"
                  onClick={() =>
                    openConfirm({
                      title: `Remove volume ${volume.name}?`,
                      description: 'This deletes the volume and its data permanently.',
                      confirmLabel: 'Remove',
                      danger: true,
                      onConfirm: async () => onRemove(volume.name),
                    })
                  }
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>
      {selectedVolumeName ? (
        <div className="fixed inset-0 z-40 bg-black/50">
          <div className="absolute right-0 top-0 flex h-full w-full max-w-3xl flex-col border-l border-slate-200 bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
              <div>
                <div className="text-xs uppercase tracking-[0.24em] text-slate-500">Volume details</div>
                <div className="mt-1 text-xl font-semibold text-slate-900">{selectedVolumeName}</div>
              </div>
              <Button variant="ghost" onClick={() => selectVolume(undefined)}>
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="min-h-0 flex-1 overflow-auto p-5">
              <JsonView json={JSON.stringify(selectedQuery.data ?? {}, null, 2)} />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
