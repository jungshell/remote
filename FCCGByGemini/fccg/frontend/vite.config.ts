import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
const buildStamp =
  process.env.VITE_BUILD_STAMP ||
  new Date().toISOString().slice(0, 19).replace('T', ' ') + ' UTC';

export default defineConfig(({ command }) => ({
  define: {
    __BUILD_STAMP__: JSON.stringify(buildStamp),
  },
  plugins: [react()],
  // 배포 빌드에서만 console.log/info/debug 제거 (warn/error는 유지)
  esbuild: command === 'build' ? { pure: ['console.log', 'console.info', 'console.debug'] } : undefined,
  server: {
    proxy: {
      '/api': 'http://localhost:4000',
    },
    hmr: {
      overlay: true,
    },
    watch: {
      usePolling: true,
      interval: 100,
    },
    // 빠른 반영을 위한 설정
    strictPort: false,
    open: false,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom'],
          chakra: ['@chakra-ui/react', '@chakra-ui/icons'],
          router: ['react-router-dom'],
          state: ['zustand'],
          youtube: ['react-youtube'],
          charts: ['recharts']
        }
      }
    },
    chunkSizeWarningLimit: 1000,
    sourcemap: false,
    minify: 'esbuild',
    target: 'es2015',
    cssCodeSplit: true,
    reportCompressedSize: true,
  },
  optimizeDeps: {
    include: ['react', 'react-dom', '@chakra-ui/react', 'react-router-dom', 'zustand']
  }
}))
