import { getAccessToken } from "@/lib/api";

type SocketHandlers = {
  onMessage: (data: { type?: string; order?: unknown }) => void;
  onStatus?: (status: "connecting" | "live" | "offline") => void;
};

function wsBaseFromApi(): string {
  const http =
    process.env.EXPO_PUBLIC_MENU_API_URL?.replace(/\/$/, "") ||
    "http://187.53.140.138:8003";
  if (http.startsWith("https://")) return http.replace("https://", "wss://");
  return http.replace("http://", "ws://");
}

/**
 * Customer order WebSocket — Django Channels
 * ws://host/ws/orders/customer/?token=<jwt>
 */
export class OrderSocket {
  private socket: WebSocket | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private intentionalClose = false;
  private handlers: SocketHandlers | null = null;
  private attempt = 0;

  connect(handlers: SocketHandlers) {
    this.handlers = handlers;
    this.intentionalClose = false;
    void this.open();
  }

  disconnect() {
    this.intentionalClose = true;
    this.clearTimers();
    this.handlers?.onStatus?.("offline");
    try {
      this.socket?.close();
    } catch {
      /* ignore */
    }
    this.socket = null;
  }

  private clearTimers() {
    if (this.pingTimer) clearInterval(this.pingTimer);
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.pingTimer = null;
    this.reconnectTimer = null;
  }

  private async open() {
    const token = await getAccessToken();
    if (!token || this.intentionalClose) {
      this.handlers?.onStatus?.("offline");
      return;
    }

    this.clearTimers();
    try {
      this.socket?.close();
    } catch {
      /* ignore */
    }

    this.handlers?.onStatus?.("connecting");
    const url = `${wsBaseFromApi()}/ws/orders/customer/?token=${encodeURIComponent(token)}`;
    const socket = new WebSocket(url);
    this.socket = socket;

    socket.onopen = () => {
      this.attempt = 0;
      this.handlers?.onStatus?.("live");
      this.pingTimer = setInterval(() => {
        if (this.socket?.readyState === WebSocket.OPEN) {
          this.socket.send(JSON.stringify({ type: "ping" }));
        }
      }, 25_000);
    };

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(String(event.data));
        if (data?.type === "pong") return;
        this.handlers?.onMessage(data);
      } catch {
        /* ignore malformed */
      }
    };

    socket.onerror = () => {
      this.handlers?.onStatus?.("offline");
    };

    socket.onclose = () => {
      this.handlers?.onStatus?.("offline");
      this.clearTimers();
      this.socket = null;
      if (this.intentionalClose) return;
      const delay = Math.min(15_000, 1000 * 2 ** this.attempt);
      this.attempt += 1;
      this.reconnectTimer = setTimeout(() => {
        void this.open();
      }, delay);
    };
  }
}

export const orderSocket = new OrderSocket();
