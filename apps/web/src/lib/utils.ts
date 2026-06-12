import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(d: string | Date | null | undefined): string {
  if (!d) return '';
  const date = typeof d === 'string' ? new Date(d) : d;
  return isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
}

export function formatMoney(n: number | string | null | undefined, currency = 'BHD'): string {
  const v = Number(n ?? 0);
  return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(v);
}
