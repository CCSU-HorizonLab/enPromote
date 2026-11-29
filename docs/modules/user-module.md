# 用户与认证模块 README

## 模块功能说明

用户与认证模块负责全站账号生命周期、登录安全防护、邮箱验证码校验、密码找回、个人资料与章节进度状态管理：

- 用户注册（支持邮箱验证码校验：`VerificationCode`）
- 用户登录与退出（MongoDB Session 持久化 + 账号/IP 双层防爆破）
- 忘记密码与重置密码（邮箱/令牌校验 + 改密后递增 `authVersion` 踢出旧会话）
- 当前登录用户信息查询与修改（昵称、邮箱、手机、学习计划、密码修改）
- 用户头像上传（Multer 保存至 `public/avatars/`）
- 学习场景切换与整体学习进度查询
- 每日签到状态与连续天数维护

该模块是其他业务模块的基础。在 `server/app.js` 中，除 `/api/oral`、`/api/avg-test` 以及 `publicAuthRoutes` 白名单内的登录/注册/找回密码接口外，其余 `/api/*` 均经过 `requireAuth` 校验。

---

## 前端页面

- `/login`：`frontend/src/views/login_new.vue`
- `/register`：`frontend/src/views/register.vue`
- `/forgot-password`：`frontend/src/views/forgot-password.vue`
- `/reset-password`：`frontend/src/views/reset-password.vue`
- `/@branding`：`frontend/src/views/MarketingLanding.vue`（未登录访问 `/` 时自动展示）
- `/profile`：`frontend/src/views/profile.vue`
- `/checkin`：`frontend/src/views/checkin.vue`

---

## 主要接口/API

### 认证与资料接口 (`/api/auth`)

| 方法 | 路径 | 鉴权 | 说明 |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | 公开 | 用户注册（校验邮箱与验证码，默认 `role: 'user'`、`status: 'active'`） |
| POST | `/api/auth/send-email-code` | 公开 | 发送邮箱验证码（`type: 'register' \| 'reset'`，写入 `VerificationCode`） |
| POST | `/api/auth/send-code` | 公开 | 发送通用验证码 |
| POST | `/api/auth/verify-code` | 公开 | 校验验证码并更新 `isVerified` |
| POST | `/api/auth/login` | 公开 | 用户登录（带 IP 限流与账号失败锁定检查） |
| POST | `/api/auth/logout` | 需登录 | 退出登录并销毁 Session |
| POST | `/api/auth/forgot-password` | 公开 | 发起密码找回 |
| POST | `/api/auth/forgot-password-verify` | 公开 | 校验找回密码验证码并生成重置凭据 |
| POST | `/api/auth/reset-password` | 公开 | 提交新密码（同步递增 `authVersion` 并清空锁定状态） |
| GET | `/api/auth/forgot-password` | 公开 | 找回密码令牌校验兼容接口 |
| GET | `/api/auth/reset-password` | 公开 | 重置密码令牌校验兼容接口 |
| GET | `/api/auth/get-contact-from-token` | 公开 | 根据重置令牌查询关联联系方式 |
| GET | `/api/auth/info` | 需登录 | 获取当前登录用户信息（含 `role`、`status`、`chapters`、`checkIn` 等） |
| POST | `/api/auth/changeinfo` | 需登录 | 修改个人资料、学习计划、关卡状态或密码（改密会递增 `authVersion`） |
| POST | `/api/auth/upload-avatar` | 需登录 | 上传并更新用户头像 |
| POST | `/api/auth/switch-chapter` | 需登录 | 切换当前学习场景（如 `A` / `B`） |
| GET | `/api/auth/user/progress` | 需登录 | 获取用户学习统计与进度概览 |

### 签到与兼容进度接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/checkin/daily` | 每日签到，累加连续/总签到天数 |
| GET | `/api/checkin/status` | 获取当前签到状态与奖励标记 |
| GET | `/api/user/progress` | 获取跨剧情章节与学习总时长的聚合进度（`server/router/userProgress.js`） |

---

## 数据结构/数据库设计

### 1. User 模型 (`server/modules/User.js`)

```js
{
  role: 'user' | 'admin' | 'manager',
  status: 'active' | 'disabled' | 'pending',
  failedLoginAttempts: Number, // 连续登录失败次数
  lockUntil: Date | null,      // 账号临时锁定截止时间
  authVersion: Number,         // 会话版本号（改密/重置密码后自增，旧 Session 失效）
  username: String,            // required, unique
  password: String,            // bcrypt 哈希
  email: String,               // unique, sparse
  phone: String,               // unique, sparse
  isVerified: Boolean,
  avatar: String,
  cet4: {
    position: String,          // 如 'A:0'
    lastStudyTime: Date,
    learnedWords: Number,
    todayStudiedWords: Number,
    streakDays: Number,
    lastStudyDate: Date
  },
  chapters: Map,               // 按场景 ID（'A', 'B'）存储章节与 AVG Boss 战绩
  currentChapter: String,      // 默认 'A'
  totalWords: Number,
  studyHistory: [{ date: Date, words: Number }],
  planReviweWords: Number,
  planStudyWords: Number,
  question_completed: Boolean,
  ai_choose_completed: Boolean,
  checkIn: {
    lastCheckInDate: Date,
    continuousCheckInDays: Number,
    totalCheckInDays: Number,
    checkInRewards: Map
  }
}
```

`User.chapters` 每个场景条目的完整结构：

```js
{
  level: Number,               // 默认 1；黑金全通免修时置为 >= 6
  score: Number,
  completedWords: Number,
  wordP: Boolean,              // 01 词汇学习
  spellP: Boolean,             // 02 拼写练习
  listenP: Boolean,            // 03 听力训练
  customsP: Boolean,           // 04 AI 题目
  coverP: Boolean,             // 05 实战对话
  // 模块 B（AVG Boss 战）结算联动字段
  avgStars: Number,            // 最高星级 (0 ~ 3)
  avgScore: Number,            // 最高交涉分 (0 ~ 100)
  avgPrestigeTier: String,     // '' | 'assisted' | 'standard' | 'authentic' | 'black_gold'
  avgCompletedAt: Date | null,
  privilegeExempted: Boolean   // 二周目黑金通关解锁模块 A 免修直通特权
}
```

### 2. VerificationCode 模型 (`server/modules/VerificationCode.js`)

```js
{
  email: String,               // indexed
  code: String,
  type: 'register' | 'reset',
  expireTime: Date,            // 建有 TTL 自动过期索引 { expireAfterSeconds: 0 }
  isUsed: Boolean,
  createdAt: Date
}
```

---

## 核心逻辑说明

1. **会话持久化与反向代理兼容**：
   - `server/app.js` 开启 `app.set('trust proxy', 1)` 以适配 Nginx 反代获取真实 IP；
   - `express-session` 使用 `connect-mongo` 将会话存入 `MONGO_URL` 指定的 `sessions` 集合，Cookie 名称为 `sid`（`httpOnly: true`、`sameSite: 'lax'`、`secure: process.env.COOKIE_SECURE === 'true'`，确保纯 HTTP 容器部署时可正常登录）。
2. **双层登录防爆破与即时踢下线**：
   - **账号级锁定**（`auth.js`）：连续输错密码达 5 次触发 `lockUntil`（锁定 15 分钟）；
   - **IP 级限流**（`server/utils/loginThrottle.js`）：进程内维护滑动/固定窗口，同一 IP 在 10 分钟内失败达 20 次后封禁 15 分钟（解决枚举不存在用户名绕过账号锁定的问题）；
   - **会话强校验**（`server/middleware/auth.js`）：每次请求受保护接口时实时查库核对 `status === 'active'` 以及 `req.session.authVersion === user.authVersion`，被禁用账号或改密前的旧设备会话会被立即销毁并退回 `/login`。
3. **跨模块进度联通**：
   - 用户在模块 A 完成关卡后通过 `/api/auth/changeinfo` 更新 `chapters.<id>` 中的 5 个布尔位；
   - 在模块 B（`/api/avg-test/chat` 或 `/resolve-check`）结案后，后端同步更新对应章节的 `avgStars`、`avgScore`、`avgPrestigeTier` 与 `privilegeExempted`（黑金通关时自动点亮该章全部 5 关）。

---

## 与其他模块的关系

- **后台管理与审计模块**：依赖 `User.role`、`User.status` 控制管理端权限与账号启停，并通过 `seedUsers.js` 预置 `admin` / `manager` / `user` 测试账号（详见 [admin-module.md](./admin-module.md)）。
- **单词学习与闯关模块**：依赖 `User.currentChapter`、`User.cet4.position` 和 `User.chapters`。
- **复习报告与好友模块**：读取 `User.checkIn`、`User.studyHistory`、`User.totalWords` 与用户基础资料/头像。
