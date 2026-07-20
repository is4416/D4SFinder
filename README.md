# SearchFiles

バックエンドに **D4S** を使用したファイル検索用ローカルWebアプリです

## 構成

- Program.exe      : D4S サーバー
- Front            : フロントエンド
- Json             : JsonDirectoryTree
- D4S              : バックエンドのソース
- app              : 実行用アプリ
- OpenFolderDialog : OpenFolderDialog のソース

## D4S API

### 組み込み

- getSeparator   : GET  - セパレータ文字を取得
- executeProcess : POST - 外部アプリケーションを起動 (`path`, `args`)
- saveToFile     : POST - テキストを保存 (`data`, `path`)
- loadFromFile   : POST - ファイルを読み込む (`path`)

### 追加

- createDirectoryTree     : POST - ディレクトリ構造から JSON ツリーを作成 (`path`)
- createDirectoryTreeDiff : POST - JSON ツリーを差分更新 (`path`, `json`)
- getIcon                 : GET  - ファイルアイコンを取得 (`path`, `size`)

## 外部アプリケーション

- `explorer`
- `app/OpenFolderDialog.exe`

## フロントエンド

- hyperapp
- hyperapp-is
