import type { SnapshotEvent } from "./types.js";

interface Subscription<T = unknown> {
  id: string;
  collection: string;
  filter?: Record<string, unknown>;
  callback: (event: SnapshotEvent<T>) => void;
}

/** WebSocket メッセージ型 */
interface WsMessage {
  type: "snapshot" | "change" | "error" | "ping";
  id?: string;
  data?: unknown[];
  changeType?: "insert" | "update" | "delete";
  document?: unknown;
  documentId?: string;
  message?: string;
}

const MAX_BACKOFF = 30_000;

export class RealtimeManager {
  private readonly _wsEndpoint: string;
  private readonly _apiKey: string;
  private _ws: WebSocket | null = null;
  private _subscriptions = new Map<string, Subscription>();
  private _subCounter = 0;
  private _backoff = 1000;
  private _reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private _intentionallyClosed = false;

  /** 各購読 ID ごとのローカルデータキャッシュ */
  private _dataCache = new Map<string, unknown[]>();

  constructor(wsEndpoint: string, apiKey: string) {
    this._wsEndpoint = wsEndpoint;
    this._apiKey = apiKey;
  }

  subscribe<T>(
    collection: string,
    filter: Record<string, unknown> | undefined,
    callback: (event: SnapshotEvent<T>) => void,
  ): () => void {
    const id = `sub_${++this._subCounter}`;
    const sub: Subscription<T> = { id, collection, filter, callback };
    this._subscriptions.set(id, sub as Subscription);

    this._ensureConnected();
    if (this._ws?.readyState === WebSocket.OPEN) {
      this._sendSubscribe(sub as Subscription);
    }

    return () => {
      this._unsubscribe(id);
    };
  }

  // --- internal ---

  private _ensureConnected(): void {
    if (this._ws && this._ws.readyState !== WebSocket.CLOSED) return;
    this._connect();
  }

  private _connect(): void {
    this._intentionallyClosed = false;
    const sep = this._wsEndpoint.includes("?") ? "&" : "?";
    const url = `${this._wsEndpoint}${sep}apiKey=${this._apiKey}`;
    this._ws = new WebSocket(url);

    this._ws.onopen = () => {
      this._backoff = 1000;
      // 再接続時に既存の全購読を再送
      for (const sub of this._subscriptions.values()) {
        this._sendSubscribe(sub);
      }
    };

    this._ws.onmessage = (event: MessageEvent) => {
      try {
        const msg = JSON.parse(String(event.data)) as WsMessage;
        this._handleMessage(msg);
      } catch {
        // ignore malformed messages
      }
    };

    this._ws.onclose = () => {
      if (!this._intentionallyClosed && this._subscriptions.size > 0) {
        this._scheduleReconnect();
      }
    };

    this._ws.onerror = () => {
      // onclose will fire after onerror
    };
  }

  private _handleMessage(msg: WsMessage): void {
    if (msg.type === "ping") {
      this._ws?.send(JSON.stringify({ type: "pong" }));
      return;
    }

    if (!msg.id) return;
    const sub = this._subscriptions.get(msg.id);
    if (!sub) return;

    if (msg.type === "snapshot") {
      const data = (msg.data ?? []) as unknown[];
      this._dataCache.set(msg.id, data);
      (sub.callback as (e: SnapshotEvent<unknown>) => void)({
        data,
        changeType: "snapshot",
      });
    } else if (msg.type === "change") {
      const cached = this._dataCache.get(msg.id) ?? [];
      const updated = applyChange(
        cached,
        msg.changeType!,
        msg.document,
        msg.documentId,
      );
      this._dataCache.set(msg.id, updated);
      (sub.callback as (e: SnapshotEvent<unknown>) => void)({
        data: updated,
        changeType: msg.changeType,
        changedDocument: msg.document,
      });
    } else if (msg.type === "error") {
      // エラーは changeType なしで通知
      console.error(`[arstore-sdk] subscription ${msg.id} error:`, msg.message);
    }
  }

  private _sendSubscribe(sub: Subscription): void {
    const msg: Record<string, unknown> = {
      type: "subscribe",
      id: sub.id,
      collection: sub.collection,
    };
    if (sub.filter) msg.filter = sub.filter;
    this._ws?.send(JSON.stringify(msg));
  }

  private _unsubscribe(id: string): void {
    if (this._ws?.readyState === WebSocket.OPEN) {
      this._ws.send(JSON.stringify({ type: "unsubscribe", id }));
    }
    this._subscriptions.delete(id);
    this._dataCache.delete(id);

    // 全購読が解除されたら WebSocket を閉じる
    if (this._subscriptions.size === 0) {
      this._intentionallyClosed = true;
      this._ws?.close();
      this._ws = null;
      if (this._reconnectTimer) {
        clearTimeout(this._reconnectTimer);
        this._reconnectTimer = null;
      }
    }
  }

  private _scheduleReconnect(): void {
    if (this._reconnectTimer) return;
    this._reconnectTimer = setTimeout(() => {
      this._reconnectTimer = null;
      this._connect();
    }, this._backoff);
    this._backoff = Math.min(this._backoff * 2, MAX_BACKOFF);
  }
}

/** ローカルキャッシュに変更を適用 */
function applyChange(
  data: unknown[],
  changeType: string,
  document: unknown,
  documentId?: string,
): unknown[] {
  const getId = (doc: unknown): string | undefined => {
    const d = doc as Record<string, unknown>;
    return (d?._id ?? d?.id) as string | undefined;
  };

  switch (changeType) {
    case "insert":
      return [...data, document];
    case "update":
      return data.map((d) =>
        getId(d) === documentId ? document : d,
      );
    case "delete":
      return data.filter((d) => getId(d) !== documentId);
    default:
      return data;
  }
}
