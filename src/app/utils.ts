import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes)) return '-';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  return `${value.toFixed(value >= 100 || index === 0 ? 0 : 1)} ${units[index]}`;
}

export function formatPercent(value: number): string {
  return `${value.toFixed(1)}%`;
}

export function formatDate(value: string | number): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function titleCase(value: string): string {
  return value
    .split(/[-_ ]+/)
    .filter(Boolean)
    .map((part) => part[0]?.toUpperCase() + part.slice(1))
    .join(' ');
}

const sensitiveKeyPattern = /(password|token|secret|key|api_key|apikey|passwd|pwd)/i;

export function maskSensitiveData(value: unknown, keyHint?: string): unknown {
  if (keyHint && sensitiveKeyPattern.test(keyHint)) {
    if (typeof value === 'string' && value.length > 6) {
      return `${value.slice(0, 2)}••••${value.slice(-2)}`;
    }
    return '••••••';
  }
  if (Array.isArray(value)) {
    return value.map((entry) => maskSensitiveData(entry));
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, entry]) => [key, maskSensitiveData(entry, key)]),
    );
  }
  return value;
}

export function safeJsonStringify(value: unknown): string {
  return JSON.stringify(maskSensitiveData(value), null, 2);
}
