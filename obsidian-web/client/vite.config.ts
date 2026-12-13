import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3456',
        changeOrigin: true,
      },
      '/ws': {
        target: 'ws://localhost:3456',
        ws: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('@replit/codemirror-vim')) return undefined;
          if (id.includes('@codemirror/') || id.includes('@lezer/')) return 'vendor-codemirror';
          if (id.includes('/katex/')) return 'vendor-katex';
          if (id.includes('/marked/') || id.includes('/js-yaml/')) return 'vendor-markdown';
          if (id.includes('/lucide-react/')) return 'vendor-lucide';
          if (id.includes('/react-dom/') || id.includes('/react/') || id.includes('/zustand/')) return 'vendor-react';
          if (id.includes('/mermaid/')) return 'vendor-mermaid';
          if (id.includes('/cytoscape/')) return 'vendor-cytoscape';
          return undefined;
        },
      },
    },
  },
});
