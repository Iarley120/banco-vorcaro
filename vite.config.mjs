import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: {
    host: true,
    port: 5173,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    assetsInlineLimit: 0,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('@supabase')) return 'vendor-supabase';
          if (id.includes('lucide')) return 'vendor-icons';
          if (id.includes('jsqr')) return 'vendor-qr-scan';
          if (id.includes('qrcode')) return 'vendor-qr-render';
          if (id.includes('@fontsource')) return 'vendor-fonts';
          return 'vendor';
        },
      },
    },
  },
});
