import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const root = fileURLToPath(new URL('.', import.meta.url));
const core = fileURLToPath(new URL('../StampImages.Core.Js', import.meta.url));

export default defineConfig(({ command, isPreview }) => ({
  root,
  base: './',
  server: {
    host: 'localhost',
    port: 3000,
    strictPort: true,
    fs: { allow: [root, core] },
    https: command === 'serve' && !isPreview ? readLocalCertificate() : undefined,
  },
}));

function readLocalCertificate() {
  const folder = process.env.STAMPIMAGES_OFFICE_CERT_DIR ?? join(homedir(), '.office-addin-dev-certs');
  try {
    return {
      cert: readFileSync(join(folder, 'localhost.crt')),
      key: readFileSync(join(folder, 'localhost.key')),
    };
  } catch (error) {
    throw new Error('Run npm run certs to set up the localhost HTTPS certificate.', { cause: error });
  }
}
