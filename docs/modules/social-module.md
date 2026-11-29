# 好友与社交模块 README

## 模块功能说明

好友与社交模块负责学习圈关系链建立、好友申请审核、备注与屏蔽管理、隐私/通知设置、私聊会话以及学习排行与能力对比。

主要能力：

- 按用户名搜索用户并发送好友申请
- 接受或拒绝好友申请
- 获取好友列表、申请列表及删除好友
- 设置好友备注与屏蔽好友
- 读取/更新隐私与通知偏好（排行榜可见性、学习进度共享、是否允许好友申请等）
- 获取好友学习排行榜与双人学习对比
- 好友私聊会话列表、消息收发、未读清空与会话删除

---

## 前端页面

- `/friends`：`frontend/src/views/Friends.vue`（好友列表、搜索添加、申请处理、排行与隐私设置）
- `/profile/:userId`：`frontend/src/views/FriendProfile.vue`（好友主页与学习数据对比）
- `/chat`：`frontend/src/views/Chat.vue`（好友私聊界面）

对应前端状态与 API：`frontend/src/stores/friendStore.ts`、`frontend/src/stores/chatStore.ts`、`frontend/src/api/friend.ts`、`frontend/src/api/friendCompare.ts`、`frontend/src/api/chat.ts`、`frontend/src/api/settings.ts`。

---

## 主要接口/API

### 1. 好友接口 (`/api/friends`)

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/friends/search` | 搜索用户 |
| POST | `/api/friends/request` | 发送好友申请 |
| POST | `/api/friends/accept` | 接受好友申请 |
| POST | `/api/friends/reject` | 拒绝好友申请 |
| GET | `/api/friends/list` | 获取已通过好友列表 |
| GET | `/api/friends/requests` | 获取待处理好友申请列表 |
| DELETE | `/api/friends/:friendId` | 删除好友关系 |
| POST | `/api/friends/remark` | 设置好友备注名 |
| POST | `/api/friends/block` | 屏蔽指定好友 |
| GET | `/api/friends/settings` | 获取好友隐私偏好 |
| PUT | `/api/friends/settings` | 更新好友隐私偏好 |
| GET | `/api/friends/ranking` | 获取好友学习排行榜 |
| GET | `/api/friends/compare/:friendId` | 与指定好友进行学习数据对比 |

### 2. 私聊接口 (`/api/chat`)

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/chat/messages/:friendId` | 获取与指定好友的聊天消息 |
| POST | `/api/chat/send` | 发送私聊消息 |
| GET | `/api/chat/conversations` | 获取当前用户的会话列表 |
| POST | `/api/chat/read/:conversationId` | 标记会话消息为已读并清零未读计数 |
| DELETE | `/api/chat/conversation/:conversationId` | 删除会话 |

### 3. 通用社交与通知设置 (`/api/settings`)

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/settings` | 获取当前用户 `UserSettings` 配置 |
| PUT | `/api/settings` | 更新隐私与通知设置 |

---

## 数据结构/数据库设计

### Friendship (`server/modules/Friendship.js`)

```js
{
  userId: String,
  friendId: String,
  status: 'pending' | 'accepted' | 'blocked',
  remark: String,
  createTime: Date,
  updateTime: Date
}
// 索引: { userId: 1, status: 1 }, { friendId: 1, status: 1 }
```

### FriendRequest (`server/modules/FriendRequest.js`)

```js
{
  fromUserId: String,
  toUserId: String,
  status: 'pending' | 'accepted' | 'rejected',
  message: String,
  createTime: Date,
  updateTime: Date
}
// 索引: { toUserId: 1, status: 1 }, { fromUserId: 1, status: 1 }
```

### ChatConversation & ChatMessage

- **`server/modules/ChatConversation.js`**：
  ```js
  {
    participants: [ObjectId],     // ref: 'User'
    lastMessage: ObjectId,        // ref: 'ChatMessage'
    lastMessageTime: Date,
    unreadCount: Map<String, Number>
  }
  // 内置方法: updateUnreadCount(userId), markAsRead(userId)
  ```
- **`server/modules/ChatMessage.js`**：
  ```js
  {
    fromUserId: ObjectId,         // ref: 'User'
    toUserId: ObjectId,           // ref: 'User'
    content: String,              // maxlength: 1000
    messageType: 'text' | 'image' | 'voice',
    isRead: Boolean,
    readAt: Date
  }
  ```

### UserSettings (`server/modules/UserSettings.js`)

```js
{
  userId: String,                 // unique
  privacy: {
    showInRanking: Boolean,
    showProgressToFriends: Boolean,
    allowFriendRequest: Boolean,
    showOnlineStatus: Boolean
  },
  notification: {
    rankingChange: Boolean,
    friendActivity: Boolean,
    friendRequest: Boolean
  },
  updateTime: Date
}
```

---

## 核心逻辑说明

- **申请到成友流转**：发出申请先写入 `FriendRequest`；对方接受后同步写入/更新双向认可所需的 `Friendship` 记录，列表只查 `status = 'accepted'`。
- **隐私控制边界**：好友排行与学习对比在查询好友学习统计前，会结合 `UserSettings.privacy`（如 `showInRanking`、`showProgressToFriends`）决定展示范围。
- **未读计数管理**：`ChatConversation` 通过 `unreadCount` Map 维护参与者维度未读数，并在进入会话调用 `/read/:conversationId` 时批量更新 `ChatMessage.isRead = true`。

---

## 与其他模块的关系

- **用户模块**：提供用户信息、头像展示与登录态身份校验。
- **复习与学习报告模块 / 单词模块**：提供学习时长、累计词汇、连续学习天数等排行与对比维度数据。
