<template>
  <div class="cms-shell">
    <div
      v-if="mobileNavOpen"
      class="cms-sidebar-overlay"
      @click="mobileNavOpen = false"
    />

    <aside class="cms-sidebar" :class="{ open: mobileNavOpen }">
      <div class="cms-brand">
        <div class="cms-brand-logo">WW</div>
        <div class="cms-brand-text">
          <strong>WordWise CMS</strong>
          <span>内容与教务控制台</span>
        </div>
      </div>

      <nav class="cms-nav" aria-label="后台导航">
        <div v-for="group in navGroups" :key="group.title" class="cms-nav-group">
          <div class="cms-nav-group-title">{{ group.title }}</div>
          <router-link
            v-for="item in group.items"
            :key="item.to"
            :to="item.to"
            class="cms-nav-item"
            :class="{ active: isRouteActive(item.to) }"
            @click="mobileNavOpen = false"
          >
            <span class="cms-nav-dot" />
            <span>{{ item.label }}</span>
          </router-link>
        </div>
      </nav>

      <div class="cms-sidebar-footer">
        <div class="cms-operator">
          <div class="cms-operator-name">{{ username || '管理员' }}</div>
          <span class="cms-operator-role" :class="isReadOnly ? 'readonly' : 'admin'">
            {{ isReadOnly ? '只读运营 (Manager)' : '超级管理员 (Admin)' }}
          </span>
        </div>
        <router-link to="/adventure-story" class="cms-back-front">
          ← 返回学生学习端
        </router-link>
      </div>
    </aside>

    <div class="cms-main-wrap">
      <header class="cms-topbar">
        <div class="cms-topbar-left">
          <button
            type="button"
            class="cms-mobile-menu-btn"
            aria-label="展开导航菜单"
            @click="mobileNavOpen = !mobileNavOpen"
          >
            ☰
          </button>
          <div>
            <div class="cms-breadcrumb">
              <span>WordWise CMS</span>
              <span class="sep">/</span>
              <span class="current">{{ title }}</span>
            </div>
            <p v-if="subtitle" class="cms-topbar-subtitle">{{ subtitle }}</p>
          </div>
        </div>

        <div class="cms-topbar-right">
          <slot name="actions" />
          <router-link to="/" class="cms-btn cms-btn-sm">前台首页</router-link>
          <button type="button" class="cms-btn cms-btn-sm cms-btn-danger" @click="handleLogout">
            退出登录
          </button>
        </div>
      </header>

      <main class="cms-workspace">
        <div v-if="isReadOnly" class="cms-alert cms-alert-info">
          <span>
            当前账号角色为 <strong>Manager（只读运营）</strong>：支持查看全部数据与日志，新增/编辑/删除与配置保存操作仅限 Admin 账号执行。
          </span>
        </div>
        <slot />
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { logout } from '@/api/auth'
import { clearUserInfo, user, username } from '@/stores/userStore'
import '@/assets/css/admin-cms.css'

defineProps<{
  title: string
  subtitle?: string
}>()

const route = useRoute()
const router = useRouter()
const mobileNavOpen = ref(false)

const isReadOnly = computed(() => (user.value?.role || '') === 'manager')

const navGroups = [
  {
    title: '平台概览',
    items: [
      { to: '/admin', label: '控制台与用户管理' }
    ]
  },
  {
    title: '内容管理 (CMS)',
    items: [
      { to: '/admin/chapters', label: '章节与关卡管理' },
      { to: '/admin/words', label: '词库内容管理' },
      { to: '/admin/scenarios', label: 'AVG 剧本与 NPC' }
    ]
  },
  {
    title: '系统与审计',
    items: [
      { to: '/admin/ai-config', label: 'AI 模型网关配置' },
      { to: '/admin/logs', label: '系统运行日志' },
      { to: '/admin/audit', label: '管理审计日志' }
    ]
  }
]

function isRouteActive(targetPath: string) {
  if (targetPath === '/admin') {
    return route.path === '/admin'
  }
  return route.path.startsWith(targetPath)
}

async function handleLogout() {
  try {
    await logout()
  } finally {
    clearUserInfo()
    router.push('/login')
  }
}
</script>

<style scoped>
.cms-shell {
  min-height: 100vh;
  display: flex;
  background: #f1f5f9;
  color: #0f172a;
}

.cms-sidebar {
  width: 240px;
  flex-shrink: 0;
  background: #0f172a;
  color: #cbd5e1;
  display: flex;
  flex-direction: column;
  position: sticky;
  top: 0;
  height: 100vh;
  z-index: 50;
  border-right: 1px solid #1e293b;
}

.cms-brand {
  display: flex;
  align-items: center;
  gap: 11px;
  height: 60px;
  padding: 0 18px;
  border-bottom: 1px solid rgba(148, 163, 184, 0.14);
}

.cms-brand-logo {
  width: 34px;
  height: 34px;
  border-radius: 8px;
  background: linear-gradient(135deg, #2563eb, #0ea5e9);
  color: #ffffff;
  font-size: 13px;
  font-weight: 800;
  display: flex;
  align-items: center;
  justify-content: center;
  letter-spacing: 0.03em;
}

.cms-brand-text {
  display: flex;
  flex-direction: column;
  line-height: 1.25;
}

.cms-brand-text strong {
  color: #f8fafc;
  font-size: 14px;
  font-weight: 700;
}

.cms-brand-text span {
  font-size: 11px;
  color: #94a3b8;
}

.cms-nav {
  flex: 1;
  overflow-y: auto;
  padding: 14px 10px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.cms-nav-group {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.cms-nav-group-title {
  padding: 0 10px 4px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: #64748b;
}

.cms-nav-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 12px;
  border-radius: 8px;
  font-size: 13.5px;
  font-weight: 500;
  color: #cbd5e1;
  text-decoration: none;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.cms-nav-item:hover {
  background: rgba(148, 163, 184, 0.12);
  color: #f8fafc;
}

.cms-nav-item.active {
  background: #2563eb;
  color: #ffffff;
  font-weight: 600;
}

.cms-nav-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
  opacity: 0.7;
}

.cms-nav-item.active .cms-nav-dot {
  opacity: 1;
}

.cms-sidebar-footer {
  padding: 14px 14px 16px;
  border-top: 1px solid rgba(148, 163, 184, 0.14);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.cms-operator {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.cms-operator-name {
  font-size: 13px;
  font-weight: 600;
  color: #f8fafc;
}

.cms-operator-role {
  display: inline-flex;
  align-self: flex-start;
  font-size: 11px;
  padding: 2px 7px;
  border-radius: 4px;
}

.cms-operator-role.admin {
  background: rgba(37, 99, 235, 0.25);
  color: #93c5fd;
}

.cms-operator-role.readonly {
  background: rgba(245, 158, 11, 0.2);
  color: #fcd34d;
}

.cms-back-front {
  display: block;
  text-align: center;
  padding: 8px 10px;
  border-radius: 7px;
  border: 1px solid rgba(148, 163, 184, 0.25);
  color: #e2e8f0;
  font-size: 12.5px;
  text-decoration: none;
  transition: background-color 0.15s ease;
}

.cms-back-front:hover {
  background: rgba(148, 163, 184, 0.12);
}

.cms-main-wrap {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.cms-topbar {
  position: sticky;
  top: 0;
  z-index: 30;
  min-height: 60px;
  padding: 10px 24px;
  background: #ffffff;
  border-bottom: 1px solid #e2e8f0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}

.cms-topbar-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.cms-mobile-menu-btn {
  display: none;
  width: 34px;
  height: 34px;
  border: 1px solid #cbd5e1;
  border-radius: 7px;
  background: #ffffff;
  color: #0f172a;
  font-size: 16px;
  cursor: pointer;
}

.cms-breadcrumb {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: #64748b;
}

.cms-breadcrumb .sep {
  color: #cbd5e1;
}

.cms-breadcrumb .current {
  color: #0f172a;
  font-size: 16px;
  font-weight: 700;
}

.cms-topbar-subtitle {
  margin: 2px 0 0;
  font-size: 12px;
  color: #64748b;
}

.cms-topbar-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.cms-workspace {
  flex: 1;
  width: 100%;
  max-width: 1520px;
  margin: 0 auto;
  padding: 20px 24px 36px;
  box-sizing: border-box;
}

.cms-sidebar-overlay {
  display: none;
}

@media (max-width: 960px) {
  .cms-mobile-menu-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .cms-sidebar {
    position: fixed;
    left: 0;
    top: 0;
    transform: translateX(-100%);
    transition: transform 0.2s ease;
  }

  .cms-sidebar.open {
    transform: translateX(0);
  }

  .cms-sidebar-overlay {
    display: block;
    position: fixed;
    inset: 0;
    background: rgba(15, 23, 42, 0.45);
    z-index: 45;
  }

  .cms-workspace {
    padding: 16px;
  }

  .cms-topbar {
    padding: 10px 16px;
  }
}
</style>
