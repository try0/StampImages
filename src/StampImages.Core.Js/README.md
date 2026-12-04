# StampImages.Core.Js

丸印、角印、日付印（三分割丸印）をブラウザーで生成する TypeScript ライブラリーです。Canvas 2D で透過 PNG を生成します。Office やサーバーは不要です。

## 単体で試す

Node.js 20.19 以降の 20 系、または 22.12 以降で、このディレクトリから実行します。

```sh
npm ci
npm run dev
```

Vite が表示する URL を開くと、スタンプを編集してプレビューし、PNG で保存できます。`npm run build:demo` で静的サイトを `dist-demo/` に出力し、`npm run preview` で確認できます。

## ライブラリーとして使う

`npm run build` で ESM (`dist/stamp-images.js`) と TypeScript の型定義を出力します。ワークスペースやローカル依存に追加した場合は `@stampimages/core` として import できます。ブラウザーの `<script type="module">` からは、出力した ESM を相対 URL で直接 import できます。

```ts
import { createStampPng, createStampPngBase64, renderStamp } from '@stampimages/core';
import type { Stamp } from '@stampimages/core';

const stamp: Stamp = {
  kind: 'three-area-circle',
  topText: '営業部',
  middleText: { value: '2026.12.04', size: 30 },
  bottomText: '山田',
  edge: 'double',
};

const canvas = document.createElement('canvas');
renderStamp(stamp, canvas);
document.body.append(canvas);

const png = await createStampPng(stamp); // image/png の Blob
const base64 = await createStampPngBase64(stamp); // Data URL の接頭辞なし
```

`kind` が `circle` または `rectangle` の場合は `text` で文字を指定します。`orientation: 'vertical'` にすると文字を縦に並べ、スタンプの枠に収まるように必要に応じて縮小します。共通設定で、色、余白、塗りつぶし、二重線、反時計回りの回転、`noise` と `grunge` の加工を指定できます。加工の模様を固定するには `seed` を指定します。

`width` と `height` には、余白を除いたスタンプの幅と高さをピクセル単位で指定します。既定値では余白込みで 256 × 256 px になります。三分割丸印の円には本体の短辺を使います。角印と楕円印は回転に合わせて出力サイズを調整します。

描画にはブラウザーの Canvas 2D または Web Worker の `OffscreenCanvas` が必要です。フォントとアンチエイリアスは実行環境に依存し、.NET 版とピクセル単位では一致しません。Web フォントを指定する場合は、呼び出し側で読み込みが完了してから描画してください。加工用のかすれ模様は描画時に生成します。
