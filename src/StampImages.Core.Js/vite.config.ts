import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => ({
  base: './',
  build: mode === 'demo'
    ? { outDir: 'dist-demo' }
    : {
        lib: {
          entry: 'src/index.ts',
          formats: ['es'],
          fileName: () => 'stamp-images.js',
        },
      },
}));
