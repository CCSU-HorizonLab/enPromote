/**
 * 初始化管理系统各角色的可登录账号。
 *
 * 背景：注册接口只会创建 role=user 的普通用户，admin/manager 没有创建入口，
 * 新同事拉下代码后无法进入 /admin，所以用这个脚本直接向 MongoDB 写入种子账号。
 *
 * 用法（在 server 目录执行）：
 *   npm run seed:users              # 只创建缺失账号，已存在则跳过
 *   npm run seed:users:reset        # 创建/修正账号，并把密码重置为清单里的值
 *
 * 脚本是幂等的：重复执行不会重复插入；默认不覆盖已有账号的密码。
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const User = require('../modules/User');
const { dbUrl } = require('../config/serve');
const seedAccounts = require('../config/seedAccounts');

const SALT_ROUNDS = 10;
const isProduction = process.env.NODE_ENV === 'production';
const allowProduction = process.argv.includes('--allow-production');
const resetPassword = process.argv.includes('--reset-password');
const force = process.argv.includes('--force');

function resolvePassword(account) {
    const fromEnv = process.env[account.passwordEnv];
    if (fromEnv) return fromEnv;

    // 生产环境禁止回落到默认密码，避免把演示账号带上线。
    if (isProduction) {
        throw new Error(`生产环境必须配置 ${account.passwordEnv}`);
    }
    return account.defaultPassword;
}

async function main() {
    if (isProduction && !allowProduction) {
        throw new Error(
            'NODE_ENV=production 时默认拒绝写入种子账号；确认执行请加 --allow-production'
        );
    }

    await mongoose.connect(dbUrl);
    console.log(`已连接数据库: ${mongoose.connection.name}`);

    // 角色枚举以 User 模型为准，模型新增角色时能发现清单没有覆盖。
    const definedRoles = User.schema.path('role').enumValues;
    const coveredRoles = new Set(seedAccounts.map((account) => account.role));
    const missingRoles = definedRoles.filter((role) => !coveredRoles.has(role));

    if (missingRoles.length > 0) {
        console.warn(`警告：以下角色没有种子账号: ${missingRoles.join(', ')}`);
    }

    if (!isProduction) {
        const usesDefaultPassword = seedAccounts.some(
            (account) => !process.env[account.passwordEnv]
        );
        if (usesDefaultPassword) {
            console.warn('警告：部分账号使用开发默认密码（如 000000），请勿用于生产环境。');
        }
    }

    let created = 0;
    let repaired = 0;
    let reset = 0;
    let skipped = 0;

    for (const account of seedAccounts) {
        if (!definedRoles.includes(account.role)) {
            console.warn(`- ${account.username}: 角色 ${account.role} 不在 User 枚举中，跳过`);
            continue;
        }

        const existing = await User.findOne({ username: account.username })
            .select('_id username role status');

        if (!existing) {
            const hashedPassword = await bcrypt.hash(resolvePassword(account), SALT_ROUNDS);

            await User.create({
                username: account.username,
                password: hashedPassword,
                email: account.email,
                role: account.role,
                status: 'active',
                isVerified: true
            });

            created += 1;
            console.log(`- ${account.username}: 已创建（${account.role}）`);
            continue;
        }

        const roleOrStatusMismatch =
            existing.role !== account.role || existing.status !== 'active';

        if (roleOrStatusMismatch && !force) {
            skipped += 1;
            console.warn(
                `- ${account.username}: 已存在但角色/状态不匹配` +
                `（${existing.role}/${existing.status}），加 --force 可修正`
            );
            continue;
        }

        const update = {};

        if (roleOrStatusMismatch) {
            update.role = account.role;
            update.status = 'active';
            update.isVerified = true;
        }

        if (resetPassword) {
            update.password = await bcrypt.hash(resolvePassword(account), SALT_ROUNDS);
        }

        if (Object.keys(update).length === 0) {
            skipped += 1;
            console.log(`- ${account.username}: 已存在，跳过`);
            continue;
        }

        const operations = { $set: update };

        // 重置密码时同步提升 authVersion，让该账号已经登录的旧 session 立即失效。
        if (resetPassword) {
            operations.$inc = { authVersion: 1 };
        }

        // 关闭 timestamps：初始化/重置密码不应该把 updatedAt 刷成当前时间。
        await User.updateOne({ _id: existing._id }, operations, { timestamps: false });

        if (roleOrStatusMismatch) repaired += 1;
        if (resetPassword) reset += 1;

        console.log(
            `- ${account.username}: ` +
            [
                roleOrStatusMismatch ? '已修正角色/状态' : '',
                resetPassword ? '已重置密码' : ''
            ].filter(Boolean).join('，')
        );
    }

    console.log(
        `完成：新建 ${created}，修正 ${repaired}，重置密码 ${reset}，跳过 ${skipped}`
    );

    if (created > 0 || reset > 0) {
        console.log('请首次登录后立即修改初始密码；生产环境务必用 SEED_*_PASSWORD 覆盖默认值。');
    }
}

main()
    .catch((error) => {
        console.error('初始化角色账号失败:', error.message);
        process.exitCode = 1;
    })
    .finally(async () => {
        await mongoose.disconnect();
    });
