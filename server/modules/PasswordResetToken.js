const mongoose = require('mongoose');

/**
 * 一次性密码重置凭证。
 *
 * 为什么需要这张表：
 * - 旧实现只凭“邮箱 + 新密码”就能重置，任何人知道邮箱即可改密；
 * - 验证码校验通过后签发一个随机 token，重置接口必须带上它；
 * - 数据库只保存 token 的 SHA-256 哈希，即使数据库泄露也无法直接使用；
 * - expiresAt 上的 TTL 索引让过期记录自动清理。
 */
const passwordResetTokenSchema = new mongoose.Schema({
    // 凭证所属用户；重置时按它找到要改密码的账号。
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    // 签发时的邮箱，用于和重置请求里的 contact 做一致性校验。
    contact: {
        type: String,
        default: ''
    },
    // 只存哈希，不存明文 token。
    tokenHash: {
        type: String,
        required: true,
        unique: true
    },
    // 过期时间；TTL 索引到期后自动删除文档。
    expiresAt: {
        type: Date,
        required: true
    },
    // 使用时间；非 null 表示已经被消费，不能再用。
    usedAt: {
        type: Date,
        default: null
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
}, { versionKey: false });

// 按用户批量清理/作废凭证。
passwordResetTokenSchema.index({ userId: 1 });
// MongoDB TTL 索引：expiresAt 过期后自动删除文档，避免表无限增长。
passwordResetTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('PasswordResetToken', passwordResetTokenSchema);
