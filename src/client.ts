import { CollectionRef } from "./collection.js";
import { RealtimeManager } from "./realtime.js";
import type { CollectionInfo, ArStoreClientOptions } from "./types.js";
import { ArStoreError } from "./types.js";

export class ArStoreClient {
  readonly endpoint: string;
  readonly apiKey: string;
  readonly timeout: number;
  readonly wsEndpoint: string;
  /** @internal */
  _realtime: RealtimeManager | null = null;

  constructor(options: ArStoreClientOptions) {
    this.endpoint = options.endpoint.replace(/\/+$/, "");
    this.apiKey = options.apiKey;
    this.timeout = options.timeout ?? 10000;
    this.wsEndpoint =
      options.wsEndpoint ??
      this.endpoint
        .replace(/^http/, "ws")
        .replace(/:\d+/, ":3001");
  }

  collection<T = Record<string, unknown>>(name: string): CollectionRef<T> {
    return new CollectionRef<T>(this, name);
  }

  async collections(): Promise<CollectionInfo[]> {
    const res = await this._fetch("/api/_collections");
    const body = (await res.json()) as { collections: CollectionInfo[] };
    return body.collections;
  }

  /** @internal */
  _getRealtimeManager(): RealtimeManager {
    if (!this._realtime) {
      this._realtime = new RealtimeManager(this.wsEndpoint, this.apiKey);
    }
    return this._realtime;
  }

  /** @internal */
  async _fetch(path: string, init?: RequestInit): Promise<Response> {
    const url = `${this.endpoint}${path}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeout);

    try {
      const res = await fetch(url, {
        ...init,
        signal: controller.signal,
        headers: {
          "x-api-key": this.apiKey,
          "Content-Type": "application/json",
          ...init?.headers,
        },
      });

      if (!res.ok) {
        let code = "UNKNOWN_ERROR";
        let message = `HTTP ${res.status}`;
        let details: unknown;
        try {
          const body = (await res.json()) as {
            error?: { code?: string; message?: string; details?: unknown };
          };
          if (body.error) {
            code = body.error.code ?? code;
            message = body.error.message ?? message;
            details = body.error.details;
          }
        } catch {
          // ignore JSON parse errors
        }
        throw new ArStoreError(code, message, details);
      }

      return res;
    } catch (err) {
      if (err instanceof ArStoreError) throw err;
      if (err instanceof DOMException && err.name === "AbortError") {
        throw new ArStoreError("TIMEOUT", `Request timed out after ${this.timeout}ms`);
      }
      throw new ArStoreError("NETWORK_ERROR", (err as Error).message);
    } finally {
      clearTimeout(timer);
    }
  }
}

export function createClient(options: ArStoreClientOptions): ArStoreClient {
  return new ArStoreClient(options);
}
