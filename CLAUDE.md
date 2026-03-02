# arstore-sdk

EasyDB サーバー（arstore）用のフロントエンド SDK。
GitHub リポジトリ: arschool-co-jp/arstore-sdk（public）

## 技術スタック

- **言語**: TypeScript 5.x
- **バンドラ**: tsup
- **ランタイム**: ブラウザ / Node.js（ESM / CJS 両対応）

## 開発

```bash
npm install
npm run build    # ビルド
npm run dev      # watch モード
```

## SDK の利用

```bash
npm install github:arschool-co-jp/arstore-sdk
```

## 注意事項

- このリポジトリは public。機密情報をコミットしないこと
- サーバー側（arstore）と同時に開発する場合は `npm link` でローカルリンクする
