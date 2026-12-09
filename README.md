# calbou(筋トレ栄養管理 PWA)

筋トレをする人向けの、栄養・体組成の記録アプリ。サーバーはなく、記録は端末内(IndexedDB)にだけ保存されます。
AI機能は、利用者が各自の **Gemini APIキーを持ち込む(BYOK)** 形です。

公開先: https://calbou.shosem.com(GitHub Pages。`main` へのpushで自動デプロイ)
仕様の元: `claude-prompt-v2.md`

> 医療・栄養の助言ではありません。18歳未満の方、摂食障害の傾向がある方は使わないでください。
> 現状有姿・無保証で提供します。詳しい文面はアプリ内の規約(`src/lib/legalText.ts`)にあります。

## 使い方(iPhone / iPad)
1. Safariで公開URLを開き、**ホーム画面に追加**して、ホーム画面のアイコンから開きます。
   Safariのタブ・Xなどのアプリ内ブラウザとホーム画面アプリは保存領域が別のため、前者では案内画面だけを表示します。
2. 初回セットアップで、規約への同意 → プロフィール・目標・活動量の入力 → (任意)APIキーの設定を行います。
   目標カロリーとPFCが自動計算されます。
3. 「食事」タブで、手入力 / マイ食品 / 履歴コピー / AI解析で記録します。ホームでは体重のクイック入力もできます。
4. 「設定」タブから、**14日ごと**を目安にバックアップ(`data.json`)を書き出し、iCloud Drive などに保存してください。

使い方の詳細は、アプリ内の「使い方ガイド」にあります。

## 機能
- ホーム / 食事 / 体組成 / グラフ / 設定の5タブ
- 食事記録(手入力・マイ食品・履歴コピー)、PFCと日ごとの集計
- 体重・体組成の記録(体組成シートの写真読み取りに対応)とグラフ
- AIによる食事解析(写真・文章)、栄養成分表示の読み取り
- カロリー調整の提案(2週間ごとに判定。承認するまで目標は変わりません)
- バックアップの書き出し・読み込み(旧バージョンのバックアップも読み込めます)

## AI機能(Gemini無料枠)
- 利用するのは Google Gemini API の**無料枠のみ**を想定しています。APIキーは Google AI Studio で発行します。
- 課金(Billing)を有効化したプロジェクトのキーを使うと、無料枠を超えた分が有料になる可能性があります。**無料枠を使う場合は、課金を有効化しないでください。**
- 無料枠では、送信した写真・文章が Google の製品改善等に利用される場合があります。体組成シートは、氏名・会員番号が写らないように撮影してください。
- 1日の上限は 20回(`DAILY_AI_LIMIT`)。失敗した呼び出しも1回に数えます。429(上限超過)を受けたら、その日は停止します。
- 既定モデルは `gemini-3.5-flash`。無料枠の上限やモデル名は Google AI Studio で確認し、設定画面で変更できます。

## APIキーとデータの扱い
- キーの保存は**任意**です。保存する場合は、パスフレーズから鍵を作って暗号化します(PBKDF2-SHA256 60万回 + AES-GCM 256bit)。
- キーはヘッダー(`x-goog-api-key`)でのみ Google に送信します。URL・ログ・画面・バックアップには出しません。保存済みのキーを入力欄に表示することもありません。
- バックアップ(`data.json`)にキーは含まれません。「全データを消去」を実行すると、キーも消えます。
- 外部への通信は、Gemini API(`generativelanguage.googleapis.com`)だけです。外部スクリプト・CDN・広告・アクセス解析は使っていません。
- 写真は保存しません。Service Worker のキャッシュは、アプリ本体(HTML/JS/CSS/アイコン)だけです。
- 設計の根拠・残るリスクは `docs/byok-api-key-security-summary.md` にまとめています。完全に安全とは言えないため、各自のキーは各自の責任で管理してください。

## 開発
```
npm install
npm run dev      # 開発サーバー
npm test         # Vitest
npx tsc --noEmit # 型チェック
npm run build    # 型チェック + dist/ に静的ファイルを出力(CSPの <meta> もここで付与)
npm run preview  # build結果の確認
npm run icons    # アイコン再生成
```

React 19 + Vite + Dexie(IndexedDB)+ Recharts。PWAは vite-plugin-pwa。

### 変更するときの決まり
`CLAUDE.md` に、守る制約(無料で収める・キーを流出させない・XSS対策・既存データを壊さない・オリジンを共有しない)と、公開に必要な表示をまとめています。
- CSP は `vite.config.ts` の `CSP`。通信先を増やす変更は、理由を明記して確認します。
- `data.json` の形(`src/lib/backup.ts`)と Dexie のスキーマ(`src/lib/db.ts`)は、移行手順なしに変えません。
- 規約の文面を実質的に変えたら、`TERMS_VERSION` を上げます。
- UIは `docs/ui-redesign-spec.md` に従います。

## 配信
`main` へのpushで、GitHub Actions(`.github/workflows/deploy.yml`)が `dist/` を GitHub Pages にデプロイします。
専用のオリジン(`calbou.shosem.com`)で配信します。localStorage・IndexedDB を他のページと共有しないため、`shosem.github.io` 配下には置かないでください。
サーバーサイド処理はなく、有料プランは使いません。
