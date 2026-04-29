import { useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { Download, Trash2, RefreshCw } from 'lucide-react';
import { Badge, Button, Card, SectionHeader } from '@/components/ui';
import { useAppStore, useCacheStore } from '@/app/store';
import { listImages, pullImage, removeImage } from '@/app/api';
import { formatBytes, formatDate } from '@/app/utils';

export default function Images() {
  const search = useAppStore((state) => state.search);
  const openConfirm = useAppStore((state) => state.openConfirm);
  const images = useCacheStore((state) => state.images);
  const setImages = useCacheStore((state) => state.setImages);
  const queryClient = useQueryClient();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['images'],
    queryFn: listImages,
    refetchInterval: 10_000,
  });

  useEffect(() => {
    if (data) setImages(data);
  }, [data, setImages]);

  const filtered = useMemo(() => {
    const value = search.trim().toLowerCase();
    const source = images.length ? images : data ?? [];
    if (!value) return source;
    return source.filter((image) => [image.id, ...image.repo_tags, ...image.repo_digests].some((entry) => entry.toLowerCase().includes(value)));
  }, [search, images, data]);

  const onPull = async () => {
    const name = window.prompt('Image name to pull');
    if (!name) return;
    try {
      await pullImage(name);
      toast.success(`Pulled ${name}`);
      await queryClient.invalidateQueries({ queryKey: ['images'] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to pull image');
    }
  };

  const onRemove = async (id: string) => {
    try {
      await removeImage(id);
      toast.success('Image removed');
      await queryClient.invalidateQueries({ queryKey: ['images'] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to remove image');
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Images"
        subtitle="Manage local images and pull new ones."
        children={
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => void refetch()}>
              <RefreshCw className="h-4 w-4" />
              Sync
            </Button>
            <Button onClick={() => void onPull()}>
              <Download className="h-4 w-4" />
              Pull Image
            </Button>
          </div>
        }
      />
      <Card className="overflow-hidden border-slate-200">
        {isLoading && !filtered.length ? <div className="p-6 text-sm text-slate-500">Loading images...</div> : null}
        {!isLoading && !filtered.length ? <div className="p-8 text-sm text-slate-500">No images found.</div> : null}
        {filtered.length ? (
          <div className="overflow-x-auto">
            <table className="w-full table-fixed border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                  <th className="w-[54%] px-4 py-3 text-left">Repository</th>
                  <th className="w-[20%] px-4 py-3 text-left">Created</th>
                  <th className="w-[18%] px-4 py-3 text-left">Size</th>
                  <th className="w-[8%] px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filtered.map((image) => (
                  <tr key={image.id} className="align-top hover:bg-slate-50/80">
                    <td className="px-4 py-4 align-top">
                      <div className="min-w-0">
                        <div
                          className="truncate font-medium leading-6 text-slate-900"
                          title={image.repo_tags[0] ?? '<none>'}
                        >
                          {image.repo_tags[0] ?? '<none>'}
                        </div>
                        <div className="mt-1 flex flex-wrap gap-2">
                          <Badge tone="muted">{image.repo_tags.length} tag(s)</Badge>
                          <Badge tone="muted">{image.repo_digests.length} digest(s)</Badge>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-4 align-top text-sm text-slate-700">{formatDate(image.created_at)}</td>
                    <td className="px-4 py-4 align-top text-sm text-slate-700">{formatBytes(image.size)}</td>
                    <td className="px-4 py-4 align-top">
                      <div className="flex justify-end">
                        <Button
                          variant="ghost"
                          onClick={() =>
                            openConfirm({
                              title: `Remove image ${image.repo_tags[0] ?? image.id.slice(0, 12)}?`,
                              description: 'This deletes the local image and may impact containers that depend on it.',
                              confirmLabel: 'Remove',
                              danger: true,
                              onConfirm: async () => onRemove(image.id),
                            })
                          }
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
