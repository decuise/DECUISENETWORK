import { RealtimeEvent } from '@decuise/shared-types';

export interface RealtimeOptions {
  wsBaseUrl: string;
  channel: string;
  getToken: () => Promise<string | null>;
  onEvent: (event: RealtimeEvent) => void;
  onPollFallback: () => Promise<void>;
  pollIntervalMs?: number;
}

export class RealtimeClient {
  private ws: WebSocket | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private stopped = false;
  private retryCount = 0;
  private pollingInFlight = false;

  constructor(private readonly options: RealtimeOptions) {}

  public start(): void {
    this.stopped = false;
    void this.connect();
  }

  public stop(): void {
    this.stopped = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    if (this.pollTimer) clearInterval(this.pollTimer);
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  private startPollingFallback(): void {
    if (this.pollTimer || this.stopped) return;
    const interval = this.options.pollIntervalMs ?? 8000;
    this.pollTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (this.pollingInFlight) return;
      this.pollingInFlight = true;
      void this.options
        .onPollFallback()
        .catch(() => {})
        .finally(() => {
          this.pollingInFlight = false;
        });
    }, interval);
  }

  private stopPollingFallback(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private async connect(): Promise<void> {
    if (this.stopped) return;
    const token = await this.options.getToken();

    const base = this.options.wsBaseUrl.replace(/\/+$/, '');
    const httpBase = base.replace(/^wss:/, 'https:').replace(/^ws:/, 'http:');

    let ticket = '';
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const res = await fetch(`${httpBase}/api/v1/realtime/ticket`, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ channel: this.options.channel }),
      });
      if (res.ok) {
        const body = (await res.json()) as { data?: { ticket?: string } };
        ticket = body.data?.ticket ?? '';
      }
    } catch {
      ticket = '';
    }

    if (!ticket) {
      this.startPollingFallback();
      return;
    }

    const url = `${base}/api/v1/realtime/ws?channel=${encodeURIComponent(this.options.channel)}&ticket=${encodeURIComponent(ticket)}`;

    try {
      this.ws = new WebSocket(url);

      this.ws.onopen = () => {
        this.retryCount = 0;
        this.stopPollingFallback();
      };

      this.ws.onmessage = (msg) => {
        try {
          const event = JSON.parse(String(msg.data)) as RealtimeEvent;
          this.options.onEvent(event);
        } catch {
          // Ignore malformed ping/pong frames
        }
      };

      this.ws.onerror = () => {
        this.startPollingFallback();
      };

      this.ws.onclose = () => {
        this.ws = null;
        this.startPollingFallback();
        if (!this.stopped) {
          const delay = Math.min(30000, 1500 * Math.pow(2, this.retryCount));
          this.retryCount += 1;
          this.reconnectTimer = setTimeout(() => {
            void this.connect();
          }, delay);
        }
      };
    } catch {
      this.startPollingFallback();
    }
  }
}
