import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { listen } from '@tauri-apps/api/event';
import { Code2, Logs, Activity, TerminalSquare, X } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { Badge, Button, Card, TabButton } from '@/components/ui';
import { useAppStore } from '@/app/store';
import { inspectContainer, getContainerStats, startContainerLogs, stopContainerLogs } from '@/app/api';
import { formatBytes, formatPercent, formatDate, safeJsonStringify } from '@/app/utils';
import JsonView from '@/components/JsonView';
import TerminalPanel from '@/components/TerminalPanel';
import { LineChart, Line, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

type LogEvent = { data: string };

export default function ContainerDetails() {
  const containerId = useAppStore((state) => state.selectedContainerId);
  const selectContainer = useAppStore((state) => state.selectContainer);
  const [tab, setTab] = useState<'overview' | 'logs' | 'stats' | 'inspect' | 'terminal'>('overview');
  const [logs, setLogs] = useState<string>('');
  const [logStreamId, setLogStreamId] = useState<string | null>(null);
  const logStreamIdRef = useRef<string | null>(null);
  const [statsHistory, setStatsHistory] = useState<Array<{ time: string; cpu: number; memory: number }>>([]);

  const containerQuery = useQuery({
    queryKey: ['container-inspect', containerId],
    queryFn: () => (containerId ? inspectContainer(containerId) : Promise.resolve({})),
    enabled: Boolean(containerId),
  });

  const statsQuery = useQuery({
    queryKey: ['container-stats', containerId],
    queryFn: () => (containerId ? getContainerStats(containerId) : Promise.resolve(null)),
    enabled: Boolean(containerId && tab === 'stats'),
    refetchInterval: tab === 'stats' ? 2_000 : false,
  });

  useEffect(() => {
    if (!containerId || tab !== 'logs') return;
    let cleanup: (() => void) | undefined;
    let active = true;
    let disposed = false;
    setLogs('');
    setLogStreamId(null);
    logStreamIdRef.current = null;
    void (async () => {
      try {
        const streamId = await startContainerLogs(containerId);
        if (!active) {
          void stopContainerLogs(streamId);
          return;
        }
        logStreamIdRef.current = streamId;
        setLogStreamId(streamId);
        const eventName = `dockpilot://logs/${streamId}`;
        const unlisten = await listen<LogEvent>(eventName, (event) => {
          setLogs((current) => current + event.payload.data);
        });
        if (disposed) {
          unlisten();
          void stopContainerLogs(streamId);
          return;
        }
        cleanup = () => {
          unlisten();
        };
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Failed to stream logs');
      }
    })();
    return () => {
      active = false;
      disposed = true;
      cleanup?.();
      if (logStreamIdRef.current) {
        void stopContainerLogs(logStreamIdRef.current);
      }
    };
  }, [containerId, tab]);

  useEffect(() => {
    const stats = statsQuery.data;
    if (!stats) return;
    setStatsHistory((current) => {
      const next = [
        ...current,
        {
          time: new Date(stats.timestamp).toLocaleTimeString(),
          cpu: stats.cpu_percent,
          memory: stats.memory_percent,
        },
      ];
      return next.slice(-30);
    });
  }, [statsQuery.data]);

  const inspectJson = useMemo(() => safeJsonStringify(containerQuery.data ?? {}), [containerQuery.data]);

  if (!containerId) return null;

  const container = containerQuery.data as Record<string, any> | undefined;
  const name = container?.Name?.replace(/^\//, '') ?? containerId.slice(0, 12);
  const state = container?.State?.Status ?? 'unknown';
  const isRunning = state === 'running';

  return (
    <div className="fixed inset-0 z-40 bg-black/50">
      <div className="absolute right-0 top-0 flex h-full w-full max-w-4xl flex-col border-l border-slate-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div>
            <div className="text-xs uppercase tracking-[0.24em] text-slate-500">Container details</div>
            <div className="mt-1 flex items-center gap-3">
              <h2 className="text-xl font-semibold text-slate-900">{name}</h2>
              <Badge tone={isRunning ? 'green' : 'gray'}>{state}</Badge>
            </div>
            <div className="mt-1 text-sm text-slate-500">{containerId}</div>
          </div>
          <Button variant="ghost" onClick={() => selectContainer(undefined)}>
            <X className="h-4 w-4" />
          </Button>
        </div>
        <div className="flex gap-2 border-b border-slate-200 px-5 py-3">
          <TabButton active={tab === 'overview'} onClick={() => setTab('overview')}>
            <Code2 className="mr-2 inline h-4 w-4" />
            Overview
          </TabButton>
          <TabButton active={tab === 'logs'} onClick={() => setTab('logs')}>
            <Logs className="mr-2 inline h-4 w-4" />
            Logs
          </TabButton>
          <TabButton active={tab === 'stats'} onClick={() => setTab('stats')}>
            <Activity className="mr-2 inline h-4 w-4" />
            Stats
          </TabButton>
          <TabButton active={tab === 'inspect'} onClick={() => setTab('inspect')}>
            <Code2 className="mr-2 inline h-4 w-4" />
            Inspect
          </TabButton>
          <TabButton active={tab === 'terminal'} onClick={() => setTab('terminal')}>
            <TerminalSquare className="mr-2 inline h-4 w-4" />
            Terminal
          </TabButton>
        </div>
        <div className="min-h-0 flex-1 overflow-auto p-5">
          {tab === 'overview' ? (
            <div className="grid gap-4 md:grid-cols-2">
              <Card className="space-y-3 p-4">
                <div className="text-sm font-medium text-slate-900">Overview</div>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="text-slate-500">Image</div>
                  <div className="text-slate-700">{container?.Config?.Image ?? '—'}</div>
                  <div className="text-slate-500">Created</div>
                  <div className="text-slate-700">{formatDate(container?.Created ?? Date.now())}</div>
                  <div className="text-slate-500">Running</div>
                  <div className="text-slate-700">{String(container?.State?.Running ?? isRunning)}</div>
                  <div className="text-slate-500">Started at</div>
                  <div className="text-slate-700">{container?.State?.StartedAt ? formatDate(container.State.StartedAt) : '—'}</div>
                  <div className="text-slate-500">Ports</div>
                  <div className="text-slate-700">
                    {Array.isArray(container?.NetworkSettings?.Ports)
                      ? JSON.stringify(container?.NetworkSettings?.Ports)
                      : '—'}
                  </div>
                </div>
              </Card>
              <Card className="space-y-3 p-4">
                <div className="text-sm font-medium text-slate-900">Quick Facts</div>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="text-slate-500">CPU</div>
                  <div className="text-slate-700">{statsQuery.data ? formatPercent(statsQuery.data.cpu_percent) : '—'}</div>
                  <div className="text-slate-500">Memory</div>
                  <div className="text-slate-700">
                    {statsQuery.data ? `${formatBytes(statsQuery.data.memory_usage)} / ${formatBytes(statsQuery.data.memory_limit)}` : '—'}
                  </div>
                  <div className="text-slate-500">Network</div>
                  <div className="text-slate-700">
                    {statsQuery.data ? `${formatBytes(statsQuery.data.network_rx)} down / ${formatBytes(statsQuery.data.network_tx)} up` : '—'}
                  </div>
                </div>
              </Card>
            </div>
          ) : null}

          {tab === 'logs' ? (
            <Card className="flex h-[640px] flex-col overflow-hidden p-0">
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                <div>
                  <div className="text-sm font-medium text-slate-900">Live logs</div>
                  <div className="text-xs text-slate-500">Streaming from Docker Engine</div>
                </div>
                <Badge tone={logStreamId ? 'green' : 'gray'}>{logStreamId ? 'Streaming' : 'Idle'}</Badge>
              </div>
              <pre className="flex-1 overflow-auto bg-[#0b1020] p-4 text-xs leading-6 text-slate-200">{logs || 'Waiting for logs...'}</pre>
            </Card>
          ) : null}

          {tab === 'stats' ? (
            <div className="space-y-4">
              <Card className="p-4">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-medium text-slate-900">Live stats</div>
                    <div className="text-xs text-slate-500">Polled every 2 seconds for low overhead</div>
                  </div>
                  {statsQuery.data ? (
                    <div className="text-sm text-slate-700">
                      CPU {formatPercent(statsQuery.data.cpu_percent)} · Memory{' '}
                      {formatPercent(statsQuery.data.memory_percent)}
                    </div>
                  ) : null}
                </div>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={statsHistory}>
                      <CartesianGrid stroke="#243041" strokeDasharray="3 3" />
                      <XAxis dataKey="time" stroke="#7f8ea3" />
                      <YAxis stroke="#7f8ea3" />
                      <Tooltip contentStyle={{ background: '#11161d', border: '1px solid #263244', color: '#dbe6f4' }} />
                      <Line type="monotone" dataKey="cpu" stroke="#35c37b" dot={false} strokeWidth={2} />
                      <Line type="monotone" dataKey="memory" stroke="#60a5fa" dot={false} strokeWidth={2} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </div>
          ) : null}

          {tab === 'inspect' ? <JsonView json={inspectJson} /> : null}

          {tab === 'terminal' ? (
            <div className="h-[700px]">
              <TerminalPanel containerId={containerId} />
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
