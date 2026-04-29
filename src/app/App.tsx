import { useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast, { Toaster } from 'react-hot-toast';
import Sidebar from '@/components/Sidebar';
import TopBar from '@/components/TopBar';
import ConfirmDialog from '@/components/ConfirmDialog';
import Containers from '@/pages/Containers';
import Images from '@/pages/Images';
import Volumes from '@/pages/Volumes';
import Networks from '@/pages/Networks';
import Compose from '@/pages/Compose';
import Settings from '@/pages/Settings';
import ContainerDetails from '@/pages/ContainerDetails';
import { useAppStore } from '@/app/store';
import { dockerHealth } from '@/app/api';
import { listen } from '@tauri-apps/api/event';

export default function App() {
  const page = useAppStore((state) => state.page);
  const queryClient = useQueryClient();
  const healthQuery = useQuery({
    queryKey: ['docker-health'],
    queryFn: dockerHealth,
    refetchInterval: 5_000,
  });

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    void listen<string>('dockpilot://notify', (event) => toast(event.payload)).then((cleanup) => {
      unlisten = cleanup;
    });
    return () => {
      unlisten?.();
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!event.ctrlKey) return;
      const mapping: Record<string, typeof page> = {
        '1': 'containers',
        '2': 'images',
        '3': 'volumes',
        '4': 'networks',
        '5': 'compose',
        '6': 'settings',
      };
      const next = mapping[event.key];
      if (next) {
        event.preventDefault();
        useAppStore.getState().setPage(next);
      }
      if (event.key.toLowerCase() === 'k') {
        event.preventDefault();
        useAppStore.getState().setSearch('');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [page]);

  const title = useMemo(() => {
    switch (page) {
      case 'containers':
        return 'Containers';
      case 'images':
        return 'Images';
      case 'volumes':
        return 'Volumes';
      case 'networks':
        return 'Networks';
      case 'compose':
        return 'Compose';
      case 'settings':
        return 'Settings';
    }
  }, [page]);

  const refresh = async () => {
    await queryClient.invalidateQueries();
  };

  return (
    <div className="flex h-full p-3">
      <div className="mac-window flex h-full w-full overflow-hidden rounded-[28px]">
        <Sidebar />
        <main className="flex min-h-0 flex-1 flex-col">
          <TopBar title={title} health={healthQuery.data} onRefresh={() => void refresh()} />
          <div className="min-h-0 flex-1 overflow-auto bg-[#f5f7fb] p-5">
            {page === 'containers' ? <Containers /> : null}
            {page === 'images' ? <Images /> : null}
            {page === 'volumes' ? <Volumes /> : null}
            {page === 'networks' ? <Networks /> : null}
            {page === 'compose' ? <Compose /> : null}
            {page === 'settings' ? <Settings /> : null}
          </div>
          <footer className="flex items-center justify-between gap-4 border-t border-slate-200 bg-white px-5 py-3 text-sm text-slate-600">
            <div className="flex items-center gap-4">
              <span className={healthQuery.data?.ok ? 'font-medium text-emerald-600' : 'font-medium text-rose-600'}>
                {healthQuery.data?.ok ? 'Engine running' : 'Engine unavailable'}
              </span>
              <span className="hidden sm:inline">Docker {healthQuery.data?.docker_version ?? 'unknown'}</span>
            </div>
            <div className="flex items-center gap-3 text-slate-500">
              <span>Terminal</span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">Ctrl+K</span>
            </div>
          </footer>
        </main>
        <ContainerDetails />
        <ConfirmDialog />
        <Toaster position="bottom-right" toastOptions={{ duration: 2500, style: { background: '#0f172a', color: '#fff' } }} />
      </div>
    </div>
  );
}
