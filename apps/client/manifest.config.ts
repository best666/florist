import path from 'node:path'
import process from 'node:process'
import { defineManifestConfig } from '@uni-helper/vite-plugin-uni-manifest'
import { loadEnv } from 'vite'

function resolveMode(): string {
  const args = process.argv.slice(2)
  const modeIndex = args.findIndex(argument => argument === '--mode')

  if (modeIndex >= 0) {
    return args[modeIndex + 1] ?? 'development'
  }

  return args.includes('build') ? 'production' : 'development'
}

const env = { ...loadEnv(resolveMode(), path.resolve(process.cwd(), 'env'), ''), ...process.env }
const appTitle = env.VITE_APP_TITLE || '植愈日记'
const appId = env.VITE_UNI_APPID || '__UNI__FLORIST'
const weixinAppId = env.VITE_WX_APPID || 'wx25e01532b4aea040'

export default defineManifestConfig({
  name: appTitle,
  appid: appId,
  description: '植愈日记',
  versionName: '0.2.0',
  versionCode: '2',
  transformPx: false,
  h5: {
    router: {
      base: process.env.VITE_APP_PUBLIC_BASE || '/',
    },
    devServer: {
      port: Number(process.env.VITE_APP_PORT || 9000),
    },
  },
  'mp-weixin': {
    appid: weixinAppId,
    setting: {
      urlCheck: false,
      es6: true,
      minified: true,
      enhance: true,
    },
    optimization: {
      subPackages: true,
    },
    usingComponents: true,
    mergeVirtualHostAttributes: true,
  },
  uniStatistics: {
    enable: false,
  },
  vueVersion: '3',
})
