import { create } from 'zustand';
import type { PageKey, ContainerSummary, ImageSummary, VolumeSummary, NetworkSummary } from '@/types/docker';

type ConfirmState = {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  danger: boolean;
  onConfirm?: () => void | Promise<void>;
};

type AppState = {
  page: PageKey;
  selectedContainerId?: string;
  selectedImageId?: string;
  selectedVolumeName?: string;
  selectedNetworkId?: string;
  search: string;
  confirm: ConfirmState;
  setPage: (page: PageKey) => void;
  setSearch: (search: string) => void;
  selectContainer: (id?: string) => void;
  selectImage: (id?: string) => void;
  selectVolume: (name?: string) => void;
  selectNetwork: (id?: string) => void;
  openConfirm: (payload: Partial<ConfirmState> & Pick<ConfirmState, 'title' | 'description'>) => void;
  closeConfirm: () => void;
};

type CacheState = {
  containers: ContainerSummary[];
  images: ImageSummary[];
  volumes: VolumeSummary[];
  networks: NetworkSummary[];
  setContainers: (containers: ContainerSummary[]) => void;
  setImages: (images: ImageSummary[]) => void;
  setVolumes: (volumes: VolumeSummary[]) => void;
  setNetworks: (networks: NetworkSummary[]) => void;
};

export const useAppStore = create<AppState>((set) => ({
  page: 'containers',
  search: '',
  confirm: {
    open: false,
    title: '',
    description: '',
    confirmLabel: 'Confirm',
    danger: false,
  },
  setPage: (page) => set({ page }),
  setSearch: (search) => set({ search }),
  selectContainer: (id) => set({ selectedContainerId: id, page: id ? 'containers' : 'containers' }),
  selectImage: (id) => set({ selectedImageId: id, page: 'images' }),
  selectVolume: (name) => set({ selectedVolumeName: name, page: 'volumes' }),
  selectNetwork: (id) => set({ selectedNetworkId: id, page: 'networks' }),
  openConfirm: (payload) =>
    set({
      confirm: {
        open: true,
        title: payload.title,
        description: payload.description,
        confirmLabel: payload.confirmLabel ?? 'Confirm',
        danger: payload.danger ?? false,
        onConfirm: payload.onConfirm,
      },
    }),
  closeConfirm: () =>
    set((state) => ({
      confirm: {
        ...state.confirm,
        open: false,
        onConfirm: undefined,
      },
    })),
}));

export const useCacheStore = create<CacheState>((set) => ({
  containers: [],
  images: [],
  volumes: [],
  networks: [],
  setContainers: (containers) => set({ containers }),
  setImages: (images) => set({ images }),
  setVolumes: (volumes) => set({ volumes }),
  setNetworks: (networks) => set({ networks }),
}));
