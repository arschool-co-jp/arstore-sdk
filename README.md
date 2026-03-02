# arstore-sdk

arstore (スキーマレス BaaS) 用フロントエンド SDK。

## インストール

```bash
npm install github:arschool-co-jp/arstore-sdk
```

## 基本的な使い方

### クライアント作成

```ts
import { createClient } from "arstore-sdk";

const client = createClient({
  endpoint: "https://arstore.arspark.jp",
  apiKey: "your-api-key",
});
```

Nginx 経由など WebSocket パスが `/ws` の場合は `wsEndpoint` を明示指定する:

```ts
const client = createClient({
  endpoint: "https://arstore.arspark.jp",
  apiKey: "your-api-key",
  wsEndpoint: "wss://arstore.arspark.jp/ws",
});
```

### ドキュメント作成

```ts
const result = await client.collection("todos").add({
  title: "Buy milk",
  done: false,
});
console.log(result.id); // "64a..."
```

### ドキュメント取得

```ts
// 単一
const doc = await client.collection("todos").doc("64a...").get();

// 一覧
const list = await client.collection("todos").get();
console.log(list.data); // [{ _id, title, done, ... }, ...]
```

### ドキュメント更新

```ts
// 部分更新 (PATCH)
await client.collection("todos").doc("64a...").update({ done: true });

// 全置換 (PUT)
await client.collection("todos").doc("64a...").set({ title: "Updated", done: true });
```

### ドキュメント削除

```ts
await client.collection("todos").doc("64a...").delete();
```

### クエリ

```ts
const results = await client.collection("users")
  .where("age", ">=", 18)
  .where("city", "==", "Tokyo")
  .orderBy("_createdAt", "desc")
  .limit(10)
  .get();
```

対応演算子: `==`, `!=`, `>`, `>=`, `<`, `<=`, `in`, `not-in`, `array-contains`, `array-contains-any`, `matches`

### リアルタイム購読

```ts
const unsubscribe = client.collection("todos")
  .orderBy("_createdAt", "asc")
  .onSnapshot((event) => {
    console.log(event.data);           // 全ドキュメント
    console.log(event.changeType);     // "snapshot" | "insert" | "update" | "delete"
    console.log(event.changedDocument); // 変更されたドキュメント (初回 snapshot では undefined)
  });

// 購読解除
unsubscribe();
```

### コレクション一覧

```ts
const collections = await client.collections();
// [{ name: "todos", count: 5 }, ...]
```

### 一括操作

```ts
const result = await client.collection("todos").bulk([
  { action: "insert", document: { title: "Task A" } },
  { action: "update", id: "64a...", document: { done: true } },
  { action: "delete", id: "64b..." },
]);
```

## ライセンス

MIT
