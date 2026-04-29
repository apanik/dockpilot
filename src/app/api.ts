import { invoke } from '@tauri-apps/api/tauri';
import type {
  ContainerSummary,
  ImageSummary,
  VolumeSummary,
  NetworkSummary,
  ContainerStats,
  DockerInspectValue,
} from '@/types/docker';

export type DockerHealth = {
  ok: boolean;
  docker_version?: string;
  api_version?: string;
  message?: string;
  permission_hint?: boolean;
};

export async function dockerHealth(): Promise<DockerHealth> {
  return invoke('docker_health');
}

export async function listContainers(): Promise<ContainerSummary[]> {
  return invoke('list_containers');
}

export async function listImages(): Promise<ImageSummary[]> {
  return invoke('list_images');
}

export async function listVolumes(): Promise<VolumeSummary[]> {
  return invoke('list_volumes');
}

export async function listNetworks(): Promise<NetworkSummary[]> {
  return invoke('list_networks');
}

export async function inspectContainer(id: string): Promise<DockerInspectValue> {
  return invoke('inspect_container', { id });
}

export async function inspectVolume(name: string): Promise<DockerInspectValue> {
  return invoke('inspect_volume', { name });
}

export async function inspectNetwork(id: string): Promise<DockerInspectValue> {
  return invoke('inspect_network', { id });
}

export async function startContainer(id: string): Promise<void> {
  return invoke('start_container', { id });
}

export async function stopContainer(id: string): Promise<void> {
  return invoke('stop_container', { id });
}

export async function restartContainer(id: string): Promise<void> {
  return invoke('restart_container', { id });
}

export async function removeContainer(id: string): Promise<void> {
  return invoke('remove_container', { id });
}

export async function pullImage(name: string): Promise<void> {
  return invoke('pull_image', { name });
}

export async function removeImage(id: string): Promise<void> {
  return invoke('remove_image', { id });
}

export async function removeVolume(name: string): Promise<void> {
  return invoke('remove_volume', { name });
}

export async function removeNetwork(id: string): Promise<void> {
  return invoke('remove_network', { id });
}

export async function getContainerStats(id: string): Promise<ContainerStats> {
  return invoke('get_container_stats', { id });
}

export async function startContainerLogs(containerId: string): Promise<string> {
  return invoke('start_container_logs', { containerId });
}

export async function stopContainerLogs(streamId: string): Promise<void> {
  return invoke('stop_container_logs', { streamId });
}

export async function openTerminalSession(containerId: string): Promise<string> {
  return invoke('open_terminal_session', { containerId });
}

export async function writeTerminalInput(sessionId: string, data: string): Promise<void> {
  return invoke('write_terminal_input', { sessionId, data });
}

export async function resizeTerminal(sessionId: string, cols: number, rows: number): Promise<void> {
  return invoke('resize_terminal', { sessionId, cols, rows });
}

export async function closeTerminalSession(sessionId: string): Promise<void> {
  return invoke('close_terminal_session', { sessionId });
}

export async function pruneDocker(kind: 'all' | 'containers' | 'images' | 'volumes' | 'networks'): Promise<string> {
  return invoke('prune_docker', { kind });
}
