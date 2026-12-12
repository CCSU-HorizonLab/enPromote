import { createRouter, createWebHistory } from 'vue-router'
const router = createRouter({
    history: createWebHistory(),
    routes: [
        // 认证相关路由
        {
            path: '/login',
            name: 'Login',
            component: () => import('../views/login_new.vue'),
        },
        {
            path: '/register',
            name: 'Register',
            component: () => import('../views/register.vue'),
        },
        {
            path: '/forgot-password',
            name: 'ForgotPassword',
            component: () => import('../views/forgot-password.vue'),
        },
        {
            path: '/reset-password',
            name: 'ResetPassword',
            component: () => import('../views/reset-password.vue'),
        },

        // 未登录品牌首页
        {
            path: '/@branding',
            name: 'Branding',
            component: () => import('../views/MarketingLanding.vue'),
        },

        // 登录后首页
        {
            path: '/',
            name: 'Home',
            component: () => import('../views/home.vue'),
            meta: { requiresAuth: true }
        },

        // 三大核心学习路径
        {
            path: '/daily-study',
            redirect: '/'
        },
        {
            path: '/adventure-story',
            name: 'AdventureStory',
            component: () => import('../views/AdventureStory.vue'),
            meta: { requiresAuth: true }
        },
        {
            path: '/review-ai-chat',
            name: 'ReviewAIChat',
            component: () => import('../views/ReviewAIChat.vue'),
            meta: { requiresAuth: true }
        },

        // 个人中心
        {
            path: '/profile',
            name: 'Profile',
            component: () => import('../views/profile.vue'),
            meta: { requiresAuth: true }
        },
        {
            path: '/admin',
            name: 'AdminDashboard',
            component: () => import('../views/AdminDashboard.vue'),
            // 需要先登录，再检查角色是否为 admin 或 manager。
            meta: { requiresAuth: true, requiresManagementAccess: true, isAdminLayout: true }
        },
        {
            path: '/admin/chapters',
            name: 'AdminChapters',
            component: () => import('../views/AdminChapters.vue'),
            meta: { requiresAuth: true, requiresManagementAccess: true, isAdminLayout: true }
        },
        {
            path: '/admin/words',
            name: 'AdminWords',
            component: () => import('../views/AdminWords.vue'),
            meta: { requiresAuth: true, requiresManagementAccess: true, isAdminLayout: true }
        },
        {
            path: '/admin/scenarios',
            name: 'AdminScenarios',
            component: () => import('../views/AdminScenarios.vue'),
            meta: { requiresAuth: true, requiresManagementAccess: true, isAdminLayout: true }
        },
        {
            path: '/admin/ai-config',
            name: 'AdminAiConfig',
            component: () => import('../views/AdminAiConfig.vue'),
            meta: { requiresAuth: true, requiresManagementAccess: true, isAdminLayout: true }
        },
        {
            path: '/admin/logs',
            name: 'AdminLogs',
            component: () => import('../views/AdminLogs.vue'),
            meta: { requiresAuth: true, requiresManagementAccess: true, isAdminLayout: true }
        },
        {
            // 审计日志和系统日志一样，仅 admin/manager 可以访问；
            // 具体的权限仍由后端接口再次校验。
            path: '/admin/audit',
            name: 'AdminAuditLogs',
            component: () => import('../views/AdminAuditLogs.vue'),
            meta: { requiresAuth: true, requiresManagementAccess: true, isAdminLayout: true }
        },

        // 剧情模式与角色实战路由（/story 已合并入 /adventure-story）
        {
            path: '/avg-test',
            name: 'AvgTest',
            component: () => import('../views/AvgTestView.vue'),
            meta: { requiresAuth: false }
        },
        {
            path: '/story',
            redirect: '/adventure-story'
        },
        {
            path: '/story/:storyId',
            redirect: '/adventure-story'
        },
        {
            path: '/chapter/:storyId/:chapterId',
            redirect: '/adventure-story'
        },

        // 闯关模式路由
        {
            path: '/chapters',
            name: 'ChapterSelection',
            component: () => import('../views/ChapterSelection.vue'),
            meta: { requiresAuth: true }
        },
        {
            path: '/adventure',
            name: 'Adventure',
            component: () => import('../views/adventure.vue'),
            meta: { requiresAuth: true }
        },
        {
            path: '/adventure-map',
            name: 'AdventureMap',
            component: () => import('../views/AdventureMap.vue'),
            meta: { requiresAuth: true, hidden: true }
        },

        // 学习功能路由（从今日学习路径进入）
        {
            path: '/checkin',
            name: 'CheckIn',
            component: () => import('../views/checkin.vue'),
            meta: { requiresAuth: true, hidden: true }
        },
        {
            path: '/wordReview',
            name: 'WordReview',
            component: () => import('../views/wordReview.vue'),
            meta: { requiresAuth: true, hidden: true }
        },
        {
            path: '/flashCardReview',
            name: 'FlashCardReview',
            component: () => import('../views/flashCardReview.vue'),
            meta: { requiresAuth: true, hidden: true }
        },
        {
            path: '/reviewPlan',
            name: 'ReviewPlan',
            component: () => import('../views/reviewPlan.vue'),
            meta: { requiresAuth: true, hidden: true }
        },
        {
            path: '/favoriteWords',
            name: 'FavoriteWords',
            component: () => import('../views/favoriteWords.vue'),
            meta: { requiresAuth: true, hidden: true }
        },

        // 复盘/AI对话功能路由（从复盘/AI对话路径进入）
        {
            path: '/daily-report',
            name: 'DailyReport',
            component: () => import('../views/dailyReport.vue'),
            meta: { requiresAuth: true, hidden: true }
        },
        {
            path: '/aiChatExer',
            name: 'aiChat',
            component: () => import('../views/aiChatExer.vue'),
            meta: { requiresAuth: true, hidden: true }
        },
        {
            path: '/oral',
            name: 'OralEvaluation',
            component: () => import('../views/oral.vue'),
            meta: { requiresAuth: true, hidden: true }
        },

        // 社交功能路由
        {
            path: '/friends',
            name: 'Friends',
            component: () => import('../views/Friends.vue'),
            meta: { requiresAuth: true }
        },
        {
            path: '/profile/:userId',
            name: 'FriendProfile',
            component: () => import('../views/FriendProfile.vue'),
            meta: { requiresAuth: true }
        },
        {
            path: '/chat',
            name: 'Chat',
            component: () => import('../views/Chat.vue'),
            meta: { requiresAuth: true }
        },

        // 临时/测试路由（后续可删除）
        {
            path: '/vocabulary-legacy',
            name: 'VocabularyLegacy',
            component: () => import('../views/vocabulary.vue'),
            meta: { requiresAuth: true, hidden: true }
        },
        {
            path: '/listening-legacy',
            name: 'ListeningLegacy',
            component: () => import('../views/listening.vue'),
            meta: { requiresAuth: true, hidden: true }
        },
        {
            path: '/reading',
            name: 'Reading',
            component: () => import('../views/home.vue'), // 暂时指向首页，后续开发
        },
        {
            path: '/text',
            name: 'Text',
            component: () => import('../views/text.vue'),
        },
        {
            path: '/chapter5',
            name: 'Chapter5',
            component: () => import('../views/Chapter5.vue'),
            meta: { requiresAuth: true, hidden: true }
        }
    ]
})

// 全局前置路由守卫
router.beforeEach(async (to, from, next) => {
    if (to.path === '/@branding') {
        const { isLoggedIn, getUserInfo } = await import('@/stores/userStore');
        if (!isLoggedIn.value) {
            await getUserInfo();
        }
        if (isLoggedIn.value) {
            next('/');
            return;
        }
        next();
        return;
    }

    // 如果路由需要认证
    if (to.meta.requiresAuth) {
        // 检查是否在登录/注册页面
        if (to.path === '/login' || to.path === '/register') {
            next();
            return;
        }

        // 检查用户是否已登录
        const { isLoggedIn, user, getUserInfo } = await import('@/stores/userStore');
        if (!isLoggedIn.value) {
            // 如果用户未登录，尝试获取用户信息
            try {
                await getUserInfo();
                // 如果获取后仍未登录，重定向到登录页
                if (!isLoggedIn.value) {
                    next(to.path === '/' ? '/@branding' : '/login');
                    return;
                }
            } catch (error) {
                console.error('获取用户信息失败:', error);
                next(to.path === '/' ? '/@branding' : '/login');
                return;
            }
        }

        // 路由守卫改善页面访问体验；真正的权限仍由后端接口再次校验。
        if (to.meta.requiresManagementAccess && !['admin', 'manager'].includes(user.value?.role || '')) {
            next('/');
            return;
        }

        next();
    } else {
        next();
    }
})

export default router
