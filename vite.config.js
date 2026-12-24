import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: { port: 5173, strictPort: false, watch: { ignored: ['**/tools/**'] } },
  build: { target: 'es2022', assetsDir: 'bundles', chunkSizeWarningLimit: 1500 },
  plugins: [{
    name: 'preload-drive',
    apply: 'build',
    transformIndexHtml(_, { bundle }) {
      // Fetch the game code at low priority during the film's head start.
      // start.js still controls when the module executes and requests scene assets.
      const game = Object.values(bundle).find(chunk => chunk.facadeModuleId?.endsWith('/src/main.js'));
      if (game) return [{
        tag: 'link', injectTo: 'head',
        attrs: { rel: 'modulepreload', href: './' + game.fileName, crossorigin: '', fetchpriority: 'low' },
      }];
    },
  }],
});
