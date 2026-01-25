import { fileURLToPath, URL } from 'node:url'
// import dts from 'vite-plugin-dts'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import cssInjectedByJsPlugin from 'vite-plugin-css-injected-by-js'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    vueDevTools(),
    // dts({
    //   tsconfigPath: './src/tsconfig.json',
    //   outDir: 'dist/types',
    //   include: ['src/**/*.ts'],
    //   exclude: ['**/*.test.ts', '**/*.spec.ts'],
    //   rollupTypes: true,
    //   insertTypesEntry: true,
    // }),
    cssInjectedByJsPlugin(),
    tailwindcss(),
  ],
  build: {
    lib: {
      entry: 'src/main.ts',
      name: 'VibeAI',
      fileName: 'vibeai',
      formats: ['es', 'umd', 'iife'],
    },
    sourcemap: true,
    emptyOutDir: true,
    outDir: 'dist',
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5175,
    open: true,
  },
})
