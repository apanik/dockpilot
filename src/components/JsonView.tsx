import { Card } from '@/components/ui';

export default function JsonView({ json }: { json: string }) {
  return (
    <Card className="overflow-auto border-slate-200 bg-white p-4">
      <pre className="max-h-[480px] overflow-auto text-xs leading-6 text-slate-700">{json}</pre>
    </Card>
  );
}
