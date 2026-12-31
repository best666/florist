import path from 'node:path'
import process from 'node:process'
import Uni from '@uni-helper/plugin-uni'
import UniManifest from '@uni-helper/vite-plugin-uni-manifest'
import UniPages from '@uni-helper/vite-plugin-uni-pages'
import UnoCSS from 'unocss/vite'
import AutoImport from 'unplugin-auto-import/vite'
import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => {
  const isProduction = mode === 'production'

  return {
    envDir: './env',
    base: process.env.VITE_APP_PUBLIC_BASE || '/',
    plugins: [
      UniManifest(),
      UniPages({
        dts: 'src/uni-pages.d.ts',
      }),
      Uni(),
      UnoCSS({ mode: 'per-module' }),
      AutoImport({
        imports: ['vue', 'pinia', 'uni-app'],
        dts: 'src/auto-import.d.ts',
        vueTemplate: true,
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(process.cwd(), 'src'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: Number(process.env.VITE_APP_PORT || 9000),
    },
    build: {
      sourcemap: false,
      target: 'es2018',
      cssCodeSplit: true,
      reportCompressedSize: false,
      minify: isProduction ? 'terser' : false,
      ...(isProduction
        ? {
            terserOptions: {
              compress: {
                drop_console: true,
                drop_debugger: true,
              },
              mangle: true,
              format: {
                comments: false,
              },
            },
          }
        : {}),
    },
  }
})
