import { io, type Socket } from 'socket.io-client';

// JWT token is held strictly in JS/React memory (never stored in localStorage/sessionStorage).
let authToken: string | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const method = (options.method || 'GET').toUpperCase();
  const res = await fetch(path, {
    ...options,
    headers,
    cache: method === 'GET' ? 'no-store' : options.cache,
  });
  const text = await res.text();
  let data: unknown = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }
  }
  if (!res.ok) {
    const errMsg =
      typeof data === 'object' && data && 'error' in data
        ? String((data as { error: unknown }).error)
        : `Request failed (${res.status})`;
    throw new ApiError(errMsg, res.status);
  }
  return data as T;
}

export function extractGroupCode(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  const codeHashMatch = trimmed.match(/#code\/([A-Za-z0-9_-]+)/i);
  if (codeHashMatch) return codeHashMatch[1].replace(/[-_\s]/g, '').toUpperCase();

  const groupHashMatch = trimmed.match(/#group\/([A-Za-z0-9_-]+)/i);
  if (groupHashMatch) return groupHashMatch[1].trim();

  const withoutPrefix = trimmed.replace(/^(invite\s*code|group\s*code|code)\s*[:=-]?\s*/i, '');
  if (/^grp-[a-z0-9-]+$/i.test(withoutPrefix)) return withoutPrefix.trim();

  return withoutPrefix.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

const SYNC_CHANNEL_NAME = 'campusbite_live_sync';
let syncChannel: BroadcastChannel | null = null;

function getSyncChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null;
  if (!syncChannel) {
    syncChannel = new BroadcastChannel(SYNC_CHANNEL_NAME);
  }
  return syncChannel;
}

export function notifyCrossTabGroupsChanged(groupId?: string) {
  try {
    getSyncChannel()?.postMessage({ type: 'groups_changed', groupId, ts: Date.now() });
    window.localStorage.setItem('cb_groups_sync_ping', JSON.stringify({ groupId, ts: Date.now() }));
  } catch {
    // ignore storage/channel errors in restricted environments
  }
}

export function subscribeCrossTabGroupsChanged(onChange: (groupId?: string) => void): () => void {
  const ch = getSyncChannel();
  const handleChannel = (ev: MessageEvent) => {
    if (ev.data?.type === 'groups_changed') onChange(ev.data.groupId);
  };
  const handleStorage = (ev: StorageEvent) => {
    if (ev.key === 'cb_groups_sync_ping' && ev.newValue) {
      try {
        const parsed = JSON.parse(ev.newValue) as { groupId?: string };
        onChange(parsed.groupId);
      } catch {
        onChange();
      }
    }
  };
  ch?.addEventListener('message', handleChannel);
  window.addEventListener('storage', handleStorage);
  return () => {
    ch?.removeEventListener('message', handleChannel);
    window.removeEventListener('storage', handleStorage);
  };
}

let socketInstance: Socket | null = null;

export function getSocket(): Socket {
  if (!socketInstance) {
    socketInstance = io({
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    });
  }
  return socketInstance;
}

export function formatINR(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  return Number.isInteger(rounded) ? `₹${rounded.toLocaleString('en-IN')}` : `₹${rounded.toFixed(2)}`;
}

export function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export const STAGE_LABELS: Record<string, string> = {
  created: 'Group created',
  joining: 'Students joining',
  min_achieved: 'Minimum reached',
  locked: 'Orders locked',
  preparing: 'Preparing batch',
  ready: 'Ready for pickup',
  completed: 'Completed',
  expired: 'Expired unmet',
  cancelled: 'Cancelled',
};
