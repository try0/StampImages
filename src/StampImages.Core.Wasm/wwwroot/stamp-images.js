import { dotnet } from './_framework/dotnet.js';

let stampExports;

async function loadStampExports() {
  const { getAssemblyExports, getConfig } = await dotnet.create();
  const exports = await getAssemblyExports(getConfig().mainAssemblyName);
  return exports.StampImages.Core.Wasm.Program;
}

function normalizeText(text) {
  return typeof text === 'string' ? { value: text } : text;
}

export async function createStampPngBytes(stamp, { font = new Uint8Array() } = {}) {
  if (stamp === null || typeof stamp !== 'object' || Array.isArray(stamp)) {
    throw new TypeError('A stamp object is required.');
  }
  if (!(font instanceof Uint8Array)) {
    throw new TypeError('font must be a Uint8Array.');
  }

  const request = JSON.stringify({
    ...stamp,
    text: normalizeText(stamp.text),
    topText: normalizeText(stamp.topText),
    middleText: normalizeText(stamp.middleText),
    bottomText: normalizeText(stamp.bottomText),
  });
  const api = await (stampExports ??= loadStampExports());
  return api.CreateStampPng(request, font);
}

export async function createStampPng(stamp, options) {
  const png = await createStampPngBytes(stamp, options);
  return new Blob([png], { type: 'image/png' });
}
