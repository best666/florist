export function getAppTitle(): string {
  const title = (import.meta.env.VITE_APP_TITLE ?? '').trim()
  return title.length > 0 ? title : '植愈日记'
}

export function getApiBaseUrl(): string {
  const base = (import.meta.env.VITE_SERVER_BASEURL ?? '').trim() || '/api'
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
