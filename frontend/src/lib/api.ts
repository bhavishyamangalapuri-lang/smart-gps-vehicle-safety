const API_BASE = import.meta.env.VITE_API_URL?.trim() || 'http://localhost:4000';
const WS_URL = import.meta.env.VITE_WS_URL?.trim() || 'ws://localhost:4000/ws';

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || `Request failed: ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export function connectRealtimeSocket(onEvent: (event: string, payload: unknown) => void): () => void {
  let ws: WebSocket | null = null;
  let closed = false;
  let reconnectTimer: number | undefined;

  const connect = () => {
    if (closed) return;
    ws = new WebSocket(WS_URL);
    ws.onmessage = (msg) => {
      try {
        const parsed = JSON.parse(msg.data) as { event: string; payload: unknown };
        onEvent(parsed.event, parsed.payload);
      } catch {
        // Ignore malformed frame
      }
    };
    ws.onclose = () => {
      if (!closed) {
        reconnectTimer = window.setTimeout(connect, 2500);
      }
    };
  };

  connect();

  return () => {
    closed = true;
    if (reconnectTimer) window.clearTimeout(reconnectTimer);
    ws?.close();
  };
}
