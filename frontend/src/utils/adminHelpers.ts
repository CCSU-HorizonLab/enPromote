export interface PaginationMeta {
  page: number
  pageSize: number
  total: number
  totalPages: number
}

export function getApiErrorMessage(error: unknown, fallback = '操作失败，请稍后重试'): string {
  const resMsg = (error as { response?: { data?: { message?: string } } })?.response?.data?.message
  if (typeof resMsg === 'string' && resMsg.trim()) return resMsg
  const errMsg = (error as { message?: string })?.message
  if (typeof errMsg === 'string' && errMsg.trim() && !errMsg.startsWith('Request failed')) {
    return errMsg
  }
  return fallback
}

// 兼容经过 apiResponseMiddleware + request.ts 转换后的扁平响应，以及原始分页对象。
export function extractPagedData<T>(responseBody: unknown, defaultPageSize = 20): {
  items: T[]
  pagination: PaginationMeta
} {
  const body = (responseBody && typeof responseBody === 'object' ? responseBody : {}) as Record<string, any>
  const rawData = body.data

  let items: T[] = []
  let pagination: Partial<PaginationMeta> | undefined

  if (Array.isArray(rawData)) {
    items = rawData
    pagination = body.pagination
  } else if (rawData && typeof rawData === 'object' && Array.isArray(rawData.items)) {
    items = rawData.items
    pagination = rawData.pagination || body.pagination
  }

  return {
    items,
    pagination: {
      page: pagination?.page ?? 1,
      pageSize: pagination?.pageSize ?? defaultPageSize,
      total: pagination?.total ?? items.length,
      totalPages: pagination?.totalPages ?? (items.length ? 1 : 0)
    }
  }
}

export function extractArrayData<T>(responseBody: unknown): T[] {
  const body = (responseBody && typeof responseBody === 'object' ? responseBody : {}) as Record<string, any>
  if (Array.isArray(body.data)) return body.data
  if (body.data && Array.isArray(body.data.items)) return body.data.items
  return []
}

export function formatAdminDateTime(value?: string | null): string {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('zh-CN')
}

export function formatAdminDate(value?: string | null): string {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('zh-CN')
}
