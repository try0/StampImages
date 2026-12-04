import { copyFile, readFile, writeFile } from 'node:fs/promises';

const [baseUrl] = process.argv.slice(2);
if (!baseUrl || !URL.canParse(baseUrl)) {
  throw new Error('Usage: npm run build:pages -- <GitHub Pages HTTPS base URL>');
}

const url = new URL(baseUrl);
if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
  throw new Error('The GitHub Pages base URL must use HTTPS and contain no credentials, query, or fragment.');
}

const developmentOrigin = 'https://localhost:3000';
const publishedBase = `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
const xmlBase = publishedBase.replaceAll('&', '&amp;');
const manifestPath = new URL('../dist/manifest.xml', import.meta.url);
const manifest = await readFile(manifestPath, 'utf8');
if (!manifest.includes(`${developmentOrigin}/`)) {
  throw new Error('The built manifest does not contain the expected development URL.');
}

await writeFile(manifestPath, manifest.replaceAll(`${developmentOrigin}/`, () => `${xmlBase}/`));
await copyFile(new URL('../../../LICENSE', import.meta.url), new URL('../dist/LICENSE', import.meta.url));
for (const script of ['Register-StampImagesExcel.cmd', 'Register-StampImagesExcel.ps1']) {
  await copyFile(new URL(script, import.meta.url), new URL('../dist/' + script, import.meta.url));
}
console.log(`Pages manifest: ${publishedBase}/manifest.xml`);
