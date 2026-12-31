// 微信小程序上传脚本：把 dist/build/mp-weixin 上传为开发版，并生成预览二维码
// 用法：
//   pnpm --filter @florist/client build:mp-weixin
//   pnpm --filter @florist/client upload:mp-weixin
// miniprogram-ci 装在 ~/.florist/tools（不占项目依赖）；上传密钥默认读 ~/.florist/private.<appid>.key
import dns from 'node:dns'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'

const appRoot = path.resolve(import.meta.dirname, '..')
const projectPath = path.join(appRoot, 'dist/build/mp-weixin')
const appid = process.env.WX_APPID || 'wx25e01532b4aea040'
const privateKeyPath = process.env.MP_PRIVATE_KEY_PATH || path.join(os.homedir(), '.florist', `private.${appid}.key`)
const pkg = JSON.parse(fs.readFileSync(path.join(appRoot, 'package.json'), 'utf8'))
const version = process.env.MP_VERSION || pkg.version
const desc = process.env.MP_DESC || `本地构建上传 ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`
const qrcodeOutputDest = process.env.MP_QR_OUTPUT || path.join(os.homedir(), '.florist', 'preview-qr.jpg')
const setting = { es6: true, es7: true, minify: true, autoPrefixWXSS: true }
// 微信后台 IP 白名单只认 IPv4；双栈网络下默认走 IPv6 会被判 invalid ip，这里固定用 IPv4 出口
dns.setDefaultResultOrder('ipv4first')

function loadCi() {
  const candidates = [
    process.env.MP_CI_PATH,
    path.join(os.homedir(), '.florist', 'tools'),
    appRoot,
  ].filter(Boolean)
  for (const dir of candidates) {
    try {
      const req = createRequire(path.join(dir, 'package.json'))
      return req('miniprogram-ci')
    }
    catch {}
  }
  throw new Error('未找到 miniprogram-ci：先执行 cd ~/.florist/tools && pnpm add miniprogram-ci')
}

if (!fs.existsSync(projectPath)) {
  console.error(`未找到构建产物 ${projectPath}，先执行 pnpm --filter @florist/client build:mp-weixin`)
  process.exit(1)
}
if (!fs.existsSync(privateKeyPath)) {
  console.error(`未找到上传密钥 ${privateKeyPath}；放到该路径或设置 MP_PRIVATE_KEY_PATH`)
  process.exit(1)
}

const ci = loadCi()
const project = new ci.Project({ appid, type: 'miniProgram', projectPath, privateKeyPath, ignores: ['node_modules/**/*'] })

const upload = await ci.upload({
  project,
  version,
  desc,
  setting,
  onProgressUpdate: (task) => {
    if (task._msg) {
      process.stdout.write(`\r上传中 ${task._msg} ${task._status === 'done' ? '100%' : `${task._percentage ?? 0}%`}   `)
    }
  },
})
const packages = (upload.subPackageInfo || []).map(p => `${p.name}:${p.size}`).join(' ')
console.log(`\n上传成功：appid=${appid} version=${version} ${packages}`)

if (process.env.MP_SKIP_PREVIEW !== '1') {
  fs.mkdirSync(path.dirname(qrcodeOutputDest), { recursive: true })
  await ci.preview({
    project,
    desc,
    setting,
    qrcodeFormat: 'image',
    qrcodeOutputDest,
    pagePath: 'pages/garden/index',
    onUpdate: () => {},
  })
  console.log(`预览二维码：${qrcodeOutputDest}`)
}
