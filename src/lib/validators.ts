export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const PUBLIC_CODE_PATTERN = /^[A-Z0-9-]+$/;

export function isIdbUrl(url = ''): boolean {
  return typeof url === 'string' && url.startsWith('idb://');
}

export function isDirectVideoUrl(url = ''): boolean {
  return /\.(mp4|webm|ogg|m3u8)(\?.*)?$/i.test(url || '');
}

export function isValidMediaUrl(url = ''): boolean {
  if (!url || /\s/.test(url)) return false;
  if (isIdbUrl(url)) return /^idb:\/\/[a-zA-Z0-9_-]+$/.test(url);
  if (url.startsWith('/src/assets/')) {
    return !url.includes('..') && /^\/src\/assets\/[a-zA-Z0-9._\-/]+$/.test(url);
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function safeImageUrl(url?: string | null): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed || /\s/.test(trimmed)) return '';
  if (trimmed.startsWith('/src/assets/')) {
    return !trimmed.includes('..') && /^\/src\/assets\/[a-zA-Z0-9._\-/]+$/.test(trimmed) ? trimmed : '';
  }
  if (trimmed.startsWith('/assets/')) {
    return !trimmed.includes('..') && /^\/assets\/[a-zA-Z0-9._\-/]+$/.test(trimmed) ? trimmed : '';
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

function randomToken(chars: string, length: number): string {
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

export function clampText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function slugifyId(raw: string, fallbackPrefix = 'item'): string {
  const cleaned = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const suffix = randomToken('abcdefghijklmnopqrstuvwxyz0123456789', 5);
  return cleaned ? `${cleaned}-${suffix}` : `${fallbackPrefix}-${Date.now().toString(36)}-${suffix}`;
}

export function generatePublicCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const part = randomToken(chars, 4);
  return `USR-${part}-2026`;
}

export function formatBytes(bytes = 0): string {
  if (!bytes) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
}

export function formatTime(sec = 0): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }
  return `${m}:${String(r).padStart(2, '0')}`;
}

let serverClockOffsetMs = 0;
let serverClockSynced = false;

export async function syncServerClock(): Promise<void> {
  if (serverClockSynced || typeof window === 'undefined' || typeof fetch !== 'function') return;
  try {
    const res = await fetch(window.location.origin, { method: 'HEAD', cache: 'no-store' });
    const dateHeader = res.headers.get('date');
    if (dateHeader) {
      const serverMs = Date.parse(dateHeader);
      if (Number.isFinite(serverMs)) {
        serverClockOffsetMs = serverMs - Date.now();
        serverClockSynced = true;
      }
    }
  } catch {
    // Fallback silently to local clock
  }
}

export function getSyncedNowMs(): number {
  return Date.now() + serverClockOffsetMs;
}

export function todayKey(): string {
  return new Date(getSyncedNowMs()).toISOString().slice(0, 10);
}

export function currentMonthKey(): string {
  return new Date(getSyncedNowMs()).toISOString().slice(0, 7);
}

export function previousMonthKey(baseMonthKey = currentMonthKey()): string {
  const [yStr, mStr] = baseMonthKey.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  if (!Number.isFinite(year) || !Number.isFinite(month)) return baseMonthKey;
  if (month <= 1) return `${year - 1}-12`;
  return `${year}-${String(month - 1).padStart(2, '0')}`;
}

export function formatMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
    return monthKey;
  }
  const date = new Date(Date.UTC(year, month - 1, 15));
  const raw = date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export function formatTimestampDate(value: { toDate?: () => Date } | null | undefined): string {
  if (!value || typeof value.toDate !== 'function') return 'Recente';
  return value.toDate().toLocaleDateString('pt-BR');
}

export function formatViewsCount(views = 0): string {
  const safe = Math.max(0, Math.floor(views));
  if (safe === 0) return '0 visualizações';
  if (safe === 1) return '1 visualização';
  if (safe < 1000) return `${safe} visualizações`;
  if (safe < 1000000) {
    const k = (safe / 1000).toFixed(safe >= 10000 ? 0 : 1).replace('.', ',');
    return `${k} mil visualizações`;
  }
  const m = (safe / 1000000).toFixed(1).replace('.', ',');
  return `${m} mi visualizações`;
}

export function formatRelativeDate(value: { toDate?: () => Date } | null | undefined): string {
  if (!value || typeof value.toDate !== 'function') return 'Recente';
  const date = value.toDate();
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'Agora';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Há ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `Há ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Ontem';
  if (diffDays < 7) return `Há ${diffDays} dias`;
  return date.toLocaleDateString('pt-BR');
}

