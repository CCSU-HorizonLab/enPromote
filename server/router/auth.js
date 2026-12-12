const express = require('express');
const bcrypt = require('bcrypt');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const User = require('../modules/User');
const { logger, logApiError, logUserAction } = require('../utils/logger');
const verificationCodeService = require('../services/verificationCodeService');
const passwordResetService = require('../services/passwordResetService');
const cmsContentService = require('../services/cmsContentService');
const router = express.Router();

// 配置头像上传
const avatarStorage = multer.diskStorage({
    destination: function (req, file, cb) {
        const uploadDir = path.join(__dirname, '../../public/avatars');
        console.log('上传目录:', uploadDir);
        if (!fs.existsSync(uploadDir)) {
            console.log('创建上传目录:', uploadDir);
            fs.mkdirSync(uploadDir, { recursive: true });
        }
        cb(null, uploadDir);
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + path.extname(file.originalname));
    }
});

const avatarUpload = multer({
    storage: avatarStorage,
    limits: {
        fileSize: 2 * 1024 * 1024 // 限制2MB
    },
    fileFilter: function (req, file, cb) {
        const allowedTypes = /jpeg|jpg|png|gif/;
        const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
        const mimetype = allowedTypes.test(file.mimetype);
        if (extname && mimetype) {
            return cb(null, true);
        } else {
            cb(new Error('只允许上传jpeg、jpg、png或gif格式的图片'));
        }
    }
});

const SALT_ROUNDS = 10;
const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const LOGIN_LOCK_MS = 15 * 60 * 1000;
const loginThrottle = require('../utils/loginThrottle');

// 判断是否为 bcrypt 哈希（格式 $2a$、$2b$、$2y$）
function isBcryptHash(str) {
    return typeof str === 'string' && /^\$2[aby]\$\d{2}\$/.test(str);
}

// 用户不存在时也做一次 bcrypt 比较，避免通过响应时间判断账号是否存在。
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('invalid-login-placeholder', SALT_ROUNDS);

// 登录成功后重建 session，防止会话固定攻击：
// 攻击者先给受害者一个已知的 session ID，如果登录后不换 ID，就能复用这个会话。
function regenerateSession(req) {
    return new Promise((resolve, reject) => {
        req.session.regenerate((error) => (error ? reject(error) : resolve()));
    });
}

// 显式保存 session，确保响应发出前新的 session ID 和登录态已经写入存储。
// 否则浏览器可能在保存完成前就发起下一个请求，读到旧会话。
function saveSession(req) {
    return new Promise((resolve, reject) => {
        req.session.save((error) => (error ? reject(error) : resolve()));
    });
}
// 忘记密码 - 验证邮箱验证码并返回重置页面
router.post('/forgot-password', async (req, res) => {
    try {
        const { contact, code } = req.body;

        if (!contact || !code) {
            return res.json({ code: 400, message: '邮箱和验证码不能为空' });
        }

        // 验证邮箱格式
        if (!contact.includes('@')) {
            return res.json({ code: 400, message: '请输入有效的邮箱地址' });
        }

        // 先查找用户（避免验证码被消费后才发现邮箱未注册）
        const user = await User.findOne({ email: contact });

        if (!user) {
            return res.json({ code: 400, message: '该邮箱未注册' });
        }

        // 验证验证码
        const verifyResult = await verificationCodeService.verifyCode(contact, code);
        if (!verifyResult.success) {
            return res.json({ code: 400, message: verifyResult.message });
        }

        // 验证码通过后才签发一次性重置凭证。
        // 数据库只保存 token 哈希，明文 token 只返回给本次请求的客户端。
        // 同一用户再次申请时，旧凭证会被自动作废。
        const issued = await passwordResetService.issueResetToken(user, contact);

        logUserAction(req, 'VERIFY_CODE_FORGOT_PASSWORD', { contact });
        logger.info(`用户 ${contact} 验证验证码成功，准备重置密码`);

        // 返回重置密码页面链接；真正的改密请求必须带上 data.token。
        return res.json({
            code: 200,
            message: '验证成功，请设置新密码',
            data: {
                token: issued.token,
                expiresIn: issued.expiresIn,
                resetUrl: `/reset-password?token=${issued.token}&contact=${encodeURIComponent(contact)}`,
                contact
            }
        });
    } catch (error) {
        logApiError(req, error, 500);
        return res.json({ code: 500, message: '服务器内部错误' });
    }
});

// 忘记密码 - 验证验证码（兼容前端调用 /forgot-password-verify）
router.post('/forgot-password-verify', async (req, res) => {
    try {
        const { contact, code } = req.body;

        if (!contact || !code) {
            return res.json({ code: 400, message: '邮箱和验证码不能为空' });
        }

        // 验证邮箱格式
        if (!contact.includes('@')) {
            return res.json({ code: 400, message: '请输入有效的邮箱地址' });
        }

        // 先查找用户（避免验证码被消费后才发现邮箱未注册）
        const user = await User.findOne({ email: contact });

        if (!user) {
            return res.json({ code: 400, message: '该邮箱未注册' });
        }

        // 验证验证码
        const verifyResult = await verificationCodeService.verifyCode(contact, code);
        if (!verifyResult.success) {
            return res.json({ code: 400, message: verifyResult.message });
        }

        // 这个接口是 Vue 前端实际使用的，校验通过后同样签发一次性凭证。
        const issued = await passwordResetService.issueResetToken(user, contact);

        logUserAction(req, 'VERIFY_CODE_FORGOT_PASSWORD', { contact });
        logger.info(`用户 ${contact} 验证验证码成功，准备重置密码`);

        return res.json({
            code: 200,
            message: '验证成功，请设置新密码',
            data: {
                token: issued.token,
                expiresIn: issued.expiresIn,
                contact
            }
        });
    } catch (error) {
        logApiError(req, error, 500);
        return res.json({ code: 500, message: '服务器内部错误' });
    }
});

// 重置密码 - 必须携带验证码校验通过后签发的一次性 token。
router.post('/reset-password', async (req, res) => {
    try {
        const { contact, token, password, confirmPassword } = req.body || {};

        // 没有 token 直接拒绝：这是修复“知道邮箱就能改密”的关键。
        if (typeof token !== 'string' || !token.trim()) {
            return res.json({ code: 400, message: '重置链接无效或已过期，请重新获取验证码' });
        }

        if (!password || !confirmPassword) {
            return res.json({ code: 400, message: '密码和确认密码不能为空' });
        }
        if (password.length < 6) {
            return res.json({ code: 400, message: '密码长度不能少于6位' });
        }
        if (password !== confirmPassword) {
            return res.json({ code: 400, message: '两次密码输入不一致' });
        }

        // 先只读取凭证做校验，不立即消费：
        // 如果新密码和旧密码相同，用户还能用同一个 token 重试，不必重新收验证码。
        const record = await passwordResetService.findValidResetToken(token, contact);
        if (!record) {
            return res.json({ code: 400, message: '重置链接无效或已过期，请重新获取验证码' });
        }

        const user = await User.findById(record.userId);
        if (!user) {
            // 账号已被删除：顺手清掉凭证，避免留下孤立的有效 token。
            await passwordResetService.revokeResetTokens(record.userId);
            return res.json({ code: 400, message: '重置链接无效或已过期，请重新获取验证码' });
        }

        // 检查新密码是否和旧密码相同（兼容历史明文密码）。
        const isSamePassword = isBcryptHash(user.password)
            ? await bcrypt.compare(password, user.password)
            : password === user.password;
        if (isSamePassword) {
            return res.json({ code: 400, message: '新密码不能与旧密码相同' });
        }

        // 原子消费 token：并发请求中只有一个能成功，防止同一个链接被重复使用。
        const consumed = await passwordResetService.consumeResetToken(token, contact);
        if (!consumed) {
            return res.json({ code: 400, message: '重置链接无效或已过期，请重新获取验证码' });
        }

        // 更新密码并提升 authVersion：所有已登录会话会在下一次请求时失效。
        user.password = await bcrypt.hash(password, SALT_ROUNDS);
        user.authVersion = (user.authVersion || 0) + 1;
        // 重置锁定状态，避免用户刚重置完密码却还处在登录锁定期。
        user.failedLoginAttempts = 0;
        user.lockUntil = null;
        await user.save();

        // 一个 token 只能用一次；同时清掉该用户其他未使用的重置凭证。
        await passwordResetService.revokeResetTokens(user._id);

        logUserAction(req, 'RESET_PASSWORD_SUCCESS', {
            contact: record.contact || contact,
            userId: user._id
        });
        logger.info(`用户 ${user.email || user.username} 重置密码成功`);

        return res.json({ code: 200, message: '密码重置成功' });
    } catch (error) {
        logApiError(req, error, 500);
        return res.json({ code: 500, message: '服务器内部错误' });
    }
});

// 忘记密码页面
router.get('/forgot-password', (req, res) => {
    res.sendFile(path.join(__dirname, '../public/forgot-password.html'));
});

// 获取重置密码页面
router.get('/reset-password', (req, res) => {
    const { token } = req.query;

    if (!token) {
        return res.status(400).send('缺少重置令牌');
    }

    // 在实际项目中，这里应该验证令牌的有效性
    // 简化版直接渲染重置密码页面
    res.send(`
        <!DOCTYPE html>
        <html lang="zh-CN">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>重置密码 - 英语学习平台</title>
            <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css">
            <style>
                body {
                    background-color: #f8f9fa;
                    padding-top: 50px;
                }
                .reset-password-container {
                    max-width: 400px;
                    margin: 0 auto;
                    background-color: white;
                    padding: 30px;
                    border-radius: 8px;
                    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
                }
                .form-title {
                    text-align: center;
                    margin-bottom: 20px;
                    color: #333;
                }
            </style>
        </head>
        <body>
            <div class="container">
                <div class="reset-password-container">
                    <h2 class="form-title">重置密码</h2>
                    <form id="resetPasswordForm">
                        <input type="hidden" id="token" value="${token}">
                        <div class="mb-3">
                            <label for="newPassword" class="form-label">新密码</label>
                            <input type="password" class="form-control" id="newPassword" required>
                            <div class="form-text">密码长度至少为6个字符</div>
                        </div>
                        <div class="mb-3">
                            <label for="confirmPassword" class="form-label">确认密码</label>
                            <input type="password" class="form-control" id="confirmPassword" required>
                        </div>
                        <div class="d-grid">
                            <button type="submit" class="btn btn-primary">重置密码</button>
                        </div>
                    </form>
                </div>
            </div>

            <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/js/bootstrap.bundle.min.js"></script>
            <script>
                document.getElementById('resetPasswordForm').addEventListener('submit', async function(e) {
                    e.preventDefault();

                    const token = document.getElementById('token').value;
                    const newPassword = document.getElementById('newPassword').value;
                    const confirmPassword = document.getElementById('confirmPassword').value;

                    if (newPassword !== confirmPassword) {
                        alert('两次输入的密码不一致');
                        return;
                    }

                    if (newPassword.length < 6) {
                        alert('密码长度至少为6个字符');
                        return;
                    }

                    try {
                        // 页面地址是 /api/auth/reset-password?token=...，
                        // 这里把 query 里的 token 和两次密码一起提交给 POST 接口。
                        const resetResponse = await fetch('/api/auth/reset-password', {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json'
                            },
                            body: JSON.stringify({
                                token: token,
                                password: newPassword,
                                confirmPassword: confirmPassword
                            })
                        });

                        const resetData = await resetResponse.json();

                        if (resetData.code === 200) {
                            alert('密码重置成功，请使用新密码登录');
                            window.location.href = '/login';
                        } else {
                            alert('密码重置失败: ' + resetData.message);
                        }
                    } catch (error) {
                        console.error('重置密码失败:', error);
                        alert('重置密码失败，请稍后重试');
                    }
                });
            </script>
        </body>
        </html>
    `);
});

// 获取联系方式（简化版，实际项目中应该从token中解析）
router.get('/get-contact-from-token', (req, res) => {
    const { token } = req.query;

    // 在实际项目中，这里应该解析token并返回联系方式
    // 简化版直接返回模拟数据
    res.json({
        code: 200,
        message: '获取联系方式成功',
        data: {
            contact: 'test@example.com',
            verificationCode: '123456'
        }
    });
});

router.post('/login', async (req, res) => {
    const { username, password } = req.body || {};
    // 去掉首尾空格：用户从别处复制用户名时经常带空格，之前会被当成不存在的账号。
    const loginName = typeof username === 'string' ? username.trim() : '';

    // 所有登录失败都返回同一句提示，避免泄露“账号是否存在”。
    // 注意这里保持 HTTP 200 + 业务 code：前端的 axios 拦截器会把 401
    // 当成会话过期并跳转登录页，登录接口返回 401 会造成循环跳转。
    if (!loginName || typeof password !== 'string' || !password) {
        return res.json({ code: 400, message: '用户名或密码错误' });
    }

    const clientIp = req.ip || req.socket?.remoteAddress || 'unknown';

    // 第一层：IP 级限流，先挡住明显的暴力尝试（覆盖用户名不存在的情况）。
    if (loginThrottle.isBlocked(clientIp)) {
        logUserAction(req, 'LOGIN_BLOCKED', { username: loginName, reason: 'IP 登录尝试过多' });
        return res.json({ code: 429, message: '登录尝试次数过多，请稍后再试' });
    }

    try {
        const user = await User.findOne({ username: loginName });
        const now = Date.now();

        if (!user) {
            // 仍然执行一次 bcrypt 比较，让“用户不存在”和“密码错误”的耗时接近，
            // 避免攻击者通过响应时间判断账号是否存在。
            await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
            loginThrottle.recordFailure(clientIp);
            logUserAction(req, 'LOGIN_FAILED', { username: loginName, reason: '账号或密码错误' });
            return res.json({ code: 400, message: '用户名或密码错误' });
        }

        // 第二层：账号级锁定。连续失败次数和锁定截止时间持久化在 User 上，
        // 即使服务重启也不会被清零。
        if (user.lockUntil && user.lockUntil.getTime() > now) {
            loginThrottle.recordFailure(clientIp);
            logUserAction(req, 'LOGIN_FAILED', {
                username: loginName,
                userId: user._id,
                reason: '账号已临时锁定'
            });
            return res.json({ code: 429, message: '登录尝试次数过多，请稍后再试' });
        }

        let passwordValid = false;
        let passwordNeedsMigration = false;

        if (isBcryptHash(user.password)) {
            passwordValid = await bcrypt.compare(password, user.password);
        } else if (password === user.password) {
            // 兼容历史数据里的明文密码：本次验证通过后会在下面改成 bcrypt 哈希。
            passwordValid = true;
            passwordNeedsMigration = true;
        }

        if (!passwordValid) {
            const attempts = (user.failedLoginAttempts || 0) + 1;
            const lockUntil = attempts >= MAX_FAILED_LOGIN_ATTEMPTS
                ? new Date(now + LOGIN_LOCK_MS)
                : null;

            // 用 updateOne 只更新计数字段，避免 user.save() 重新校验/写入无关字段。
            await User.updateOne(
                { _id: user._id },
                { $set: { failedLoginAttempts: attempts, lockUntil } }
            );
            loginThrottle.recordFailure(clientIp);
            logUserAction(req, 'LOGIN_FAILED', {
                username: loginName,
                userId: user._id,
                reason: '密码错误',
                attempts
            });

            if (lockUntil) {
                logger.warn(`账号 ${loginName} 连续登录失败 ${attempts} 次，已临时锁定`);
                return res.json({ code: 429, message: '登录尝试次数过多，请稍后再试' });
            }
            return res.json({ code: 400, message: '用户名或密码错误' });
        }

        // 密码正确后再检查账号状态，避免在密码错误时透露账号是否被禁用。
        const accountStatus = user.status || 'active';
        if (accountStatus !== 'active') {
            logUserAction(req, 'LOGIN_FAILED', {
                username: loginName,
                userId: user._id,
                reason: `账号状态：${accountStatus}`
            });
            return res.json({
                code: 403,
                message: accountStatus === 'disabled' ? '账号已被禁用，无法登录' : '账号当前不可登录'
            });
        }

        // 登录成功：清零失败计数（只在确实有计数时写库），必要时迁移明文密码。
        if (user.failedLoginAttempts || user.lockUntil) {
            await User.updateOne(
                { _id: user._id },
                { $set: { failedLoginAttempts: 0, lockUntil: null } }
            );
        }
        if (passwordNeedsMigration) {
            const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);
            await User.updateOne({ _id: user._id }, { $set: { password: hashedPassword } });
            logger.info(`用户 ${user.username} 密码已迁移为 bcrypt 哈希`);
        }

        // 重建 session：旧的 session ID 作废，新的 ID 携带登录态和会话版本。
        // authVersion 用于以后改密时让“其他设备”的旧会话失效。
        await regenerateSession(req);
        req.session.userid = user._id;
        req.session.isLogin = true;
        req.session.username = user.username;
        req.session.authVersion = user.authVersion || 0;
        await saveSession(req);

        loginThrottle.clear(clientIp);
        logUserAction(req, 'LOGIN_SUCCESS', { username: user.username, userId: user._id });
        logger.info(`用户登录成功: ${user.username}`);

        return res.json({ code: 200, message: '登录成功' });
    } catch (error) {
        logApiError(req, error, 500);
        return res.json({ code: 500, message: '服务器内部错误' });
    }
});

// 发送验证码
router.post('/send-code', async (req, res) => {
    try {
        const { contact, type } = req.body;

        if (!contact || !type) {
            return res.json({ code: 400, message: '邮箱和验证码类型不能为空' });
        }

        // 验证邮箱格式
        if (!contact.includes('@')) {
            return res.json({ code: 400, message: '请输入有效的邮箱地址' });
        }

        // 检查验证码类型
        if (type !== 'register' && type !== 'reset') {
            return res.json({ code: 400, message: '验证码类型必须是register或reset' });
        }

        // 注册时检查邮箱是否已被使用
        if (type === 'register') {
            const existingUser = await User.findOne({ email: contact });

            if (existingUser) {
                return res.json({ code: 400, message: '该邮箱已被注册' });
            }
        }

        // 发送验证码
        const result = await verificationCodeService.sendCode(contact, type);

        if (result.success) {
            logUserAction(req, 'SEND_CODE_SUCCESS', { contact, type });
            return res.json({ code: 200, message: result.message });
        } else {
            logUserAction(req, 'SEND_CODE_FAILED', { contact, type, reason: result.message });
            return res.json({ code: 400, message: result.message });
        }
    } catch (error) {
        logApiError(req, error, 500);
        return res.json({ code: 500, message: '服务器内部错误' });
    }
});

// 验证验证码
router.post('/verify-code', async (req, res) => {
    try {
        const { contact, code } = req.body;

        if (!contact || !code) {
            return res.json({ code: 400, message: '邮箱和验证码不能为空' });
        }

        // 验证验证码
        const result = await verificationCodeService.verifyCode(contact, code);

        if (result.success) {
            // 更新用户验证状态
            const user = await User.findOne({ email: contact });

            if (user) {
                user.isVerified = true;
                await user.save();
            }

            // 生成一个简单的token（在实际项目中应该使用JWT等安全方式）
            const token = Buffer.from(contact + ':' + Date.now()).toString('base64');

            logUserAction(req, 'VERIFY_CODE_SUCCESS', { contact });
            return res.json({ 
                code: 200, 
                message: result.message,
                data: {
                    resetUrl: `/api/auth/reset-password?token=${token}`,
                    contact: contact
                }
            });
        } else {
            logUserAction(req, 'VERIFY_CODE_FAILED', { contact, reason: result.message });
            return res.json({ code: 400, message: result.message });
        }
    } catch (error) {
        logApiError(req, error, 500);
        return res.json({ code: 500, message: '服务器内部错误' });
    }
});

// 发送邮箱验证码
router.post('/send-email-code', async (req, res) => {
    try {
        const { email, type = 'register' } = req.body;

        if (!email) {
            return res.json({ code: 400, message: '邮箱不能为空' });
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.json({ code: 400, message: '邮箱格式不正确' });
        }

        if (type !== 'register' && type !== 'reset') {
            return res.json({ code: 400, message: '验证码类型必须是register或reset' });
        }

        // 注册时：邮箱不能已被注册
        if (type === 'register') {
            const existingUser = await User.findOne({ email });
            if (existingUser) {
                return res.json({ code: 400, message: '该邮箱已被注册' });
            }
        }

        // 重置密码时：邮箱必须已注册
        if (type === 'reset') {
            const user = await User.findOne({ email });
            if (!user) {
                return res.json({ code: 400, message: '该邮箱未注册' });
            }
        }

        const result = await verificationCodeService.sendCode(email, type);

        if (result.success) {
            logger.info(`验证码已发送到邮箱: ${email}, 类型: ${type}, 验证码: ${result.code}`);
            return res.json({ code: 200, message: '验证码已发送' });
        } else {
            return res.json({ code: 400, message: result.message });
        }
    } catch (error) {
        logApiError(req, error, 500);
        return res.json({ code: 500, message: '服务器内部错误' });
    }
});

router.post('/register', async (req, res) => {
    try {
        const { username, password, email, verificationCode } = req.body;

        if (!username || !password) {
            return res.json({ code: 400, message: '用户名和密码不能为空' });
        }

        if (!email) {
            return res.json({ code: 400, message: '请提供邮箱' });
        }

        // 先检查用户名是否已存在（避免验证码被消费后才发现用户名重复）
        const existingUser = await User.findOne({ username });
        if (existingUser) {
            logUserAction(req, 'REGISTER_FAILED', { username, reason: '用户已存在' });
            return res.json({ code: 400, message: '用户已存在' });
        }

        // 验证邮箱验证码
        if (!verificationCode) {
            return res.json({ code: 400, message: '请提供验证码' });
        }

        const verifyResult = await verificationCodeService.verifyCode(email, verificationCode);
        if (!verifyResult.success) {
            return res.json({ code: 400, message: verifyResult.message });
        }

        const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);

        // 创建用户对象
        const userData = {
            username,
            password: hashedPassword,
            email,
            role: 'user',
            status: 'active'
        };

        const newUser = new User(userData);
        await newUser.save();

        logUserAction(req, 'REGISTER_SUCCESS', { username, userId: newUser._id });
        logger.info(`新用户注册成功: ${username}`);

        return res.json({ code: 200, message: '注册成功' });
    } catch (error) {
        logApiError(req, error, 500);
        return res.json({ code: 500, message: '服务器内部错误' });
    }
});

router.post('/logout', (req, res) => {
    try {
        const userId = req.session?.userid;

        req.session.destroy((err) => {
            if (err) {
                logApiError(req, err, 500);
                return res.json({ code: 500, message: '退出登录失败' });
            }

            res.clearCookie('sid');
            logUserAction(req, 'LOGOUT_SUCCESS', { userId });
            logger.info(`用户退出登录: ${userId}`);

            return res.json({ code: 200, message: '退出登录成功' });
        });
    } catch (error) {
        logApiError(req, error, 500);
        return res.json({ code: 500, message: '服务器内部错误' });
    }
});

// 上传头像
router.post('/upload-avatar', avatarUpload.single('avatar'), async (req, res) => {
    try {
        const { userid } = req.session;
        if (!userid) {
            return res.json({ code: 401, message: '请先登录' });
        }

        if (!req.file) {
            return res.json({ code: 400, message: '请选择要上传的图片' });
        }

        const avatarPath = '/avatars/' + req.file.filename;

        // 更新用户头像
        const user = await User.findById(userid);
        if (!user) {
            return res.json({ code: 404, message: '用户不存在' });
        }

        // 如果用户已有头像且不是默认头像，则删除旧头像
        if (user.avatar && !user.avatar.startsWith('http')) {
            const oldAvatarPath = path.join(__dirname, '../../public', user.avatar);
            if (fs.existsSync(oldAvatarPath)) {
                fs.unlinkSync(oldAvatarPath);
                logger.info(`删除旧头像: ${oldAvatarPath}`);
            }
        }

        user.avatar = avatarPath;
        await user.save();

        logUserAction(req, 'UPLOAD_AVATAR', { userId: userid, avatarPath });
        logger.info(`用户 ${userid} 上传头像成功: ${avatarPath}`);

        res.json({
            code: 200,
            message: '头像上传成功',
            data: {
                avatar: avatarPath
            }
        });
    } catch (error) {
        logger.error('上传头像失败:', error);
        logApiError(req, error, 500);
        res.json({ code: 500, message: '上传头像失败' });
    }
});

router.get('/info', async (req, res) => {
    try {
        // 禁用缓存，确保每次请求都返回完整数据
        res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
        res.set('Pragma', 'no-cache');
        res.set('Expires', '0');

        // 确保 session 存在
        if (!req.session) {
            return res.status(401).json({ code: 401, message: '未登录', redirect: '/login' });
        }

        const { userid } = req.session || {};
        if (!userid) {
            return res.status(401).json({ code: 401, message: '未登录', redirect: '/login' });
        }

        const user = await User.findById(userid);
        if (!user) {
            return res.json({ code: 400, message: '用户不存在' });
        }

        // 计算今日学习单词数
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const todayWords = user.cet4.todayStudiedWords || 0;

        // 计算连续学习天数
        const streakDays = user.cet4.streakDays || 0;

        logUserAction(req, 'GET_USER_INFO', { userId: userid });

        // 确保用户有chapters字段，如果没有则初始化
        if (!user.chapters || user.chapters.size === 0) {
            user.chapters = new Map([
                ['A', { level: 1, score: 0, completedWords: 0, wordP: false, spellP: false, listenP: false, customsP: false, coverP: false }],
                ['B', { level: 1, score: 0, completedWords: 0, wordP: false, spellP: false, listenP: false, customsP: false, coverP: false }]
            ]);
            user.currentChapter = user.currentChapter || 'A';
            await user.save();
        }

        // 将 Mongoose Map 转换为普通对象
        const chaptersObj = {};
        if (user.chapters) {
            user.chapters.forEach((value, key) => {
                chaptersObj[key] = value;
            });
        }

        return res.json({
            code: 200,
            message: '获取用户信息成功',
            _id: user._id,
            username: user.username,
            role: user.role || 'user',
            status: user.status || 'active',
            createdAt: user.createdAt || user.createTime || new Date(),
            updatedAt: user.updatedAt || new Date(),
            creatTime: user.createTime,
            avatar: user.avatar || 'https://api.dicebear.com/7.x/avataaars/svg?seed=default',
            cet4: user.cet4,
            todayWords: todayWords,
            streakDays: streakDays,
            totalWords: user.totalWords,
            planStudyWords: user.planStudyWords,
            planReviweWords: user.planReviweWords,
            question_completed: user.question_completed,
            ai_choose_completed: user.ai_choose_completed,
            // 新增多章节支持
            chapters: chaptersObj,
            currentChapter: user.currentChapter
        });
    } catch (error) {
        logger.error('获取用户信息失败:', error);
        logApiError(req, error, 500);
        return res.json({ code: 500, message: '服务器内部错误' });
    }
});

router.post('/changeinfo', async (req, res) => {
    try {
        const { userid } = req.session;

        if (!userid) {
            return res.json({ code: 401, message: '请先登录' });
        }

        if (!req.body || Object.keys(req.body).length === 0) {
            return res.json({ code: 400, message: '请求体不能为空' });
        }

        const { username, password, planStudyWords, planReviweWords, question_completed, ai_choose_completed, wordP, spellP, listenP, customsP, coverP } = req.body;
        const updateData = {};
        const cet4Update = {};
        // 验证用户名
        if (username !== undefined) {
            if (!username || username.trim().length < 2) {
                return res.json({ code: 400, message: '用户名至少需要2个字符' });
            }

            // 检查用户名是否已存在（排除当前用户）
            const existingUser = await User.findOne({
                username: username.trim(),
                _id: { $ne: userid }
            });

            if (existingUser) {
                return res.json({ code: 400, message: '用户名已存在' });
            }

            updateData.username = username.trim();
        }
        // 验证问卷完成状态
        if (question_completed !== undefined) {
            updateData.question_completed = question_completed;
        }
        // 验证AI选择完成状态
        if (ai_choose_completed !== undefined) {
            updateData.ai_choose_completed = ai_choose_completed;
        }
        // 验证密码（修改时需哈希后存储）
        if (password !== undefined) {
            if (!password || password.length < 6) {
                return res.json({ code: 400, message: '密码至少需要6个字符' });
            }
            updateData.password = await bcrypt.hash(password, SALT_ROUNDS);
        }

        // 验证学习计划
        if (planStudyWords !== undefined) {
            const studyWords = parseInt(planStudyWords);
            if (isNaN(studyWords) || studyWords < 1 || studyWords > 100) {
                return res.json({ code: 400, message: '每日学习单词数应在1-100之间' });
            }
            updateData.planStudyWords = studyWords;
        }

        if (planReviweWords !== undefined) {
            const reviewWords = parseInt(planReviweWords);
            if (isNaN(reviewWords) || reviewWords < 1 || reviewWords > 50) {
                return res.json({ code: 400, message: '每日复习单词数应在1-50之间' });
            }
            updateData.planReviweWords = reviewWords;
        }

        // 获取用户当前章节
        const user = await User.findById(userid);
        if (!user) {
            return res.json({ code: 404, message: '用户不存在' });
        }

        // 修改密码时提升会话版本：其他设备的旧会话立即失效，
        // 当前会话在下面同步为新版本，避免把自己也踢下线。
        if (updateData.password) {
            updateData.authVersion = (user.authVersion || 0) + 1;
            updateData.failedLoginAttempts = 0;
            updateData.lockUntil = null;
        }

        // 确保用户有chapters字段
        if (!user.chapters || user.chapters.size === 0) {
            user.chapters = new Map([
                ['A', { level: 1, score: 0, completedWords: 0, wordP: false, spellP: false, listenP: false, customsP: false, coverP: false }],
                ['B', { level: 1, score: 0, completedWords: 0, wordP: false, spellP: false, listenP: false, customsP: false, coverP: false }]
            ]);
            user.currentChapter = user.currentChapter || 'A';
        }

        const currentChapter = user.currentChapter || 'A';

        // 关卡进度更新 - 只更新当前章节，移除cet4冗余字段
        const progressFields = { wordP, spellP, listenP, customsP, coverP };
        for (const field in progressFields) {
            if (progressFields[field] !== undefined) {
                // 只更新当前章节的进度
                const chapterProgress = user.chapters.get(currentChapter) || {};
                chapterProgress[field] = !!progressFields[field];
                user.chapters.set(currentChapter, chapterProgress);
            }
        }

        // 合并所有更新
        const finalUpdate = { ...updateData, ...cet4Update };

        // 保存章节进度
        await user.save();

        // 更新用户信息
        const updatedUser = await User.findByIdAndUpdate(
            userid,
            { $set: finalUpdate },
            { new: true, runValidators: true }
        );

        if (!updatedUser) {
            return res.json({ code: 404, message: '用户不存在' });
        }

        // 密码变更后同步当前会话的版本，其他会话仍会在鉴权中间件里失效。
        if (updateData.password) {
            req.session.authVersion = updatedUser.authVersion || 0;
            await saveSession(req);
        }


        // 记录操作日志
        logUserAction(req, 'UPDATE_USER_INFO', {
            userId: userid,
            updatedFields: Object.keys(updateData)
        });

        res.json({
            code: 200,
            message: '修改成功',
            data: {
                username: updatedUser.username,
                planStudyWords: updatedUser.planStudyWords,
                planReviweWords: updatedUser.planReviweWords,
                cet4: updatedUser.cet4
            }
        });

    } catch (err) {
        console.error('修改用户信息失败:', err);
        logApiError(req, err, 500);
        return res.json({ code: 500, message: '服务器内部错误' });
    }
})
// 切换章节接口
router.post('/switch-chapter', async (req, res) => {
    try {
        const { userid } = req.session;
        const { chapter } = req.body;

        if (!userid) {
            return res.json({ code: 401, message: '请先登录' });
        }

        const normalizedChapter = chapter ? String(chapter).trim().toUpperCase() : '';
        const targetChapterDoc = normalizedChapter
            ? await cmsContentService.getChapterById(normalizedChapter, { includeDraft: false })
            : null;
        if (!normalizedChapter || !targetChapterDoc) {
            return res.json({ code: 400, message: '无效或未发布的章节' });
        }

        const user = await User.findById(userid);
        if (!user) {
            return res.json({ code: 404, message: '用户不存在' });
        }

        // 确保用户有chapters字段，并初始化目标章节默认进度
        if (!user.chapters || user.chapters.size === 0) {
            user.chapters = new Map([
                ['A', { level: 1, score: 0, completedWords: 0, wordP: false, spellP: false, listenP: false, customsP: false, coverP: false }],
                ['B', { level: 1, score: 0, completedWords: 0, wordP: false, spellP: false, listenP: false, customsP: false, coverP: false }]
            ]);
        }
        if (!user.chapters.get(normalizedChapter)) {
            user.chapters.set(normalizedChapter, {
                level: 1,
                score: 0,
                completedWords: 0,
                wordP: false,
                spellP: false,
                listenP: false,
                customsP: false,
                coverP: false
            });
            user.markModified('chapters');
        }

        user.currentChapter = normalizedChapter;
        await user.save();

        logUserAction(req, 'SWITCH_CHAPTER', { userId: userid, chapter: normalizedChapter });

        res.json({
            code: 200,
            message: '切换章节成功',
            currentChapter: normalizedChapter,
            chapterProgress: user.chapters.get(normalizedChapter)
        });

    } catch (error) {
        console.error('切换章节失败:', error);
        logApiError(req, error, 500);
        return res.json({ code: 500, message: '服务器内部错误' });
    }
});

// 关卡进度函数
async function advanceToNextStage(userid) {
    const user = await User.findById(userid);
    if (!user) throw new Error('User not found for stage advancement');

    const [letter, number] = user.cet4.position.split(':');
    const nextLetter = String.fromCharCode(letter.charCodeAt(0) + 1);

    // 更新 position 并重置所有关卡进度
    user.cet4.position = `${nextLetter}:${number}`;
    user.cet4.wordP = false;
    user.cet4.spellP = false;
    user.cet4.listenP = false;
    user.cet4.customsP = false;
    user.cet4.coverP = false;

    await user.save();
}

// 获取用户进度数据
router.get('/user/progress', async (req, res) => {
    try {
        const userid = req.session.userid;
        if (!userid) {
            return res.json({
                code: 401,
                message: '请先登录'
            });
        }

        const user = await User.findById(userid);
        if (!user) {
            return res.json({
                code: 404,
                message: '用户不存在'
            });
        }

        logUserAction(req, 'GET_USER_PROGRESS', { userId: userid });

        // 返回用户进度数据
        res.json({
            code: 200,
            data: {
                completedChapters: user.chapters ? user.chapters.size : 0,
                completedTasks: user.totalWords || 0,
                totalStudyTime: user.totalStudyTime || 0,
                currentChapter: user.cet4 ? user.cet4.position : null
            }
        });
    } catch (error) {
        logApiError(req, error, 500);
        res.status(500).json({
            code: 500,
            message: '获取用户进度失败',
            error: error.message
        });
    }
});

module.exports = router;