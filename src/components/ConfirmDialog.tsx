import { useAppStore } from '@/app/store';
import { Button, Card } from '@/components/ui';

export default function ConfirmDialog() {
  const confirm = useAppStore((state) => state.confirm);
  const closeConfirm = useAppStore((state) => state.closeConfirm);

  if (!confirm.open) return null;

  const handleConfirm = async () => {
    try {
      await confirm.onConfirm?.();
    } finally {
      closeConfirm();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/20 p-4 backdrop-blur-sm">
      <Card className="w-full max-w-lg border-slate-200 p-6">
        <div className="space-y-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">{confirm.title}</h3>
            <p className="mt-1 text-sm leading-6 text-slate-500">{confirm.description}</p>
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={closeConfirm}>
              Cancel
            </Button>
            <Button variant={confirm.danger ? 'danger' : 'solid'} onClick={handleConfirm}>
              {confirm.confirmLabel}
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
