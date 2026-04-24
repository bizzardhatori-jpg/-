/** 统一成功响应 */
export interface ApiResponse<T = unknown> {
  code: 200
  data: T
}

/** 统一错误响应 */
export interface ApiError {
  code: number        // HTTP status code (4xx/5xx)
  error: string       // 机器可读错误标识 (UPPER_SNAKE_CASE)
  message: string     // 中文用户提示（前端直接 Toast 显示）
}

/** 分页响应（admin 表格查询用） */
export interface PaginatedResponse<T = unknown> {
  code: 200
  data: {
    items: T[]
    total: number
    page: number
    pageSize: number
  }
}
