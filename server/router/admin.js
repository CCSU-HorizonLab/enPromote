const express = require('express');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const User = require('../modules/User');
const AdminAuditLog = require('../modules/AdminAuditLog');
const CmsChapter = require('../modules/CmsChapter');
const CmsScenario = require('../modules/CmsScenario');
const Word = require('../modules/Word');
const cmsContentService = require('../services/cmsContentService');
const adminCmsRouter = require('./adminCms');
const { requireAdmin, requireAdminOrManager } = require('../middleware/auth');
const { logger, logApiError, logUserAction } = require('../utils/logger');
const { recordAuditLog } = require('../utils/auditLog');
const { getAdminAiConfig, updateAdminAiConfig, AiConfigError } = require('../services/aiGateway');

const router = express.Router();
const SALT_ROUNDS = 10;
const USER_ROLES = ['user', 'admin', 'manager'];
const USER_STATUSES = ['active', 'disabled', 'pending'];
const EMAIL_REGEX = /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/;
const PHONE_REGEX = /^1[3-9]\d{9}$/;

// 使用字段白名单返回用户信息，避免把密码等凭据带到管理端。
const listFields = 'username email phone role status avatar isVerified createdAt createTime totalWords currentChapter cet4.todayStudiedWords cet4.streakDays cet4.learnedWords';
const detailFields = `${listFields} updatedAt chapters`;

function normalizeOptionalField(value) {
    if (value === undefined || value === null) return undefined;
    const trimmed = String(value).trim();
    return trimmed ? trimmed : undefined;
}

function createDefaultChapterProgress() {
    return {
        level: 1,
        score: 0,
        completedWords: 0,
        wordP: false,
        spellP: false,
        listenP: false,
        customsP: false,
        coverP: false,
        avgStars: 0,
        avgScore: 0,
        avgPrestigeTier: '',
        avgCompletedAt: null,
        privilegeExempted: false
    };
}

function serializeAdminUserDetail(userDoc) {
    const plain = userDoc && typeof userDoc.toObject === 'function'
        ? userDoc.toObject({ flattenMaps: true })
        : userDoc;
    if (!plain) return plain;
    if (plain.chapters instanceof Map) {
        plain.chapters = Object.fromEntries(plain.chapters.entries());
    }
    const { password, failedLoginAttempts, lockUntil, authVersion, ...safe } = plain;
    return withLegacyDefaults(safe);
}

// 早期用户文档没有 role/status，Mongoose 默认值不会补到已有记录上。
// 管理端统一按模型默认值展示，避免出现角色/状态空白或“正常账号”少算。
// 这里只影响接口响应，不写库；存量数据由 scripts/migrateLegacyUserFields.js 补齐。
function withLegacyDefaults(user) {
    if (!user) return user;
    return {
        ...user,
        role: user.role || 'user',
        status: user.status || 'active'
    };
}

// 用户查看接口允许 admin 和 manager；具体写操作再单独加更严格的权限。
router.use(requireAdminOrManager);
router.use('/cms', adminCmsRouter);

router.get('/users', async (req, res) => {
    try {
        // 限制页码和每页数量，避免请求意外读取过大的用户集合。
        const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
        const pageSize = Math.min(Math.max(Number.parseInt(req.query.pageSize, 10) || 20, 1), 100);
        const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '';
        const roleFilter = typeof req.query.role === 'string' ? req.query.role.trim() : '';
        const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';
        const andClauses = [];

        if (search) {
            // 把输入当作普通文本，而不是正则表达式，避免特殊字符改变查询含义。
            const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const searchPattern = new RegExp(escapedSearch, 'i');
            andClauses.push({
                $or: [
                    { username: searchPattern },
                    { email: searchPattern },
                    { phone: searchPattern }
                ]
            });
        }

        if (USER_ROLES.includes(roleFilter)) {
            if (roleFilter === 'user') {
                andClauses.push({
                    $or: [{ role: 'user' }, { role: { $exists: false } }, { role: null }]
                });
            } else {
                andClauses.push({ role: roleFilter });
            }
        }

        if (USER_STATUSES.includes(statusFilter)) {
            if (statusFilter === 'active') {
                andClauses.push({
                    $or: [{ status: 'active' }, { status: { $exists: false } }, { status: null }]
                });
            } else {
                andClauses.push({ status: statusFilter });
            }
        }

        const filter = andClauses.length === 0
            ? {}
            : andClauses.length === 1
                ? andClauses[0]
                : { $and: andClauses };

        // 总数统计与当前页查询互不依赖，可以并行执行。
        const [total, users] = await Promise.all([
            User.countDocuments(filter),
            User.find(filter)
                .select(listFields)
                .sort({ createdAt: -1, _id: -1 })
                .skip((page - 1) * pageSize)
                .limit(pageSize)
                .lean()
        ]);

        logUserAction(req, 'ADMIN_LIST_USERS', { page, pageSize, searched: Boolean(search) });
        return res.json({
            code: 200,
            message: '获取用户列表成功',
            data: {
                items: users.map(withLegacyDefaults),
                pagination: {
                    page,
                    pageSize,
                    total,
                    totalPages: Math.ceil(total / pageSize)
                }
            }
        });
    } catch (error) {
        logger.error('管理员获取用户列表失败:', error);
        logApiError(req, error, 500);
        return res.status(500).json({ code: 500, message: '获取用户列表失败' });
    }
});

// 汇总后台首页需要的账号和学习数据；学习人数按当天存在学习记录的用户计算。
router.get('/stats', async (req, res) => {
    try {
        // 使用服务器本地日期切分当天范围，与学习记录写入时的日期计算方式保持一致。
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        const tomorrowStart = new Date(todayStart);
        tomorrowStart.setDate(tomorrowStart.getDate() + 1);

        // 一次聚合同时计算总览、今日注册和今日学习数据，避免逐个读取全部用户文档。
        const [result] = await User.aggregate([
            {
                $project: {
                    status: 1,
                    registeredAt: { $ifNull: ['$createdAt', '$createTime'] },
                    totalWords: { $ifNull: ['$totalWords', { $ifNull: ['$cet4.learnedWords', 0] }] },
                    todayStudyRecords: {
                        $filter: {
                            input: { $ifNull: ['$studyHistory', []] },
                            as: 'record',
                            cond: {
                                $and: [
                                    { $gte: ['$$record.date', todayStart] },
                                    { $lt: ['$$record.date', tomorrowStart] }
                                ]
                            }
                        }
                    }
                }
            },
            {
                $addFields: {
                    todayLearnedWords: {
                        $sum: {
                            $map: {
                                input: '$todayStudyRecords',
                                as: 'record',
                                in: { $ifNull: ['$$record.words', 0] }
                            }
                        }
                    }
                }
            },
            {
                $facet: {
                    overview: [
                        {
                            $group: {
                                _id: null,
                                totalUsers: { $sum: 1 },
                                activeAccounts: {
                                    // 早期文档可能没有 status，按默认 active 计入。
                                    $sum: {
                                        $cond: [
                                            { $eq: [{ $ifNull: ['$status', 'active'] }, 'active'] },
                                            1,
                                            0
                                        ]
                                    }
                                },
                                totalLearnedWords: { $sum: '$totalWords' }
                            }
                        }
                    ],
                    todayRegistrations: [
                        { $match: { registeredAt: { $gte: todayStart, $lt: tomorrowStart } } },
                        { $count: 'count' }
                    ],
                    todayStudy: [
                        {
                            $group: {
                                _id: null,
                                todayLearners: {
                                    $sum: {
                                        $cond: [{ $gt: [{ $size: '$todayStudyRecords' }, 0] }, 1, 0]
                                    }
                                },
                                todayLearnedWords: { $sum: '$todayLearnedWords' }
                            }
                        }
                    ]
                }
            }
        ]);

        // facet 在没有匹配数据时会返回空数组，这里把空结果转换成明确的 0。
        const overview = result?.overview?.[0] || {};
        const todayStudy = result?.todayStudy?.[0] || {};

        let publishedChapters = 0;
        let totalWords = 0;
        let publishedScenarios = 0;
        try {
            await Promise.all([
                cmsContentService.ensureChaptersSeeded(),
                cmsContentService.ensureScenariosSeeded(),
                cmsContentService.ensureSceneWordsSeeded()
            ]);
            [publishedChapters, totalWords, publishedScenarios] = await Promise.all([
                CmsChapter.countDocuments({ status: 'published' }),
                Word.countDocuments(),
                CmsScenario.countDocuments({ status: 'published' })
            ]);
        } catch (cmsCountError) {
            logger.warn('统计 CMS 内容数量失败（忽略并回退为 0）:', cmsCountError.message);
        }

        const date = new Date();
        const dateLabel = [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, '0'),
            String(date.getDate()).padStart(2, '0')
        ].join('-');
        const stats = {
            date: dateLabel,
            totalUsers: overview.totalUsers || 0,
            activeAccounts: overview.activeAccounts || 0,
            newUsersToday: result?.todayRegistrations?.[0]?.count || 0,
            todayLearners: todayStudy.todayLearners || 0,
            todayLearnedWords: todayStudy.todayLearnedWords || 0,
            totalLearnedWords: overview.totalLearnedWords || 0,
            publishedChapters,
            totalWords,
            publishedScenarios
        };

        logUserAction(req, 'ADMIN_VIEW_OVERVIEW', { date: dateLabel });
        return res.json({ code: 200, message: '获取管理概况成功', data: stats });
    } catch (error) {
        logger.error('管理员获取管理概况失败:', error);
        logApiError(req, error, 500);
        return res.status(500).json({ code: 500, message: '获取管理概况失败' });
    }
});

// 查询管理端审计日志；支持按动作、操作人、目标和时间范围过滤。
// 返回结构和用户列表一致：data.items + data.pagination，前端拦截器会
// 把 items 规范成 data 数组，并保留 pagination。
router.get('/audit-logs', async (req, res) => {
    try {
        // 日期只写到天时，起始取当天 00:00:00，结束取当天 23:59:59.999。
        // 这样前端用 <input type="date"> 传 "2026-11-17" 也能覆盖一整天。
        const parseDateBoundary = (value, endOfDay) => {
            if (typeof value !== 'string' || !value.trim()) return null;
            const text = value.trim();
            if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
            const [year, month, day] = text.split('-').map(Number);
            const date = new Date(
                year,
                month - 1,
                day,
                endOfDay ? 23 : 0,
                endOfDay ? 59 : 0,
                endOfDay ? 59 : 0,
                endOfDay ? 999 : 0
            );
            if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
                return null;
            }
            return date;
        };

        // 分页参数做上下限约束，避免一次读取过多审计记录。
        const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
        const pageSize = Math.min(Math.max(Number.parseInt(req.query.pageSize, 10) || 20, 1), 100);
        const action = typeof req.query.action === 'string' ? req.query.action.trim().slice(0, 60) : '';
        const operator = typeof req.query.operator === 'string' ? req.query.operator.trim().slice(0, 60) : '';
        const targetId = typeof req.query.targetId === 'string' ? req.query.targetId.trim().slice(0, 60) : '';
        const fromValue = typeof req.query.from === 'string' ? req.query.from.trim() : req.query.from;
        const toValue = typeof req.query.to === 'string' ? req.query.to.trim() : req.query.to;
        const from = parseDateBoundary(fromValue, false);
        const to = parseDateBoundary(toValue, true);
        if ((fromValue && !from) || (toValue && !to)) {
            return res.status(400).json({ code: 400, message: '日期格式无效，请使用 YYYY-MM-DD' });
        }
        if (from && to && from > to) {
            return res.status(400).json({ code: 400, message: '开始日期不能晚于结束日期' });
        }

        const filter = {};
        // 动作是精确匹配；操作人和目标支持部分匹配。
        if (action) filter.action = action;
        if (targetId) filter.targetId = targetId;
        if (operator) {
            // 把输入当普通文本而不是正则，避免特殊字符改变查询含义。
            const escaped = operator.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            filter.operatorUsername = new RegExp(escaped, 'i');
        }
        if (from || to) {
            filter.createdAt = {};
            if (from) filter.createdAt.$gte = from;
            if (to) filter.createdAt.$lte = to;
        }

        // 总数和当前页查询互不依赖，可以并行执行。
        const [total, items] = await Promise.all([
            AdminAuditLog.countDocuments(filter),
            AdminAuditLog.find(filter)
                .sort({ createdAt: -1, _id: -1 })
                .skip((page - 1) * pageSize)
                .limit(pageSize)
                .lean()
        ]);

        logUserAction(req, 'ADMIN_VIEW_AUDIT_LOGS', { page, pageSize, action, operator, targetId });
        return res.json({
            code: 200,
            message: '获取审计日志成功',
            data: {
                items,
                pagination: {
                    page,
                    pageSize,
                    total,
                    totalPages: Math.ceil(total / pageSize)
                }
            }
        });
    } catch (error) {
        logger.error('管理员获取审计日志失败:', error);
        logApiError(req, error, 500);
        return res.status(500).json({ code: 500, message: '获取审计日志失败' });
    }
});

router.get('/users/:userId', async (req, res) => {
    try {
        // 先校验 MongoDB ObjectId，避免把非法 ID 传给 Mongoose 查询。
        if (!mongoose.isValidObjectId(req.params.userId)) {
            return res.status(400).json({ code: 400, message: '用户ID无效' });
        }

        const user = await User.findById(req.params.userId).select(detailFields).lean();
        if (!user) {
            return res.status(404).json({ code: 404, message: '用户不存在' });
        }

        logUserAction(req, 'ADMIN_VIEW_USER', { targetUserId: user._id });
        return res.json({ code: 200, message: '获取用户详情成功', data: withLegacyDefaults(user) });
    } catch (error) {
        logger.error('管理员获取用户详情失败:', error);
        logApiError(req, error, 500);
        return res.status(500).json({ code: 500, message: '获取用户详情失败' });
    }
});

// 启用/禁用会修改账号，因此额外要求 admin，manager 只能查看。
router.patch('/users/:userId/status', requireAdmin, async (req, res) => {
    try {
        const { status } = req.body || {};
        // 原因由前端弹窗收集，最长 200 字，会原样写进审计日志。
        const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 200) : '';
        if (!mongoose.isValidObjectId(req.params.userId)) {
            return res.status(400).json({ code: 400, message: '用户ID无效' });
        }
        if (!['active', 'disabled'].includes(status)) {
            return res.status(400).json({ code: 400, message: '账号状态无效' });
        }
        // 防止管理员误禁用自己，造成当前会话失去管理能力。
        if (String(req.authUser.id) === req.params.userId) {
            return res.status(403).json({ code: 403, message: '不能修改当前管理员自己的账号状态' });
        }

        const user = await User.findById(req.params.userId).select('_id username role status');
        if (!user) {
            return res.status(404).json({ code: 404, message: '用户不存在' });
        }
        // MVP 只允许管理普通用户，不提供管理员或运营账号的状态修改。
        // 早期文档没有 role，按普通用户处理。
        if ((user.role || 'user') !== 'user') {
            return res.status(403).json({ code: 403, message: '只能修改普通用户的账号状态' });
        }

        const previousStatus = user.status || 'active';
        user.status = status;
        await user.save();
        // 敏感操作同步写入审计库，保留操作人、原因、IP 和目标账号。
        await recordAuditLog(req, 'ADMIN_UPDATE_USER_STATUS', {
            targetType: 'user',
            targetId: user._id,
            reason,
            details: { status, previousStatus }
        });

        return res.json({
            code: 200,
            message: status === 'active' ? '用户已启用' : '用户已禁用',
            data: withLegacyDefaults({ _id: user._id, username: user.username, role: user.role, status: user.status })
        });
    } catch (error) {
        logger.error('管理员更新用户状态失败:', error);
        logApiError(req, error, 500);
        return res.status(500).json({ code: 500, message: '更新用户状态失败' });
    }
});

// 获取统一 AI 网关与各提供商配置摘要（仅返回脱敏后的密钥状态，供管理端使用）
router.get('/ai-config', async (req, res) => {
    try {
        const config = await getAdminAiConfig();
        return res.json({
            code: 200,
            message: '获取 AI 配置成功',
            data: config
        });
    } catch (error) {
        logger.error('获取 AI 配置失败:', error);
        logApiError(req, error, 500);
        return res.status(500).json({ code: 500, message: '获取 AI 配置失败' });
    }
});

// 切换平台默认模型或更新 AI 提供商配置（仅 admin 可写，并记录审计日志）
router.put('/ai-config', requireAdmin, async (req, res) => {
    try {
        const body = req.body && typeof req.body === 'object' ? req.body : {};
        const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 200) : '';
        const operator = {
            userid: req.authUser?.id || req.session?.userid || null,
            username: req.authUser?.username || req.session?.username || ''
        };

        const updatedConfig = await updateAdminAiConfig(body, operator);

        // 审计明细只记录脱敏字段，绝不写入明文 API Key
        const sanitizedProvidersAudit = {};
        if (body.providers && typeof body.providers === 'object') {
            for (const [providerId, cfg] of Object.entries(body.providers)) {
                if (!cfg || typeof cfg !== 'object') continue;
                sanitizedProvidersAudit[providerId] = {
                    ...(cfg.baseUrl !== undefined ? { baseUrl: cfg.baseUrl } : {}),
                    ...(cfg.defaultModel !== undefined ? { defaultModel: cfg.defaultModel } : {}),
                    ...(cfg.label !== undefined ? { label: cfg.label } : {}),
                    apiKeyUpdated: Boolean(typeof cfg.apiKey === 'string' && cfg.apiKey.trim()),
                    apiKeyCleared: cfg.clearApiKey === true
                };
            }
        }

        await recordAuditLog(req, 'ADMIN_UPDATE_AI_CONFIG', {
            targetType: 'ai_config',
            targetId: 'default',
            reason,
            details: {
                defaultModelId: updatedConfig.configuredDefaultModelId,
                avgTextModelId: updatedConfig.configuredAvgTextModelId,
                effectiveDefault: updatedConfig.effectiveDefault,
                effectiveAvg: updatedConfig.effectiveAvg,
                providers: sanitizedProvidersAudit
            }
        });

        return res.json({
            code: 200,
            message: 'AI 配置已更新并立即生效',
            data: updatedConfig
        });
    } catch (error) {
        if (error instanceof AiConfigError) {
            return res.status(error.statusCode || 400).json({
                code: error.statusCode || 400,
                message: error.message
            });
        }
        logger.error('更新 AI 配置失败:', error);
        logApiError(req, error, 500);
        return res.status(500).json({ code: 500, message: '更新 AI 配置失败' });
    }
});

// 新增用户（仅 admin）
router.post('/users', requireAdmin, async (req, res) => {
    try {
        const body = req.body && typeof req.body === 'object' ? req.body : {};
        const username = typeof body.username === 'string' ? body.username.trim() : '';
        const password = typeof body.password === 'string' ? body.password : '';
        const role = USER_ROLES.includes(body.role) ? body.role : 'user';
        const status = USER_STATUSES.includes(body.status) ? body.status : 'active';
        const email = normalizeOptionalField(body.email);
        const phone = normalizeOptionalField(body.phone);
        const currentChapter = typeof body.currentChapter === 'string' && body.currentChapter.trim()
            ? body.currentChapter.trim().toUpperCase()
            : 'A';
        const isVerified = body.isVerified !== undefined ? Boolean(body.isVerified) : true;
        const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 200) : '';

        if (!username || username.length < 2 || username.length > 32) {
            return res.status(400).json({ code: 400, message: '用户名长度需在 2 到 32 个字符之间' });
        }
        if (!password || password.length < 6) {
            return res.status(400).json({ code: 400, message: '初始密码长度至少为 6 位' });
        }
        if (email && !EMAIL_REGEX.test(email)) {
            return res.status(400).json({ code: 400, message: '请输入有效的邮箱地址' });
        }
        if (phone && !PHONE_REGEX.test(phone)) {
            return res.status(400).json({ code: 400, message: '请输入有效的手机号码' });
        }

        const existingByName = await User.findOne({ username }).select('_id').lean();
        if (existingByName) {
            return res.status(409).json({ code: 409, message: '用户名已存在' });
        }
        if (email) {
            const existingByEmail = await User.findOne({ email }).select('_id').lean();
            if (existingByEmail) {
                return res.status(409).json({ code: 409, message: '该邮箱已被其他账号使用' });
            }
        }
        if (phone) {
            const existingByPhone = await User.findOne({ phone }).select('_id').lean();
            if (existingByPhone) {
                return res.status(409).json({ code: 409, message: '该手机号已被其他账号使用' });
            }
        }

        const chapterExists = currentChapter === 'A' || currentChapter === 'B'
            || Boolean(await cmsContentService.getChapterById(currentChapter, { includeDraft: true }));
        if (!chapterExists) {
            return res.status(400).json({ code: 400, message: `章节 ${currentChapter} 不存在` });
        }

        const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);
        const userDoc = new User({
            username,
            password: hashedPassword,
            role,
            status,
            ...(email ? { email } : {}),
            ...(phone ? { phone } : {}),
            isVerified,
            currentChapter,
            'cet4.position': `${currentChapter}:0`
        });
        if (!userDoc.chapters.has(currentChapter)) {
            userDoc.chapters.set(currentChapter, createDefaultChapterProgress());
        }

        await userDoc.save();

        await recordAuditLog(req, 'ADMIN_CREATE_USER', {
            targetType: 'user',
            targetId: userDoc._id,
            reason,
            details: {
                username: userDoc.username,
                role: userDoc.role,
                status: userDoc.status,
                currentChapter: userDoc.currentChapter
            }
        });

        const safeUser = serializeAdminUserDetail(userDoc);
        return res.status(201).json({
            code: 201,
            message: '用户创建成功',
            data: safeUser
        });
    } catch (error) {
        logger.error('管理员创建用户失败:', error);
        logApiError(req, error, 500);
        if (error?.code === 11000) {
            return res.status(409).json({ code: 409, message: '用户名、邮箱或手机号已存在' });
        }
        return res.status(500).json({ code: 500, message: '创建用户失败' });
    }
});

// 编辑用户信息、角色、密码或章节学习进度（仅 admin）
router.put('/users/:userId', requireAdmin, async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.userId)) {
            return res.status(400).json({ code: 400, message: '用户ID无效' });
        }

        const body = req.body && typeof req.body === 'object' ? req.body : {};
        const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 200) : '';
        const isSelf = String(req.authUser.id) === String(req.params.userId);

        const user = await User.findById(req.params.userId);
        if (!user) {
            return res.status(404).json({ code: 404, message: '用户不存在' });
        }

        const previousRole = user.role || 'user';
        const previousStatus = user.status || 'active';
        const changes = {};

        if (body.email !== undefined) {
            const nextEmail = normalizeOptionalField(body.email);
            if (nextEmail && !EMAIL_REGEX.test(nextEmail)) {
                return res.status(400).json({ code: 400, message: '请输入有效的邮箱地址' });
            }
            if (nextEmail && nextEmail !== user.email) {
                const duplicateEmail = await User.findOne({ email: nextEmail, _id: { $ne: user._id } }).select('_id').lean();
                if (duplicateEmail) {
                    return res.status(409).json({ code: 409, message: '该邮箱已被其他账号使用' });
                }
            }
            user.set('email', nextEmail);
            changes.emailUpdated = true;
        }

        if (body.phone !== undefined) {
            const nextPhone = normalizeOptionalField(body.phone);
            if (nextPhone && !PHONE_REGEX.test(nextPhone)) {
                return res.status(400).json({ code: 400, message: '请输入有效的手机号码' });
            }
            if (nextPhone && nextPhone !== user.phone) {
                const duplicatePhone = await User.findOne({ phone: nextPhone, _id: { $ne: user._id } }).select('_id').lean();
                if (duplicatePhone) {
                    return res.status(409).json({ code: 409, message: '该手机号已被其他账号使用' });
                }
            }
            user.set('phone', nextPhone);
            changes.phoneUpdated = true;
        }

        if (body.role !== undefined && body.role !== previousRole) {
            if (!USER_ROLES.includes(body.role)) {
                return res.status(400).json({ code: 400, message: '角色值无效' });
            }
            if (isSelf) {
                return res.status(403).json({ code: 403, message: '不能修改当前登录管理员自己的角色' });
            }
            if (previousRole === 'admin' && body.role !== 'admin') {
                const remainingAdmins = await User.countDocuments({ role: 'admin', _id: { $ne: user._id } });
                if (remainingAdmins === 0) {
                    return res.status(403).json({ code: 403, message: '至少保留一名管理员账号，无法降级' });
                }
            }
            user.role = body.role;
            changes.role = { from: previousRole, to: body.role };
        }

        if (body.status !== undefined && body.status !== previousStatus) {
            if (!USER_STATUSES.includes(body.status)) {
                return res.status(400).json({ code: 400, message: '账号状态无效' });
            }
            if (isSelf) {
                return res.status(403).json({ code: 403, message: '不能修改当前登录管理员自己的状态' });
            }
            user.status = body.status;
            changes.status = { from: previousStatus, to: body.status };
        }

        if (body.isVerified !== undefined) {
            user.isVerified = Boolean(body.isVerified);
            changes.isVerified = user.isVerified;
        }

        if (typeof body.currentChapter === 'string' && body.currentChapter.trim()) {
            const nextChapter = body.currentChapter.trim().toUpperCase();
            const chapterExists = nextChapter === 'A' || nextChapter === 'B'
                || Boolean(await cmsContentService.getChapterById(nextChapter, { includeDraft: true }));
            if (!chapterExists) {
                return res.status(400).json({ code: 400, message: `章节 ${nextChapter} 不存在` });
            }
            user.currentChapter = nextChapter;
            if (!user.chapters) {
                user.chapters = new Map();
            }
            if (!user.chapters.has(nextChapter)) {
                user.chapters.set(nextChapter, createDefaultChapterProgress());
            }
            changes.currentChapter = nextChapter;
        }

        if (typeof body.newPassword === 'string' && body.newPassword.length > 0) {
            if (body.newPassword.length < 6) {
                return res.status(400).json({ code: 400, message: '新密码长度至少为 6 位' });
            }
            user.password = await bcrypt.hash(body.newPassword, SALT_ROUNDS);
            user.authVersion = (user.authVersion || 0) + 1;
            user.failedLoginAttempts = 0;
            user.lockUntil = null;
            changes.passwordReset = true;
        }

        if (typeof body.resetChapterId === 'string' && body.resetChapterId.trim()) {
            const targetChapterId = body.resetChapterId.trim().toUpperCase();
            if (!user.chapters) {
                user.chapters = new Map();
            }
            user.chapters.set(targetChapterId, createDefaultChapterProgress());
            changes.resetChapterId = targetChapterId;
        }

        if (typeof body.privilegeChapterId === 'string' && body.privilegeChapterId.trim() && body.privilegeExempted !== undefined) {
            const targetChapterId = body.privilegeChapterId.trim().toUpperCase();
            if (!user.chapters) {
                user.chapters = new Map();
            }
            const existingProgress = user.chapters.get(targetChapterId)?.toObject?.()
                || user.chapters.get(targetChapterId)
                || createDefaultChapterProgress();
            user.chapters.set(targetChapterId, {
                ...existingProgress,
                privilegeExempted: Boolean(body.privilegeExempted)
            });
            changes.privilegeUpdate = {
                chapterId: targetChapterId,
                privilegeExempted: Boolean(body.privilegeExempted)
            };
        }

        await user.save();

        await recordAuditLog(req, 'ADMIN_UPDATE_USER', {
            targetType: 'user',
            targetId: user._id,
            reason,
            details: changes
        });

        const safeUser = serializeAdminUserDetail(user);
        return res.json({
            code: 200,
            message: '用户信息已更新',
            data: safeUser
        });
    } catch (error) {
        logger.error('管理员更新用户失败:', error);
        logApiError(req, error, 500);
        if (error?.code === 11000) {
            return res.status(409).json({ code: 409, message: '邮箱或手机号已被其他账号占用' });
        }
        return res.status(500).json({ code: 500, message: '更新用户失败' });
    }
});

// 删除用户（仅 admin；禁止自删，禁止删除最后一个管理员）
router.delete('/users/:userId', requireAdmin, async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.userId)) {
            return res.status(400).json({ code: 400, message: '用户ID无效' });
        }
        if (String(req.authUser.id) === String(req.params.userId)) {
            return res.status(403).json({ code: 403, message: '不能删除当前登录的管理员账号' });
        }

        const user = await User.findById(req.params.userId).select('_id username role status');
        if (!user) {
            return res.status(404).json({ code: 404, message: '用户不存在' });
        }
        if ((user.role || 'user') === 'admin') {
            const remainingAdmins = await User.countDocuments({ role: 'admin', _id: { $ne: user._id } });
            if (remainingAdmins === 0) {
                return res.status(403).json({ code: 403, message: '至少保留一名管理员账号，无法删除' });
            }
        }

        const reason = typeof req.body?.reason === 'string'
            ? req.body.reason.trim().slice(0, 200)
            : typeof req.query?.reason === 'string'
                ? req.query.reason.trim().slice(0, 200)
                : '';

        await User.deleteOne({ _id: user._id });

        await recordAuditLog(req, 'ADMIN_DELETE_USER', {
            targetType: 'user',
            targetId: user._id,
            reason,
            details: {
                username: user.username,
                role: user.role || 'user',
                status: user.status || 'active'
            }
        });

        return res.json({
            code: 200,
            message: '用户已删除',
            data: { _id: user._id, username: user.username }
        });
    } catch (error) {
        logger.error('管理员删除用户失败:', error);
        logApiError(req, error, 500);
        return res.status(500).json({ code: 500, message: '删除用户失败' });
    }
});

module.exports = router;