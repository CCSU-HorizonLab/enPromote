import request from '@/utils/request'

// 限定日志类型，避免前端拼出后端不支持的日志接口地址。
export type AdminLogType = 'combined' | 'error' | 'access'

// 日志接口统一返回 success、message 和 data 三个字段。
interface ApiEnvelope<T> {
  success: boolean
  message: string
  data: T
  hasMore?: boolean
}

// 通过统一查询接口组合类型、关键词、日期和级别筛选，并按需扩展读取范围。
export function getAdminLogs(params: {
  type: AdminLogType
  keyword: string
  from: string
  to: string
  level: string
  lines: number
}) {
  return request.get<ApiEnvelope<string[]>>('/logs/query', {
    params: {
      type: params.type,
      keyword: params.keyword || undefined,
      from: params.from || undefined,
      to: params.to || undefined,
      level: params.level || undefined,
      lines: params.lines
    }
  })
}

// 单个日志文件的清理结果；bytesAfter 用来确认文件确实被重写。
export interface AdminLogCleanFile {
  name: string
  entriesRemoved: number
  entriesKept: number
  bytesBefore: number
  bytesAfter: number
}

// 清理接口返回保留天数、截止时间和逐文件明细。
export interface AdminLogCleanResult {
  daysToKeep: number
  cutoff: string
  totalRemoved: number
  files: AdminLogCleanFile[]
}

// 清理保留天数之前的日志，仅 admin 可调用。
export function cleanAdminLogs(daysToKeep: number) {
  return request.post<ApiEnvelope<AdminLogCleanResult>>('/logs/clean', { daysToKeep })
}
