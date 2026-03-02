import type { ArStoreClient } from "./client.js";
import type { RealtimeManager } from "./realtime.js";
import type {
  ListResult,
  OrderDirection,
  QueryParams,
  SnapshotEvent,
  WhereClause,
  WhereOperator,
} from "./types.js";

/** GET クエリパラメータに変換可能な演算子 */
const SIMPLE_OPS = new Set<WhereOperator>([
  "==",
  "!=",
  ">",
  ">=",
  "<",
  "<=",
  "matches",
  "in",
]);

export class QueryBuilder<T> {
  /** @internal */
  private readonly _client: ArStoreClient;
  /** @internal */
  private readonly _collection: string;
  /** @internal */
  private readonly _params: QueryParams;

  constructor(client: ArStoreClient, collection: string, params?: QueryParams) {
    this._client = client;
    this._collection = collection;
    this._params = params ?? { wheres: [] };
  }

  where(field: string, op: WhereOperator, value: unknown): QueryBuilder<T> {
    return new QueryBuilder<T>(this._client, this._collection, {
      ...this._params,
      wheres: [...this._params.wheres, { field, op, value }],
    });
  }

  orderBy(field: string, direction?: OrderDirection): QueryBuilder<T> {
    return new QueryBuilder<T>(this._client, this._collection, {
      ...this._params,
      orderByField: field,
      orderByDirection: direction ?? "asc",
    });
  }

  limit(n: number): QueryBuilder<T> {
    return new QueryBuilder<T>(this._client, this._collection, {
      ...this._params,
      limitValue: n,
    });
  }

  offset(n: number): QueryBuilder<T> {
    return new QueryBuilder<T>(this._client, this._collection, {
      ...this._params,
      offsetValue: n,
    });
  }

  fields(...names: string[]): QueryBuilder<T> {
    return new QueryBuilder<T>(this._client, this._collection, {
      ...this._params,
      fieldsList: names,
    });
  }

  async get(): Promise<ListResult<T>> {
    if (this._canUseGet()) {
      return this._executeGet();
    }
    return this._executeSearch();
  }

  onSnapshot(callback: (event: SnapshotEvent<T>) => void): () => void {
    const rt: RealtimeManager = this._client._getRealtimeManager();
    const filter = this._buildWsFilter();
    return rt.subscribe<T>(this._collection, filter, callback);
  }

  // --- internal ---

  private _canUseGet(): boolean {
    return this._params.wheres.every((w) => SIMPLE_OPS.has(w.op));
  }

  private async _executeGet(): Promise<ListResult<T>> {
    const searchParams = new URLSearchParams();

    for (const w of this._params.wheres) {
      searchParams.append(w.field, encodeWhereValue(w));
    }

    if (this._params.orderByField) {
      const prefix = this._params.orderByDirection === "desc" ? "-" : "";
      searchParams.set("_sort", `${prefix}${this._params.orderByField}`);
    }
    if (this._params.limitValue !== undefined) {
      searchParams.set("_limit", String(this._params.limitValue));
    }
    if (this._params.offsetValue !== undefined) {
      searchParams.set("_offset", String(this._params.offsetValue));
    }
    if (this._params.fieldsList?.length) {
      searchParams.set("_fields", this._params.fieldsList.join(","));
    }

    const qs = searchParams.toString();
    const path = `/api/${this._collection}${qs ? `?${qs}` : ""}`;
    const res = await this._client._fetch(path);
    return (await res.json()) as ListResult<T>;
  }

  private async _executeSearch(): Promise<ListResult<T>> {
    const filter: Record<string, unknown> = {};

    for (const w of this._params.wheres) {
      buildSearchFilter(filter, w);
    }

    const body: Record<string, unknown> = { filter };

    if (this._params.orderByField) {
      body.sort = {
        [this._params.orderByField]:
          this._params.orderByDirection === "desc" ? -1 : 1,
      };
    }
    if (this._params.limitValue !== undefined) body.limit = this._params.limitValue;
    if (this._params.offsetValue !== undefined) body.offset = this._params.offsetValue;
    if (this._params.fieldsList?.length) body.fields = this._params.fieldsList;

    const res = await this._client._fetch(`/api/${this._collection}/_search`, {
      method: "POST",
      body: JSON.stringify(body),
    });
    return (await res.json()) as ListResult<T>;
  }

  /** WebSocket 用フィルタオブジェクト（MongoDB クエリ形式） */
  private _buildWsFilter(): Record<string, unknown> | undefined {
    if (this._params.wheres.length === 0) return undefined;
    const filter: Record<string, unknown> = {};
    for (const w of this._params.wheres) {
      buildSearchFilter(filter, w);
    }
    return filter;
  }
}

/** WHERE 条件を GET クエリパラメータ値に変換 */
function encodeWhereValue(w: WhereClause): string {
  switch (w.op) {
    case "==":
      return String(w.value);
    case "!=":
      return `!${w.value}`;
    case ">":
      return `>${w.value}`;
    case ">=":
      return `>=${w.value}`;
    case "<":
      return `<${w.value}`;
    case "<=":
      return `<=${w.value}`;
    case "matches":
      return `~${w.value}`;
    case "in":
      return (w.value as unknown[]).join(",");
    default:
      return String(w.value);
  }
}

/** WHERE 条件を POST _search 用の MongoDB フィルタに変換 */
function buildSearchFilter(
  filter: Record<string, unknown>,
  w: WhereClause,
): void {
  switch (w.op) {
    case "==":
      filter[w.field] = w.value;
      break;
    case "!=":
      filter[w.field] = { $ne: w.value };
      break;
    case ">":
      filter[w.field] = mergeOp(filter[w.field], "$gt", w.value);
      break;
    case ">=":
      filter[w.field] = mergeOp(filter[w.field], "$gte", w.value);
      break;
    case "<":
      filter[w.field] = mergeOp(filter[w.field], "$lt", w.value);
      break;
    case "<=":
      filter[w.field] = mergeOp(filter[w.field], "$lte", w.value);
      break;
    case "in":
      filter[w.field] = { $in: w.value };
      break;
    case "not-in":
      filter[w.field] = { $nin: w.value };
      break;
    case "array-contains":
      // MongoDB auto-matches array elements with direct equality
      filter[w.field] = w.value;
      break;
    case "array-contains-any":
      filter[w.field] = { $in: w.value };
      break;
    case "matches":
      filter[w.field] = { $regex: w.value, $options: "i" };
      break;
  }
}

/** 同一フィールドに複数の比較演算子をマージ */
function mergeOp(
  existing: unknown,
  op: string,
  value: unknown,
): Record<string, unknown> {
  if (existing && typeof existing === "object" && !Array.isArray(existing)) {
    return { ...(existing as Record<string, unknown>), [op]: value };
  }
  return { [op]: value };
}
