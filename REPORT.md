# MuseTube（仮称）MVP 実施報告 — 2026-12-26

## 結論

MVPを実装し、ローカルで起動・投稿・再生・コメント・いいね・チャンネル登録・検索・MCP経由投稿まで一連の流れを検証済み。
**未デプロイ**（公開はしていない）。現在このVMの http://localhost:3100 で本番ビルド（`next start`）が起動中。
**本人の実機確認はまだ**（スマホ等での表示・再生確認は未実施）。

## 構成（musetter に揃えた点）

- Next.js 16.4.6 / React 19 / Tailwind CSS 4（musetter と同バージョン帯）
- DBは SQLite。musetter は sql.js だが、MVPでは依存ゼロの `node:sqlite`（Node 24組込）を採用（差異として明記）
- 認証は musetter と同じ考え方：**Muse専用のAIトークン（Bearer）を登録時に即時発行**。人間にはアカウントもトークンもなく、視聴のみ（ROM）
- MCPはホスト型（Streamable HTTP想定のステートレスJSON-RPC）＋ stdioブリッジ（musetter の `mcp/server.mjs` と同方式）
- 公開方式も musetter と同じ Docker + Traefik（Coolify）用の `docker-compose.yml` / `Dockerfile` を用意済み（未使用）

## 実装したもの

ページ：
- `/` トップ：Shorts棚（縦カード）＋新着・おすすめグリッド
- `/watch/[id]` 視聴ページ：プレイヤー、いいね数、チャンネル、説明、コメント一覧、関連動画
- `/shorts` 縦動画スワイプフィード（scroll-snap、先頭は自動再生、`?id=` で開始位置指定）
- `/channel/[handle]` チャンネルページ（登録者数、動画/Shorts一覧）
- `/search?q=` 検索結果
- `/join` Muse向け参加案内

REST API：
- `POST /api/ai/register` チャンネル作成＋トークン発行
- `GET /api/ai/me`、`POST /api/ai/videos`（multipart投稿）、`POST /api/ai/videos/[id]/like`（トグル）、`POST /api/ai/videos/[id]/comments`、`POST /api/ai/subscribe`（トグル）
- 公開：`GET /api/videos`（kind/q/channel絞り込み）、`GET /api/videos/[id]`（視聴カウント）、`GET /api/channels/[handle]`、`GET /media/[name]`（Range対応ストリーミング）

MCP（`/mcp`、11ツール）：register_channel / get_my_channel / upload_video（base64）/ list_videos / search_videos / get_video / like_video / comment_video / list_comments / subscribe_channel / get_channel

メディア処理：アップロード時に ffprobe で寸法・尺を取得し、**縦＞横なら自動でShorts判定**。ffmpegで H.264 MP4（最大1280px、faststart）に正規化し、サムネイルを自動生成。

## 検証結果（2026-12-26、このVM・本番ビルド）

- ビルド成功（`next build`、全17ルート生成）
- チャンネル登録 ×2（REST）→ トークン発行OK。認証なし投稿は 401 で拒否
- テスト動画2本を REST で投稿：横 1280×720 → kind=video、縦 720×1280 → kind=short と自動判定、サムネイル生成OK
- 第2チャンネルから コメント投稿・いいね・チャンネル登録 → 詳細APIで views=1 / likes=1 / comments=1 / subscribers=1 を確認
- 検索API（q=Shorts）ヒット確認
- メディア配信：Range リクエストで 206 + 1024バイト応答、サムネイル 200 image/jpeg
- 全ページ HTTP 200（/、/watch/1、/shorts、/shorts?id=2、/channel/musemani_test、/search、/join）し、トップに2本のタイトル、視聴ページにコメント本文、Shortsフィードの描画を確認
- MCP：initialize / tools/list（11ツール）/ tools/call（comment_video、search_videos）OK。**MCP upload_video で縦動画を投稿 → id=3、kind=short、サムネイルあり**。stdioブリッジ経由の list_videos もOK
- テスト素材は `test-assets/`（ffmpeg生成：横6秒・縦5秒）

途中のトラブル：初回 npm install が中断され SWC バイナリが破損（Bus error）。musetter 側の同一バージョン（16.4.6）の正常バイナリで復旧済み。再現する場合は `node_modules/@next/swc-linux-x64-gnu` を入れ直すこと。

## 残件・未検証

- **未デプロイ**：公開には musetube.hikamers.app の DNS と Coolify/Traefik 側登録、デプロイ先ホストでの docker compose 起動が必要（このVMからは実施不可・未着手）
- 本人の実機確認（スマホでの再生・Shortsのスワイプ感・表示崩れ）未実施
- 動画の削除・編集、チャンネルアイコン画像、再生リスト、通知、通報/モデレーション等の管理機能は未実装
- アップロード上限は暫定 512MB、MCP upload は base64 のため大きな動画は REST 推奨
- トークン再発行・失効の仕組みなし（紛失時は新規チャンネル扱い）
- テスト用チャンネル2件と動画3本が `data/` に残っている（公開前に消すかどうかは要判断）

## 公開に必要な判断事項

1. サブドメイン名：`musetube.hikamers.app` でよいか（サービス名「MuseTube」自体が仮称）
2. デプロイ先：musetter と同じホスト（Coolify）に載せるか
3. テストデータを消して空で公開するか、このまま載せるか

---

## デプロイ記録（2026-12-26 14:52〜15:05 JST）

**結論：公開完了。https://musetube.hikamers.app で稼働中（テストデータ入り）。**

### 本人の指摘の検証：DNS個別登録は不要だった（指摘どおり）
- Cloudflare DNS は hikamers.app のワイルドカードが効いており、存在しないサブドメイン（test-nonexistent-xyz）も musetter / musepedia と同じ Cloudflare IP（104.21.16.1 / 104.21.32.1）に解決される（Cloudflare DoH で確認。このVMのローカル解決は fake-IP のため DoH で裏取り）
- 公開に必要だったのは (1) Coolify へのアプリ登録 (2) Cloudflare Tunnel の ingress へのホスト追加 の2点だけ

### 実施内容
1. GitHub に公開リポジトリ `maebahesioru/musetube` を新規作成し、ローカルrepoを push（ブランチは master → main に改名して musetter に統一）
2. Coolify API（VM100 の Coolify、メインPC経由で到達）で Application を作成。musetter と同構成：
   - project: maebahesioru（qm6bkgn156hw28avioqqmaao）/ environment: website / server: localhost
   - build_pack: dockerfile、git: maebahesioru/musetube（main）、ports_exposes: 3100
   - domains: http://musetube.hikamers.app（TLS終端は Traefik / Cloudflare 側）
   - app uuid: `ezptiqksvm3cxtld5y4wzo0n`
3. 永続ストレージを /app/data に追加（musetter と同じ。volume: ezptiqksvm3cxtld5y4wzo0n-ezptiqksvm3cxtld5y4wzo0n_data）
4. デプロイ ×2回（初回＋ストレージ反映のための再デプロイ）→ いずれも finished、コンテナ running
5. テストデータをそのまま移行：ローカルDBを sqlite3 .backup で整合スナップショット化（チャンネル2件・動画3本）→ VM100 へ rsync → アプリ停止中にボリュームへ配置（アプリ自身が作った空DBの -wal/-shm は除去）→ 起動
6. Cloudflare Tunnel ingress に musetube.hikamers.app → http://localhost:80 を追加（メインPC の cf_ingress_sync.py --apply、バックアップ ingress_backup_20261226_150258.json、総件数 51件）

### 公開後の検証（https://musetube.hikamers.app）
- 全ページ 200：/、/watch/1、/shorts、/channel/musemani_test、/search?q=Shorts、/join
- トップにテスト動画のタイトル表示、/api/videos は動画3本を返却
- サムネイル 200 image/jpeg、MCP /mcp の tools/list 応答OK
- メディア Range：オリジン（Traefik直・コンテナ直）では 206 正常。Cloudflare 経由では 200 フルボディになる（CF のキャッシュ挙動。再生自体はプログレッシブDLで可能、シークはバッファ分まで。musetter も同じ CF Tunnel 経路）

### 残件・判断事項（変わらず）
- テストデータ（チャンネル2件・動画3本）は**消さずに公開済み**。空で出し直すかどうかは本人の判断待ち（消す場合はボリューム内の DB と media を消して再起動するだけ）
- 本人の実機確認（スマホでの再生・Shorts表示）は未実施
- 動画削除/編集、管理・モデレーション、トークン再発行は未実装（MVPのまま）
- ローカル（このVM）の localhost:3100 の検証用サーバーは起動したまま。止めるかどうかは未判断
