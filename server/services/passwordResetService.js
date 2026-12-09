const crypto = require('crypto');
const PasswordResetToken = require('../modules/PasswordResetToken');

// 重置凭证有效期：15 分钟。时间太长会增加被截获后的滥用窗口。
const RESET_TOKEN_TTL_MS = 15 * 60 * 1000;

// 数据库只保存哈希；查询时把用户提交的 token 做同样处理再比对。
function hashToken(token) {
    return crypto.createHash('sha256').update(String(token)).digest('hex');
}

// 邮箱比较不区分大小写，去掉首尾空格。
function normalizeContact(contact) {
    return typeof contact === 'string' ? contact.trim().toLowerCase() : '';
}

/**
 * 为某个用户签发新的重置凭证。
 * 同一用户之前未使用的凭证会先被删除，保证“最新一封邮件里的链接”才有效。
 */
async function issueResetToken(user, contact) {
    await PasswordResetToken.deleteMany({ userId: user._id });

    // 32 字节随机数，转成 64 位十六进制；明文只返回给客户端，不落库。
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

    await PasswordResetToken.create({
        userId: user._id,
        contact: contact || '',
        tokenHash: hashToken(token),
        expiresAt
    });

    return { token, expiresAt, expiresIn: RESET_TOKEN_TTL_MS };
}

/**
 * 查找仍然有效的重置凭证（只读，不消费）。
 * 用于在真正改密之前做“新旧密码是否相同”等校验，
 * 避免因为密码填错就把 token 作废。
 */
async function findValidResetToken(token, contact) {
    if (typeof token !== 'string' || !token.trim()) return null;

    const record = await PasswordResetToken.findOne({
        tokenHash: hashToken(token.trim()),
        usedAt: null,
        expiresAt: { $gt: new Date() }
    }).lean();

    if (!record) return null;

    // 如果请求里也带了 contact，必须和签发时一致，防止拿 A 的 token 改 B 的邮箱。
    const expected = normalizeContact(record.contact);
    const provided = normalizeContact(contact);
    if (provided && expected && provided !== expected) return null;

    return record;
}

/**
 * 原子地消费重置凭证：
 * 用 usedAt: null 作为条件更新，并发请求中只有一个能成功，防止同一个 token 被重放。
 */
async function consumeResetToken(token, contact) {
    const record = await findValidResetToken(token, contact);
    if (!record) return null;

    const consumed = await PasswordResetToken.findOneAndUpdate(
        { _id: record._id, usedAt: null },
        { $set: { usedAt: new Date() } },
        { new: true }
    ).lean();

    return consumed || null;
}

// 改密成功后清掉该用户所有剩余凭证（包括刚消费的这条）。
async function revokeResetTokens(userId) {
    await PasswordResetToken.deleteMany({ userId });
}

module.exports = {
    RESET_TOKEN_TTL_MS,
    issueResetToken,
    findValidResetToken,
    consumeResetToken,
    revokeResetTokens
};
