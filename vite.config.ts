import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `--mode preview` builds a single self-contained page that runs without a server.
export default defineConfig(({ mode }) => ({
  root: 'web',
  plugins: [
    react(), tailwind(),
    ...(mode === 'preview' ? [{
      name: 'browser-backend', enforce: 'pre' as const,
      async resolveId(this: any, id: string, importer?: string) {
        if (/^\.\.?\/backend$/.test(id) && importer) return this.resolve(`${id}.browser`, importer, { skipSelf: true });
        if (/^firebase\//.test(id)) return '\0no-firebase';
      },
      load: (id: string) => (id === '\0no-firebase' ? 'export default {}' : undefined),
    }, viteSingleFile()] : []),
  ],
  build: { outDir: mode === 'preview' ? '../dist-preview' : '../dist', emptyOutDir: true },
  server: { proxy: { '/api': 'http://localhost:8080' } },
}));
