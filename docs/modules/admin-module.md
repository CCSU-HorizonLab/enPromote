# 后台管理、日志与审计模块 README

## 模块功能说明

后台管理、日志与审计模块为系统管理员与运营人员提供全局数据观测、账号生命周期管控、服务器日志巡检及敏感操作留痕能力。

核心能力：

- **角色分层权限控制**：区分 `admin`（管理员，全量读写与清理权）与 `manager`（运营人员，后台数据与日志只读权）
- **后台全局概览统计**：实时聚合用户总量、正常账号数、今日新注册、今日活跃学习人数及累计学习词数
- **用户检索与账号启停**：按用户名/邮箱/手机模糊检索用户、查看章节通关明细，并支持管理员启用/禁用普通用户
- **运行日志巡检与清理**：倒序读取 Winston (`error.log` / `combined.log`) 与 Morgan (`access.log`) 日志、按日期/级别/关键词搜索，并支持按天数清理历史日志
- **结构化审计日志**：将敏感管理操作永久落库到 MongoDB `AdminAuditLog` 集合，支持多条件筛选追溯
- **运维脚本工具**：提供多角色种子账号初始化（`seedUsers.js`）与存量老用户默认值补齐（`migrateLegacyUserFields.js`）

---

## 前端页面

| 路由路径 | 页面组件 | 权限要求 | 说明 |
| --- | --- | --- | --- |
| `/admin` | `frontend/src/views/AdminDashboard.vue` | `admin` / `manager` | 运营概况卡片、用户列表分页搜索、用户详情弹窗、启停账号操作弹窗 |
| `/admin/logs` | `frontend/src/views/AdminLogs.vue` | `admin` / `manager` | 错误/访问/组合日志浏览，可按关键词、日期范围和级别筛选，并逐步加载最近最多 1000 行 |
| `/admin/audit` | `frontend/src/views/AdminAuditLogs.vue` | `admin` / `manager` | 管理员敏感操作审计追踪表（按动作、操作人、目标 ID、日期范围筛选） |

对应前端 API 封装：

- `frontend/src/api/admin.ts`
- `frontend/src/api/adminLogs.ts`
- `frontend/src/api/adminAudit.ts`

---

## 主要接口/API

### 1. 后台管理接口 (`/api/admin`)

全局经过 `requireAdminOrManager` 校验，写操作额外经过 `requireAdmin` 校验：

| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/admin/users` | `admin` / `manager` | 分页查询用户列表（支持 `search` 匹配用户名/邮箱/手机号，隐藏密码等敏感字段） |
| GET | `/api/admin/stats` | `admin` / `manager` | MongoDB 聚合查询全局概况与今日学习/注册统计 |
| GET | `/api/admin/audit-logs` | `admin` / `manager` | 分页检索审计日志（支持 `action`、`operator`、`targetId`、`from`、`to`） |
| GET | `/api/admin/users/:userId` | `admin` / `manager` | 获取指定用户的完整学习统计与 `chapters` 详情 |
| PATCH | `/api/admin/users/:userId/status` | `admin` | 启用/禁用普通用户（`active` / `disabled`），接收 `reason` 并写入审计库 |
| GET | `/api/admin/ai-config` | `admin` / `manager` | 获取统一 AI 网关当前激活模型与各提供商脱敏配置状态 |
| PUT | `/api/admin/ai-config` | `admin` | 更新全站默认文本模型、AVG 模型及各提供商配置覆盖并写入审计库（密钥脱敏不落审计正文） |

状态修改接口约束：
- 不允许管理员禁用/修改自身账号状态（返回 `403`）。
- 仅允许修改普通用户（`role === 'user'`），禁止通过该接口调整 `admin` 或 `manager` 状态。

### 2. 运行日志接口 (`/api/logs` 与 `/logs`)

统一经过 `requireAdminOrManager`；日志清理接口额外校验 `requireAdmin`：

| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/logs/errors` | `admin` / `manager` | 获取最近 N 行错误日志 |
| GET | `/api/logs/access` | `admin` / `manager` | 获取最近 N 行访问日志 |
| GET | `/api/logs/combined` | `admin` / `manager` | 获取最近 N 行组合日志 |
| GET | `/api/logs/query` | `admin` / `manager` | 组合查询日志类型、关键词、日期范围及级别；单次扫描 1~1000 行并返回是否有更早记录 |
| GET | `/api/logs/search` | `admin` / `manager` | 按 `keyword` 与日志类型检索 |
| GET | `/api/logs/stats` | `admin` / `manager` | 获取日志体积与条目统计 |
| GET | `/api/logs/date/:date` | `admin` / `manager` | 按日期过滤 `combined` 日志 |
| GET | `/api/logs/level/:level` | `admin` / `manager` | 按日志级别过滤日志 |
| POST | `/api/logs/clean` | `admin` | 按保留天数 `daysToKeep`（1~365 整数）清理旧日志及轮转归档，并记录审计日志 |

审计日志日期筛选只接受有效的 `YYYY-MM-DD` 日期；开始日期晚于结束日期或日期格式无效时返回 `400`。目标 ID 按完整值精确筛选。

---

## 数据结构/数据库设计

### AdminAuditLog

文件：`server/modules/AdminAuditLog.js`

```js
{
  operatorId: ObjectId,      // ref: 'User'
  operatorUsername: String,  // 操作人用户名快照，防止改名/删号后无法追溯
  action: String,            // 如 'ADMIN_UPDATE_USER_STATUS' | 'ADMIN_UPDATE_AI_CONFIG' | 'CLEAN_OLD_LOGS'
  targetType: String,        // 如 'user' | 'ai_config' | 'log'
  targetId: String,
  reason: String,            // 操作原因（最长 200 字）
  details: Mixed,            // 动作详情，如 { status, previousStatus } 或 { daysToKeep, totalRemoved }
  ip: String,
  userAgent: String,
  method: String,
  url: String,
  success: Boolean,
  createdAt: Date
}
```

索引设计：

```js
{ createdAt: -1 }
{ operatorId: 1, createdAt: -1 }
{ action: 1, createdAt: -1 }
{ targetId: 1, createdAt: -1 }
```

---

## 核心逻辑说明

1. **前端守卫 + 后端实时查库**：
   - 前端路由守卫通过 `meta: { requiresManagementAccess: true }` 控制页面访问；
   - 后端 `server/middleware/auth.js` 每次请求管理端接口都会实时查询数据库中最新的 `role`、`status` 和 `authVersion`，不盲信登录时存入 Session 的旧状态。
2. **存量数据默认值兼容**：
   - 针对早期未写入 `role`/`status` 字段的历史用户，`/api/admin/*` 通过 `withLegacyDefaults()` 与 `$ifNull` 聚合在查询响应层统一视为 `user` / `active`。
3. **日志轮转与尾部扫描**：
   - `server/utils/logger.js` 为 `error.log`、`combined.log` 和 `access.log` 配置了 5MB 单文件轮转与最多 5 份归档；
   - `server/utils/logViewer.js` 支持从文件尾部倒序分块读取，`cleanOldLogs()` 同时清理主日志文件及其轮转归档（如 `combined1.log`、`error2.log`）中早于截止时间的完整条目（连带多行堆栈一起保留/移除）。
4. **先审计再响应 / 同步落审计库**：
   - `server/utils/auditLog.js` 封装 `recordAuditLog(req, action, payload)`，由 `PATCH /api/admin/users/:userId/status` 与 `POST /api/logs/clean` 同步等待写入后再返回成功。

---

## 运维与初始化脚本

### 1. 初始化多角色种子账号 (`server/scripts/seedUsers.js`)

配置清单位于 `server/config/seedAccounts.js`，预置 3 个角色账号：

| 用户名 | 角色 | 默认邮箱 | 开发环境默认密码 | 生产环境环境变量 |
| --- | --- | --- | --- | --- |
| `admin-local-test` | `admin` | `admin-local-test@example.com` | `000000` | `SEED_ADMIN_PASSWORD` |
| `manager` | `manager` | `manager@example.com` | `Manager@123456` | `SEED_MANAGER_PASSWORD` |
| `a` | `user` | `a@example.com` | `000000` | `SEED_USER_PASSWORD` |

常用命令（在 `server/` 目录执行）：

```bash
npm run seed:users                                  # 开发环境：幂等创建缺失账号
npm run seed:users:reset                            # 开发环境：修正角色状态并重置密码（同步递增 authVersion）
node scripts/seedUsers.js --allow-production        # 生产环境/Docker：强制校验三个 SEED_*_PASSWORD 非空
```

### 2. 存量老用户字段补齐 (`server/scripts/migrateLegacyUserFields.js`)

```bash
cd server && npm run migrate:legacy-users
```

---

## 与其他模块的关系

- **用户模块**：依赖 `User.role`、`User.status`、`User.authVersion` 及 `User.studyHistory` 实现权限判定与后台统计。
- **所有业务接口**：`logger.js` 的 `accessLogStream` 与 `logApiError` 记录全站请求与异常日志，供 `/admin/logs` 巡检。
