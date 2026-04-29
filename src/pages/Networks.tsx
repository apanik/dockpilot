import { useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { Trash2, RefreshCw, X } from 'lucide-react';
import { Badge, Button, Card, SectionHeader } from '@/components/ui';
import { useAppStore, useCacheStore } from '@/app/store';
import { inspectNetwork, listNetworks, removeNetwork } from '@/app/api';
import JsonView from '@/components/JsonView';

export default function Networks() {
  const search = useAppStore((state) => state.search);
  const openConfirm = useAppStore((state) => state.openConfirm);
  const selectedNetworkId = useAppStore((state) => state.selectedNetworkId);
  const selectNetwork = useAppStore((state) => state.selectNetwork);
  const networks = useCacheStore((state) => state.networks);
  const setNetworks = useCacheStore((state) => state.setNetworks);
  const queryClient = useQueryClient();

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['networks'],
    queryFn: listNetworks,
    refetchInterval: 10_000,
  });

  useEffect(() => {
    if (data) setNetworks(data);
  }, [data, setNetworks]);

  const filtered = useMemo(() => {
    const value = search.trim().toLowerCase();
    const source = networks.length ? networks : data ?? [];
    if (!value) return source;
    return source.filter((network) => [network.name, network.driver, network.scope, network.id].some((entry) => entry.toLowerCase().includes(value)));
  }, [search, networks, data]);

  const selectedQuery = useQuery({
    queryKey: ['network-inspect', selectedNetworkId],
    queryFn: () => (selectedNetworkId ? inspectNetwork(selectedNetworkId) : Promise.resolve({})),
    enabled: Boolean(selectedNetworkId),
  });

  const onRemove = async (id: string) => {
    try {
      await removeNetwork(id);
      toast.success('Network removed');
      await queryClient.invalidateQueries({ queryKey: ['networks'] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to remove network');
    }
  };

  const columns = 'grid-cols-[minmax(220px,1.2fr)_minmax(140px,1fr)_minmax(120px,0.8fr)_minmax(120px,0.8fr)_minmax(120px,0.7fr)]';

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Networks"
        subtitle="Inspect and remove Docker networks."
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
          <div>Scope</div>
          <div>Internal</div>
          <div className="text-right">Actions</div>
        </div>
        {isLoading && !filtered.length ? <div className="p-6 text-sm text-slate-500">Loading networks...</div> : null}
        {!isLoading && !filtered.length ? <div className="p-8 text-sm text-slate-500">No networks found.</div> : null}
        <div className="divide-y divide-slate-200">
          {filtered.map((network) => (
            <div
              key={network.id}
              role="button"
              tabIndex={0}
              className={`table-row-hover grid w-full ${columns} items-start gap-0 px-4 py-4 text-left`}
              onClick={() => selectNetwork(network.id)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  selectNetwork(network.id);
                }
              }}
            >
              <div className="min-w-0 pr-3 pt-0.5 font-medium text-slate-900">{network.name}</div>
              <div className="min-w-0 pr-3 pt-0.5 text-sm text-slate-700">{network.driver}</div>
              <div className="min-w-0 pr-3 pt-0.5 text-sm text-slate-700">{network.scope}</div>
              <div className="pt-0.5">{network.internal ? <Badge tone="amber">Yes</Badge> : <Badge tone="muted">No</Badge>}</div>
              <div className="flex justify-end pt-0.5" onClick={(event) => event.stopPropagation()}>
                <Button
                  variant="ghost"
                  onClick={() =>
                    openConfirm({
                      title: `Remove network ${network.name}?`,
                      description: 'This detaches containers and removes the local Docker network.',
                      confirmLabel: 'Remove',
                      danger: true,
                      onConfirm: async () => onRemove(network.id),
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
      {selectedNetworkId ? (
        <div className="fixed inset-0 z-40 bg-black/50">
          <div className="absolute right-0 top-0 flex h-full w-full max-w-3xl flex-col border-l border-slate-200 bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
              <div>
                <div className="text-xs uppercase tracking-[0.24em] text-slate-500">Network details</div>
                <div className="mt-1 text-xl font-semibold text-slate-900">{selectedNetworkId}</div>
              </div>
              <Button variant="ghost" onClick={() => selectNetwork(undefined)}>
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
