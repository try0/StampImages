# Excel 用 StampImages アドイン（Office.js）

Excel のリボンに **StampImages** タブを追加します。**スタンプ設定**を開くと、日付印・丸印・角印を編集してプレビューできます。スタンプの設定はアドインを実行するブラウザーまたは WebView に保存します。スタンプ画像は [StampImages.Core.Js](../StampImages.Core.Js) が端末内で生成します。

文字サイズは日付印の上段・中段・下段ごとに指定できます。丸印・角印では文字欄の横で変更できます。Excel 上での画像全体の大きさは **押印サイズ (pt)** で調整します。

- セル範囲を選択して **スタンプ貼り付け** を実行します。タスクペインのボタンやセルの右クリックメニューからも押印できます。
- PNG のコピーと保存はタスクペインから実行できます。クリップボードへの書き込みは Excel を実行する環境の権限に依存します。

## 配置先を登録する

押印したいセル範囲または図形を選んで、タスクペインの **配置先**を開きます。

- **このブック**を選んで **選択位置を登録**すると、ブックに配置先が記録されます。登録後はブックを保存してください。
- **グローバル**を選んで **選択位置を登録**すると、ブック名とシート名のルールを指定できます。初期値は登録元の名前との完全一致です。各条件を **すべて・一致・含む・はじまる・終わる・正規表現に一致**から選べます。登録後も一覧の **編集**から変更できます。

たとえばブック名を **含む** `請求書`、シート名を **はじまる** `承認` にすると、両方に合うシートに適用されます。照合には Excel が返すブック名（拡張子を含む場合はそのまま）とシート名を使い、大文字と小文字を区別しません。正規表現は `^承認\d+$` のように `/` で囲まず入力します。

グローバルの配置先は、同じブラウザーまたは Excel の WebView プロファイル内で共有されます。セル範囲は同じ番地、図形は同じ名前を使います。行や列を挿入した場合は、登録したセル番地を確認してください。**一括押印**は表示中のシートに合う両方の登録先を使い、同じ配置先には一度だけ押します。

## Windows 版 Excel で試す

Node.js 20.19 以降の 20 系、または 22.12 以降で、このディレクトリから実行します。

```sh
npm ci
npm run certs
npm start
```

`npm ci` と `npm run certs` は初回のセットアップです。`npm run certs` は Microsoft の開発用証明書を生成し、`https://localhost` を信頼するための設定を行います。既存の証明書を使う場合は、`localhost.crt` と `localhost.key` のあるフォルダーを `STAMPIMAGES_OFFICE_CERT_DIR` に指定できます。

`npm start` は `https://localhost:3000` の開発サーバーを用意し、`public/manifest.xml` を読み込んだテスト用ブックをデスクトップ版 Excel で開きます。テストを終えたら `npm stop` で開発ツールの登録を解除します。 [Microsoft の開発ツール](https://learn.microsoft.com/en-us/office/dev/add-ins/testing/test-debug-non-local-server)

初回は **StampImages → スタンプ設定**で日付や名前を入力し、シートでセルを選んで **スタンプ貼り付け** を実行します。アドインは `ExcelApi 1.14` と `SharedRuntime 1.1` を使います。図形を選んでリボンまたはタスクペインから押印・登録するには `ExcelApi 1.19` が必要です。右クリックからの押印はセルが対象です。 [Excel API の対応表](https://learn.microsoft.com/ja-jp/javascript/api/requirement-sets/excel/excel-api-requirement-sets)・[共有ランタイムの対応表](https://learn.microsoft.com/ja-jp/javascript/api/requirement-sets/common/shared-runtime-requirement-sets)

手動で読み込む場合は `npm run dev` でサーバーを起動し、`public/manifest.xml` を使います。Windows デスクトップ版は信頼済みの共有フォルダー カタログ、Excel for the web は **マイ アドインのアップロード**から読み込めます。 [Windows の手順](https://learn.microsoft.com/ja-jp/office/dev/add-ins/testing/create-a-network-shared-folder-catalog-for-task-pane-and-content-add-ins)・[Web の手順](https://learn.microsoft.com/ja-jp/office/dev/add-ins/testing/sideload-office-add-ins-for-testing)

## ビルドと配布

### GitHub Pages で公開する

1. アドインと TypeScript コアのソース、`.github/workflows/deploy-excel-addin-pages.yml` を GitHub の既定ブランチに反映します。
2. リポジトリの **Settings → Pages → Build and deployment → Source** で **GitHub Actions** を選びます。 [GitHub の手順](https://docs.github.com/ja/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
3. **Actions → Deploy Excel add-in to GitHub Pages → Run workflow** を実行します。Pages に設定された公開 URL を使って、配布用マニフェストを生成します。
4. デプロイ結果に表示される URL の末尾に `/manifest.xml` を付けて、配布用マニフェストを取得します。`try0/StampImages` の既定の Pages URL では `https://try0.github.io/StampImages/manifest.xml` です。この XML を Microsoft 365 管理センターで配布するか、試用する Excel にサイドロードします。

公開用ファイルを手元で生成する場合は、このディレクトリで `npm run build:pages -- https://try0.github.io/StampImages/` を実行します。出力先は `dist/` です。ほかの HTTPS サーバーに公開する場合も、その公開 URL を引数に指定できます。`npm run validate` は開発用マニフェストを、`npx office-addin-manifest validate dist/manifest.xml` は生成した配布用マニフェストを Microsoft の検証サービスに送信して確認します。

### 配布 ZIP から Windows 版 Excel に追加する

1. 公開先から `StampImages.Excel.Windows.zip` をダウンロードして展開します。`try0/StampImages` の既定の公開先では `https://try0.github.io/StampImages/StampImages.Excel.Windows.zip` です。
2. Excel を閉じ、展開したフォルダーを PowerShell で開いて、次のコマンドを実行します。

   ```powershell
   powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Register-StampImagesExcel.ps1
   ```

   ローカルに展開した場合は、自分のアカウントに読み取りを許可した共有フォルダーを初回に作ります。Windows の管理者確認が表示されたら承認してください。共有フォルダーに展開した場合は、その共有パスを登録します。実行ポリシーの指定は、この起動に適用されます。
3. Excel を開き、**ホーム → アドイン → 詳細設定 → 共有フォルダー**から **StampImages** を追加します。 [Microsoft の Windows 向け手順](https://learn.microsoft.com/ja-jp/office/dev/add-ins/testing/create-a-network-shared-folder-catalog-for-task-pane-and-content-add-ins)
