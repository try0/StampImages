# StampImages.Core.Wasm

ブラウザーの JavaScript から既存の C#／SkiaSharp 版を呼び出し、透過 PNG を生成します。丸印、角印、三分割丸印に対応します。

## ビルドと配置

リポジトリのルートから次のコマンドを実行します。初回は .NET 10 SDK と `wasm-tools` が必要です。

```sh
cd src/StampImages.Core.Wasm
dotnet workload restore
dotnet publish -c Release
```

`bin/Release/net10.0/publish/wwwroot/` の内容を、利用するサイトの静的ファイルとして配信します。`stamp-images.js` と `_framework/` の位置関係を保ち、`.wasm` は `application/wasm` で配信します。

## JavaScript から呼び出す

以下は発行物をサイトの `/stampimages/` に配置した例です。

```js
import { createStampPng } from '/stampimages/stamp-images.js';

const response = await fetch('/fonts/stamp.ttf');
if (!response.ok) throw new Error('フォントを読み込めませんでした');
const font = new Uint8Array(await response.arrayBuffer());

const png = await createStampPng({
  kind: 'three-area-circle',
  topText: '営業部',
  middleText: { value: '2026.12.04', size: 20 },
  bottomText: '山田',
  edge: 'double',
}, { font });

document.querySelector('img').src = URL.createObjectURL(png);
```

`createStampPng` は `Promise<Blob>`、`createStampPngBytes` は同じ引数で `Promise<Uint8Array>` を返します。スタンプに文字を入れる場合は、その文字を収録した TTF または OTF を `font` として渡します。1 回の呼び出しにつき 1 書体を使います。文字を入れない場合は第 2 引数を省略できます。

- 共通項目は `width`、`height`、`margin: { horizontal, vertical }`、`color`（`#RRGGBB`）、`filled`、`edge`（`single` または `double`）、`edgeWidth`、`doubleEdgeOffset`、`rotation`、`effects`（`noise`、`grunge`）です。省略時は C# 版の既定値を使います。
- 余白と回転を含む PNG の幅・高さは、それぞれ最大 4096 ピクセルです。二重線の間隔は、内側の線がスタンプに収まるように `doubleEdgeOffset` で指定します。
- `kind: 'circle'` または `'rectangle'` では `text` と `orientation`（`horizontal` または `vertical`）を指定できます。角印では `cornerRadius` も指定できます。
- `kind: 'three-area-circle'` では `topText`、`middleText`、`bottomText`、`dividerWidth`、`topBottomTextOffset` を指定できます。各テキスト欄は文字列または `{ value, size }` を受け取ります。
