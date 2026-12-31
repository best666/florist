export function getAppTitle(): string {
  const title = (import.meta.env.VITE_APP_TITLE ?? '').trim()
  return title.length > 0 ? title : '植愈日记'
}

/** 小程序环境不能请求相对路径，生产构建统一走线上域名（需在微信后台配置 request/uploadFile/downloadFile 合法域名）。 */
const MP_SERVER_ORIGIN = 'https://florist.subest.top'

export function getApiBaseUrl(): string {
  let base = (import.meta.env.VITE_SERVER_BASEURL ?? '').trim() || '/api'
  // #ifdef MP-WEIXIN
  if (base.startsWith('/')) {
    base = `${MP_SERVER_ORIGIN}${base}`
  }
  // #endif
  return base.replace(/\/$/, '')
}

/**
 * 服务端返回的图片地址是 `/uploads/...` 相对路径：
 * 生产环境 nginx 同源反代直接可用；开发环境（serverBaseUrl 为绝对地址）拼服务端 origin。
 */
export function resolveMediaUrl(url: string | null | undefined): string {
  if (!url) {
    return ''
  }

  if (/^(https?:)?\/\//i.test(url) || url.startsWith('data:')) {
    return url
  }

  const base = getApiBaseUrl()
  if (base.startsWith('/')) {
    return url.startsWith('/') ? url : `/${url}`
  }

  const origin = base.replace(/\/api\/?$/, '')
  return `${origin}${url.startsWith('/') ? '' : '/'}${url}`
}
