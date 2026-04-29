import { useEffect, useRef, useState } from 'react';
import { FitAddon } from '@xterm/addon-fit';
import { Terminal } from 'xterm';
import 'xterm/css/xterm.css';
import { Card, Button } from '@/components/ui';
import { closeTerminalSession, openTerminalSession, resizeTerminal, writeTerminalInput } from '@/app/api';
import { listen } from '@tauri-apps/api/event';
import { toast } from 'react-hot-toast';

export default function TerminalPanel({ containerId }: { containerId: string }) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const termRef = useRef<Terminal | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const dataDisposableRef = useRef<{ dispose: () => void } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const term = new Terminal({
      cursorBlink: true,
      fontFamily: 'SFMono-Regular, Menlo, Monaco, Consolas, ui-monospace, monospace',
      fontSize: 13,
      theme: {
        background: '#0d1117',
        foreground: '#e6eef8',
        black: '#0d1117',
        green: '#31b56f',
        brightGreen: '#7be6a4',
      },
    });
    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    termRef.current = term;
    if (mountRef.current) {
      term.open(mountRef.current);
      fitAddon.fit();
      term.writeln('Click "Open Terminal" to start an interactive shell inside the container.');
    }

    const onResize = () => fitAddon.fit();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      dataDisposableRef.current?.dispose();
      dataDisposableRef.current = null;
      term.dispose();
      termRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!sessionId) return;
    const term = termRef.current;
    if (!term) return;
    const eventName = `dockpilot://exec/${sessionId}`;
    let unlisten: (() => void) | undefined;
    let disposed = false;
    void listen<{ data: string }>(eventName, (event) => {
      term.write(event.payload.data);
    }).then((cleanup) => {
      if (disposed) {
        cleanup();
        return;
      }
      unlisten = cleanup;
    });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [sessionId]);

  const openTerminal = async () => {
    try {
      setBusy(true);
      const newSessionId = await openTerminalSession(containerId);
      setSessionId(newSessionId);
      const term = termRef.current;
      if (term) {
        term.focus();
        dataDisposableRef.current?.dispose();
        dataDisposableRef.current = term.onData((data) => {
          void writeTerminalInput(newSessionId, data);
        });
        await resizeTerminal(newSessionId, term.cols || 120, term.rows || 30);
      }
      toast.success('Terminal session opened');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to open terminal');
    } finally {
      setBusy(false);
    }
  };

  const closeTerminal = async () => {
    if (!sessionId) return;
    try {
      await closeTerminalSession(sessionId);
      setSessionId(null);
      dataDisposableRef.current?.dispose();
      dataDisposableRef.current = null;
      termRef.current?.writeln('\r\nSession closed.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to close terminal');
    }
  };

  return (
    <Card className="flex h-full flex-col overflow-hidden border-slate-200">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <div>
          <div className="text-sm font-medium text-slate-900">Terminal</div>
          <div className="text-xs text-slate-500">Interactive shell inside the container</div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={openTerminal} disabled={busy}>
            {busy ? 'Opening...' : 'Open Terminal'}
          </Button>
          <Button variant="ghost" onClick={closeTerminal}>
            Close
          </Button>
        </div>
      </div>
      <div ref={mountRef} className="min-h-[360px] flex-1 bg-[#0b1020]" />
    </Card>
  );
}
