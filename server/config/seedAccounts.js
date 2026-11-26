// 开发/演示环境的初始角色账号清单。
// role 必须与 modules/User.js 中的 enum 保持一致：user / admin / manager。
//
// 这里保留开发默认密码，方便新同事拉代码后直接登录；
// 生产环境会由 scripts/seedUsers.js 强制要求 SEED_*_PASSWORD 环境变量。
module.exports = [
    {
        username: 'admin-local-test',
        role: 'admin',
        email: 'admin-local-test@example.com',
        passwordEnv: 'SEED_ADMIN_PASSWORD',
        defaultPassword: '000000'
    },
    {
        username: 'manager',
        role: 'manager',
        email: 'manager@example.com',
        passwordEnv: 'SEED_MANAGER_PASSWORD',
        defaultPassword: 'Manager@123456'
    },
    {
        username: 'a',
        role: 'user',
        email: 'a@example.com',
        passwordEnv: 'SEED_USER_PASSWORD',
        defaultPassword: '000000'
    }
];
