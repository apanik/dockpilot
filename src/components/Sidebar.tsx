import { LayoutGrid, Box, Database, Network, Layers3, Settings } from 'lucide-react';
import { useAppStore } from '@/app/store';
import { cn } from '@/app/utils';

const items = [
  { key: 'containers', label: 'Containers', icon: LayoutGrid },
  { key: 'images', label: 'Images', icon: Box },
  { key: 'volumes', label: 'Volumes', icon: Database },
  { key: 'networks', label: 'Networks', icon: Network },
  { key: 'compose', label: 'Compose', icon: Layers3 },
  { key: 'settings', label: 'Settings', icon: Settings },
] as const;

export default function Sidebar() {
  const page = useAppStore((state) => state.page);
  const setPage = useAppStore((state) => state.setPage);

  return (
    <aside className="flex h-full w-72 shrink-0 flex-col border-r border-slate-200 bg-[rgba(247,249,252,0.96)] px-4 py-4 backdrop-blur-xl">
      <div className="mb-4 rounded-[18px] border border-slate-200 bg-white px-4 py-4 shadow-sm">
        <div className="text-[11px] font-semibold uppercase tracking-[0.34em] text-[#2563eb]">DockPilot</div>
        <div className="mt-2 text-[17px] font-semibold text-slate-900">Docker Desktop</div>
        <div className="mt-1 text-sm leading-6 text-slate-500">Local-only Engine API access for Linux</div>
      </div>
      <nav className="space-y-1.5">
        {items.map((item) => {
          const Icon = item.icon;
          const active = page === item.key;
          return (
            <button
              key={item.key}
              className={cn(
                'flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left text-sm font-medium transition',
                active ? 'bg-[#2563eb]/10 text-[#2563eb] ring-1 ring-[#2563eb]/15' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
              )}
              onClick={() => setPage(item.key)}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
      </nav>
      <div className="mt-auto rounded-[18px] border border-slate-200 bg-white p-4 text-xs leading-5 text-slate-500 shadow-sm">
        Socket stays local at <span className="text-slate-800">/var/run/docker.sock</span>. No telemetry.
      </div>
    </aside>
  );
}
