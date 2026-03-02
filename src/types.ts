/** SDK クライアント初期化オプション */
export interface ArStoreClientOptions {
  /** REST API エンドポイント URL */
  endpoint: string;
  /** API キー */
  apiKey: string;
  /** リクエストタイムアウト (ms)。デフォルト: 10000 */
  timeout?: number;
  /** WebSocket エンドポイント URL。省略時は endpoint から自動生成 */
  wsEndpoint?: string;
}

/** 一覧取得結果 */
export interface ListResult<T> {
  data: T[];
  total: number;
  limit: number;
  offset: number;
}

/** ドキュメント作成結果 */
export interface CreateResult {
  id: string;
  createdAt: string;
}

/** ドキュメント更新結果 */
export interface UpdateResult {
  id: string;
  updatedAt: string;
}

/** ドキュメント削除結果 */
export interface DeleteResult {
  id: string;
  deleted: boolean;
}

/** 高度な検索オプション */
export interface SearchOptions {
  filter?: Record<string, unknown>;
  sort?: Record<string, 1 | -1>;
  limit?: number;
  offset?: number;
  fields?: string[];
}

/** バルク操作 */
export interface BulkOperation {
  action: "insert" | "update" | "delete";
  id?: string;
  document?: Record<string, unknown>;
}

/** バルク操作結果 */
export interface BulkResult {
  results: Array<{
    action: string;
    id?: string;
    success: boolean;
    error?: string;
  }>;
}

/** コレクション情報 */
export interface CollectionInfo {
  name: string;
  count: number;
}

/** リアルタイム購読イベント */
export interface SnapshotEvent<T> {
  data: T[];
  changeType?: "snapshot" | "insert" | "update" | "delete";
  changedDocument?: T;
}

/** Where 演算子 */
export type WhereOperator =
  | "=="
  | "!="
  | ">"
  | ">="
  | "<"
  | "<="
  | "in"
  | "not-in"
  | "array-contains"
  | "array-contains-any"
  | "matches";

/** ソート方向 */
export type OrderDirection = "asc" | "desc";

/** SDK エラー */
export class ArStoreError extends Error {
  constructor(
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = "ArStoreError";
  }
}

/** 内部: クエリ条件 */
export interface WhereClause {
  field: string;
  op: WhereOperator;
  value: unknown;
}

/** 内部: クエリパラメータ */
export interface QueryParams {
  wheres: WhereClause[];
  orderByField?: string;
  orderByDirection?: OrderDirection;
  limitValue?: number;
  offsetValue?: number;
  fieldsList?: string[];
}
