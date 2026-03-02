import type { ArStoreClient } from "./client.js";
import { QueryBuilder } from "./query.js";
import type {
  BulkOperation,
  BulkResult,
  CreateResult,
  DeleteResult,
  ListResult,
  OrderDirection,
  SearchOptions,
  SnapshotEvent,
  UpdateResult,
  WhereOperator,
} from "./types.js";

export class CollectionRef<T> {
  /** @internal */
  private readonly _client: ArStoreClient;
  readonly name: string;

  constructor(client: ArStoreClient, name: string) {
    this._client = client;
    this.name = name;
  }

  async add(data: Partial<T>): Promise<CreateResult> {
    const res = await this._client._fetch(`/api/${this.name}`, {
      method: "POST",
      body: JSON.stringify(data),
    });
    return (await res.json()) as CreateResult;
  }

  doc(id: string): DocumentRef<T> {
    return new DocumentRef<T>(this._client, this.name, id);
  }

  async get(): Promise<ListResult<T>> {
    const res = await this._client._fetch(`/api/${this.name}`);
    return (await res.json()) as ListResult<T>;
  }

  async search(options: SearchOptions): Promise<ListResult<T>> {
    const res = await this._client._fetch(`/api/${this.name}/_search`, {
      method: "POST",
      body: JSON.stringify(options),
    });
    return (await res.json()) as ListResult<T>;
  }

  async bulk(operations: BulkOperation[]): Promise<BulkResult> {
    const res = await this._client._fetch(`/api/${this.name}/_bulk`, {
      method: "POST",
      body: JSON.stringify({ operations }),
    });
    return (await res.json()) as BulkResult;
  }

  where(field: string, op: WhereOperator, value: unknown): QueryBuilder<T> {
    return new QueryBuilder<T>(this._client, this.name).where(field, op, value);
  }

  orderBy(field: string, direction?: OrderDirection): QueryBuilder<T> {
    return new QueryBuilder<T>(this._client, this.name).orderBy(field, direction);
  }

  limit(n: number): QueryBuilder<T> {
    return new QueryBuilder<T>(this._client, this.name).limit(n);
  }

  offset(n: number): QueryBuilder<T> {
    return new QueryBuilder<T>(this._client, this.name).offset(n);
  }

  fields(...names: string[]): QueryBuilder<T> {
    return new QueryBuilder<T>(this._client, this.name).fields(...names);
  }

  onSnapshot(callback: (event: SnapshotEvent<T>) => void): () => void {
    return new QueryBuilder<T>(this._client, this.name).onSnapshot(callback);
  }
}

export class DocumentRef<T> {
  /** @internal */
  private readonly _client: ArStoreClient;
  private readonly _collection: string;
  readonly id: string;

  constructor(client: ArStoreClient, collection: string, id: string) {
    this._client = client;
    this._collection = collection;
    this.id = id;
  }

  async get(): Promise<T & { id: string }> {
    const res = await this._client._fetch(
      `/api/${this._collection}/${this.id}`,
    );
    return (await res.json()) as T & { id: string };
  }

  async update(data: Partial<T>): Promise<UpdateResult> {
    const res = await this._client._fetch(
      `/api/${this._collection}/${this.id}`,
      {
        method: "PATCH",
        body: JSON.stringify(data),
      },
    );
    return (await res.json()) as UpdateResult;
  }

  async set(data: T): Promise<UpdateResult> {
    const res = await this._client._fetch(
      `/api/${this._collection}/${this.id}`,
      {
        method: "PUT",
        body: JSON.stringify(data),
      },
    );
    return (await res.json()) as UpdateResult;
  }

  async delete(): Promise<DeleteResult> {
    const res = await this._client._fetch(
      `/api/${this._collection}/${this.id}`,
      { method: "DELETE" },
    );
    return (await res.json()) as DeleteResult;
  }
}
