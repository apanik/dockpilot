import { RefreshCw, Search } from 'lucide-react';
import { Button, Input } from '@/components/ui';
import { useAppStore } from '@/app/store';
import type { DockerHealth } from '@/app/api';
import { Badge } from '@/components/ui';

export default function TopBar({
  title,
  health,
  onRefresh,
}: {
  title: string;
  health?: DockerHealth;
  onRefresh: () => void;
}) {
  const search = useAppStore((state) => state.search);
  const setSearch = useAppStore((state) => state.setSearch);

  return (
    <header className="flex flex-col gap-3 border-b border-[#2563eb]/35 bg-[#2563eb] px-5 py-4 text-white shadow-sm backdrop-blur-xl lg:flex-row lg:items-center lg:justify-between">
      <div className="flex items-start gap-4">
        <div className="mt-1 hidden items-center gap-2 lg:flex">
          <span className="h-3 w-3 rounded-full bg-[#ff5f57]" />
          <span className="h-3 w-3 rounded-full bg-[#febc2e]" />
          <span className="h-3 w-3 rounded-full bg-[#28c840]" />
        </div>
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.34em] text-white/80">DockPilot</div>
          <h1 className="mt-1 text-[20px] font-semibold tracking-tight text-white">{title}</h1>
          <div className="mt-1 flex items-center gap-2 text-sm text-white/85">
            <span>{health?.ok ? 'Connected to Docker Engine' : 'Docker Engine unavailable'}</span>
            {health?.permission_hint ? <Badge tone="amber">Docker group access needed</Badge> : null}
          </div>
        </div>
      </div>
      <div className="flex flex-1 items-center gap-2 lg:max-w-xl lg:justify-end">
        <div className="relative flex-1 lg:max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/70" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search"
            className="border-white/20 bg-white/14 pl-9 text-white placeholder:text-white/65 focus:border-white/35"
          />
        </div>
        <Button variant="outline" onClick={onRefresh} aria-label="Refresh data" className="border-white/20 bg-white/10 text-white hover:bg-white/18">
          <RefreshCw className="h-4 w-4" />
          Sync
        </Button>
      </div>
    </header>
  );
}
