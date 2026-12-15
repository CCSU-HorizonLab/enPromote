<template>
  <AdminLayout title="控制台与用户管理" subtitle="查看平台运行概览、CMS 内容统计及账号生命周期管理">
    <template #actions>
      <button v-if="isAdmin" type="button" class="cms-btn cms-btn-primary" @click="openCreateModal">
        + 新建用户
      </button>
    </template>

    <!-- 1. KPI 概览网格 -->
    <section class="kpi-grid" aria-label="平台概览指标">
      <div class="kpi-card">
        <span class="kpi-label">总注册用户</span>
        <strong class="kpi-value">{{ overview?.totalUsers ?? '—' }}</strong>
        <span class="kpi-meta">今日新增 {{ overview?.newUsersToday ?? 0 }} · 活跃 {{ overview?.activeAccounts ?? 0 }}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">今日学习活跃</span>
        <strong class="kpi-value">{{ overview?.todayLearners ?? '—' }}</strong>
        <span class="kpi-meta">今日背词 {{ overview?.todayLearnedWords ?? 0 }} · 累计 {{ overview?.totalLearnedWords ?? 0 }}</span>
      </div>
      <router-link to="/admin/chapters" class="kpi-card kpi-link">
        <span class="kpi-label">已发布章节</span>
        <strong class="kpi-value">{{ overview?.publishedChapters ?? '—' }}</strong>
        <span class="kpi-meta">点击管理关卡与章节 →</span>
      </router-link>
      <router-link to="/admin/words" class="kpi-card kpi-link">
        <span class="kpi-label">词库总词条</span>
        <strong class="kpi-value">{{ overview?.totalWords ?? '—' }}</strong>
        <span class="kpi-meta">点击管理词库与批量导入 →</span>
      </router-link>
      <router-link to="/admin/scenarios" class="kpi-card kpi-link">
        <span class="kpi-label">已发布 AVG 剧本</span>
        <strong class="kpi-value">{{ overview?.publishedScenarios ?? '—' }}</strong>
        <span class="kpi-meta">点击配置回合与 NPC →</span>
      </router-link>
    </section>

    <div v-if="feedbackMessage" class="cms-alert cms-alert-success">
      <span>{{ feedbackMessage }}</span>
      <button type="button" class="cms-btn cms-btn-sm" @click="feedbackMessage = ''">关闭</button>
    </div>

    <div v-if="errorMessage" class="cms-alert cms-alert-error" role="alert">
      <span>{{ errorMessage }}</span>
      <button type="button" class="cms-btn cms-btn-sm" @click="loadAll">重试</button>
    </div>

    <!-- 2. 用户列表面板 -->
    <section class="cms-panel">
      <div class="cms-panel-header">
        <h2>用户账号管理</h2>
        <span class="cms-hint">支持按用户名、邮箱、手机号搜索与角色/状态组合筛选</span>
      </div>

      <div class="cms-panel-body">
        <form class="cms-toolbar" @submit.prevent="applySearch">
          <div class="cms-filters">
            <input
              v-model="searchDraft"
              type="search"
              class="cms-input search-input"
              placeholder="搜索用户名 / 邮箱 / 手机号"
            />
            <select v-model="roleDraft" class="cms-select" aria-label="按角色筛选">
              <option value="">全部角色</option>
              <option value="user">普通学员 (user)</option>
              <option value="manager">只读运营 (manager)</option>
              <option value="admin">管理员 (admin)</option>
            </select>
            <select v-model="statusDraft" class="cms-select" aria-label="按状态筛选">
              <option value="">全部状态</option>
              <option value="active">正常 (active)</option>
              <option value="disabled">已禁用 (disabled)</option>
              <option value="pending">待验证 (pending)</option>
            </select>
            <button type="submit" class="cms-btn cms-btn-primary" :disabled="loading">查询</button>
            <button type="button" class="cms-btn" :disabled="loading" @click="resetFilters">重置</button>
          </div>
        </form>

        <div class="cms-table-wrap">
          <table class="cms-table">
            <thead>
              <tr>
                <th>用户名</th>
                <th>角色</th>
                <th>状态</th>
                <th>邮箱 / 手机号</th>
                <th>当前章节</th>
                <th>累计掌握词汇</th>
                <th>注册时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="loading">
                <td colspan="8" class="cms-empty">正在加载用户列表…</td>
              </tr>
              <tr v-else-if="users.length === 0">
                <td colspan="8" class="cms-empty">暂无符合筛选条件的用户</td>
              </tr>
              <tr v-for="account in users" v-else :key="account._id">
                <td>
                  <div class="user-name-cell">
                    <strong>{{ account.username }}</strong>
                    <span v-if="isSelfAccount(account)" class="cms-badge cms-badge-blue">当前登录</span>
                  </div>
                </td>
                <td>
                  <span class="cms-badge" :class="roleBadgeClass(account.role)">
                    {{ roleLabel(account.role) }}
                  </span>
                </td>
                <td>
                  <span class="cms-badge" :class="statusBadgeClass(account.status)">
                    {{ statusLabel(account.status) }}
                  </span>
                </td>
                <td>
                  <div class="contact-cell">
                    <span>{{ account.email || '—' }}</span>
                    <small v-if="account.phone">{{ account.phone }}</small>
                  </div>
                </td>
                <td>
                  <span class="cms-badge cms-badge-slate">{{ account.currentChapter || 'A' }}</span>
                </td>
                <td>{{ account.totalWords ?? account.cet4?.learnedWords ?? 0 }}</td>
                <td>{{ formatAdminDate(account.createdAt || account.createTime) }}</td>
                <td>
                  <div class="cms-actions-cell">
                    <button type="button" class="cms-btn cms-btn-sm" @click="openDetails(account._id)">
                      详情
                    </button>
                    <button
                      v-if="isAdmin"
                      type="button"
                      class="cms-btn cms-btn-sm"
                      @click="openEditModal(account)"
                    >
                      编辑
                    </button>
                    <button
                      v-if="isAdmin && account.role === 'user' && !isSelfAccount(account)"
                      type="button"
                      class="cms-btn cms-btn-sm"
                      :class="account.status === 'disabled' ? 'cms-btn-success' : 'cms-btn-danger'"
                      :disabled="mutatingId === account._id"
                      @click="openQuickStatusModal(account)"
                    >
                      {{ account.status === 'disabled' ? '启用' : '禁用' }}
                    </button>
                    <button
                      v-if="isAdmin && !isSelfAccount(account)"
                      type="button"
                      class="cms-btn cms-btn-sm cms-btn-danger"
                      :disabled="mutatingId === account._id"
                      @click="openDeleteModal(account)"
                    >
                      删除
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <footer class="cms-pagination">
          <span>共 {{ pagination.total }} 位用户 · 第 {{ pagination.page }} / {{ Math.max(pagination.totalPages, 1) }} 页</span>
          <div class="cms-pagination-actions">
            <button
              type="button"
              class="cms-btn cms-btn-sm"
              :disabled="loading || pagination.page <= 1"
              @click="changePage(-1)"
            >
              上一页
            </button>
            <button
              type="button"
              class="cms-btn cms-btn-sm"
              :disabled="loading || pagination.page >= pagination.totalPages"
              @click="changePage(1)"
            >
              下一页
            </button>
          </div>
        </footer>
      </div>
    </section>

    <!-- 3. 用户详情与章节进度弹窗 -->
    <div v-if="detailOpen" class="cms-modal-backdrop" @click.self="closeDetails">
      <div class="cms-modal cms-modal-lg" role="dialog" aria-modal="true" aria-label="用户详情">
        <div class="cms-modal-header">
          <h3>用户详情：{{ selectedUser?.username || '加载中…' }}</h3>
          <button type="button" class="cms-btn cms-btn-sm" @click="closeDetails">关闭</button>
        </div>
        <div class="cms-modal-body">
          <div v-if="detailLoading" class="cms-empty">正在读取用户详细档案…</div>
          <template v-else-if="selectedUser">
            <div class="detail-summary-grid">
              <div class="detail-item">
                <label>用户 ID</label>
                <code>{{ selectedUser._id }}</code>
              </div>
              <div class="detail-item">
                <label>角色 / 状态</label>
                <span>{{ roleLabel(selectedUser.role) }} / {{ statusLabel(selectedUser.status) }}</span>
              </div>
              <div class="detail-item">
                <label>邮箱 / 手机</label>
                <span>{{ selectedUser.email || '未绑定' }} · {{ selectedUser.phone || '未绑定' }}</span>
              </div>
              <div class="detail-item">
                <label>验证与连胜</label>
                <span>{{ selectedUser.isVerified ? '已验证' : '未验证' }} · 连胜 {{ selectedUser.cet4?.streakDays ?? 0 }} 天</span>
              </div>
              <div class="detail-item">
                <label>今日学习 / 累计词量</label>
                <span>{{ selectedUser.cet4?.todayStudiedWords ?? 0 }} / {{ selectedUser.totalWords ?? selectedUser.cet4?.learnedWords ?? 0 }}</span>
              </div>
              <div class="detail-item">
                <label>最近学习时间</label>
                <span>{{ formatAdminDateTime(selectedUser.cet4?.lastStudyTime) }}</span>
              </div>
            </div>

            <div class="detail-chapters">
              <h4>章节闯关与 AVG Boss 战进度</h4>
              <div v-if="!selectedUser.chapters || Object.keys(selectedUser.chapters).length === 0" class="cms-hint">
                暂无章节进度记录
              </div>
              <div v-else class="cms-table-wrap">
                <table class="cms-table">
                  <thead>
                    <tr>
                      <th>章节</th>
                      <th>当前关卡</th>
                      <th>已完成词数</th>
                      <th>AVG 星级 / 分数</th>
                      <th>通关特权 (Exempted)</th>
                      <th v-if="isAdmin">教务干预</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="(prog, chId) in selectedUser.chapters" :key="chId">
                      <td><strong>{{ chId }}</strong></td>
                      <td>Level {{ prog.level || 1 }}</td>
                      <td>{{ prog.completedWords || 0 }}</td>
                      <td>
                        {{ prog.avgStars || 0 }} 星 / {{ prog.avgScore || 0 }} 分
                        <small v-if="prog.avgPrestigeTier">({{ prog.avgPrestigeTier }})</small>
                      </td>
                      <td>
                        <span class="cms-badge" :class="prog.privilegeExempted ? 'cms-badge-green' : 'cms-badge-slate'">
                          {{ prog.privilegeExempted ? '已授予免修特权' : '常规修炼' }}
                        </span>
                      </td>
                      <td v-if="isAdmin">
                        <div class="cms-actions-cell">
                          <button
                            type="button"
                            class="cms-btn cms-btn-sm"
                            :disabled="mutatingId === selectedUser._id"
                            @click="toggleUserPrivilege(selectedUser._id, String(chId), !prog.privilegeExempted)"
                          >
                            {{ prog.privilegeExempted ? '取消特权' : '授予特权' }}
                          </button>
                          <button
                            type="button"
                            class="cms-btn cms-btn-sm cms-btn-danger"
                            :disabled="mutatingId === selectedUser._id"
                            @click="resetUserChapterProgress(selectedUser._id, String(chId))"
                          >
                            重置进度
                          </button>
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </template>
        </div>
        <div class="cms-modal-footer">
          <button type="button" class="cms-btn" @click="closeDetails">关闭</button>
        </div>
      </div>
    </div>

    <!-- 4. 新建 / 编辑用户弹窗 -->
    <div v-if="formModalOpen" class="cms-modal-backdrop" @click.self="closeFormModal">
      <form class="cms-modal" @submit.prevent="submitUserForm">
        <div class="cms-modal-header">
          <h3>{{ formMode === 'create' ? '新建平台用户' : `编辑用户：${formState.username}` }}</h3>
          <button type="button" class="cms-btn cms-btn-sm" @click="closeFormModal">关闭</button>
        </div>
        <div class="cms-modal-body">
          <div v-if="modalError" class="cms-alert cms-alert-error">{{ modalError }}</div>
          <div class="cms-form-grid">
            <div class="cms-form-field">
              <label>用户名 *</label>
              <input
                v-model="formState.username"
                class="cms-input"
                required
                minlength="2"
                maxlength="32"
                :disabled="formMode === 'edit'"
                placeholder="2~32 位字符"
              />
            </div>

            <div class="cms-form-field">
              <label>{{ formMode === 'create' ? '初始密码 *' : '重置密码（留空不修改）' }}</label>
              <input
                v-model="formState.password"
                type="password"
                class="cms-input"
                :required="formMode === 'create'"
                minlength="6"
                autocomplete="new-password"
                placeholder="至少 6 位密码"
              />
            </div>

            <div class="cms-form-field">
              <label>系统角色</label>
              <select
                v-model="formState.role"
                class="cms-select"
                :disabled="formMode === 'edit' && editingIsSelf"
              >
                <option value="user">普通学员 (user)</option>
                <option value="manager">只读运营 (manager)</option>
                <option value="admin">超级管理员 (admin)</option>
              </select>
            </div>

            <div class="cms-form-field">
              <label>账号状态</label>
              <select
                v-model="formState.status"
                class="cms-select"
                :disabled="formMode === 'edit' && editingIsSelf"
              >
                <option value="active">正常 (active)</option>
                <option value="disabled">已禁用 (disabled)</option>
                <option value="pending">待验证 (pending)</option>
              </select>
            </div>

            <div class="cms-form-field">
              <label>绑定邮箱</label>
              <input v-model="formState.email" type="email" class="cms-input" placeholder="可选，如 student@example.com" />
            </div>

            <div class="cms-form-field">
              <label>绑定手机号</label>
              <input v-model="formState.phone" class="cms-input" placeholder="可选，11 位手机号" />
            </div>

            <div class="cms-form-field">
              <label>当前主线章节</label>
              <select v-model="formState.currentChapter" class="cms-select">
                <option v-for="ch in chapterOptions" :key="ch.chapterId" :value="ch.chapterId">
                  {{ ch.chapterId }} - {{ ch.name }}
                </option>
              </select>
            </div>

            <div class="cms-form-field">
              <label>邮箱/账号校验状态</label>
              <select v-model="formState.isVerified" class="cms-select">
                <option :value="true">已验证</option>
                <option :value="false">未验证</option>
              </select>
            </div>

            <div class="cms-form-field full">
              <label>操作原因 / 审计备注</label>
              <input
                v-model="formState.reason"
                class="cms-input"
                maxlength="200"
                placeholder="将写入管理审计日志（可选）"
              />
            </div>
          </div>
        </div>
        <div class="cms-modal-footer">
          <button type="button" class="cms-btn" @click="closeFormModal">取消</button>
          <button type="submit" class="cms-btn cms-btn-primary" :disabled="submittingForm">
            {{ submittingForm ? '保存中…' : (formMode === 'create' ? '确认创建' : '保存修改') }}
          </button>
        </div>
      </form>
    </div>

    <!-- 5. 原因确认弹窗（状态切换 / 删除用户） -->
    <div v-if="confirmDialog" class="cms-modal-backdrop" @click.self="confirmDialog = null">
      <form class="cms-modal" @submit.prevent="executeConfirmDialog">
        <div class="cms-modal-header">
          <h3>{{ confirmDialog.title }}</h3>
          <button type="button" class="cms-btn cms-btn-sm" @click="confirmDialog = null">关闭</button>
        </div>
        <div class="cms-modal-body">
          <p class="confirm-desc">{{ confirmDialog.description }}</p>
          <div class="cms-form-field">
            <label>操作原因（将记录在管理审计日志中）</label>
            <input
              v-model="confirmDialog.reason"
              class="cms-input"
              maxlength="200"
              placeholder="例如：账号违规、测试账号清理等（可选）"
            />
          </div>
        </div>
        <div class="cms-modal-footer">
          <button type="button" class="cms-btn" @click="confirmDialog = null">取消</button>
          <button
            type="submit"
            class="cms-btn"
            :class="confirmDialog.danger ? 'cms-btn-danger' : 'cms-btn-primary'"
            :disabled="Boolean(mutatingId)"
          >
            {{ confirmDialog.confirmLabel }}
          </button>
        </div>
      </form>
    </div>
  </AdminLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import AdminLayout from '@/components/admin/AdminLayout.vue'
import {
  createAdminUser,
  deleteAdminUser,
  getAdminOverview,
  getAdminUser,
  getAdminUsers,
  setAdminUserStatus,
  updateAdminUser
} from '@/api/admin'
import type { AdminOverview, AdminUser, AdminUserRole, AdminUserStatus } from '@/api/admin'
import { getCmsChapters } from '@/api/adminCms'
import type { CmsChapter } from '@/api/adminCms'
import { user } from '@/stores/userStore'
import {
  extractArrayData,
  extractPagedData,
  formatAdminDate,
  formatAdminDateTime,
  getApiErrorMessage
} from '@/utils/adminHelpers'

const pageSize = 15
const overview = ref<AdminOverview | null>(null)
const users = ref<AdminUser[]>([])
const chapters = ref<CmsChapter[]>([])
const loading = ref(false)
const detailOpen = ref(false)
const detailLoading = ref(false)
const selectedUser = ref<AdminUser | null>(null)
const mutatingId = ref('')
const errorMessage = ref('')
const feedbackMessage = ref('')

const searchDraft = ref('')
const roleDraft = ref('')
const statusDraft = ref('')
const searchApplied = ref('')
const roleApplied = ref('')
const statusApplied = ref('')
const pagination = ref({ page: 1, pageSize, total: 0, totalPages: 0 })

const isAdmin = computed(() => user.value?.role === 'admin')

const chapterOptions = computed(() => {
  if (chapters.value.length > 0) return chapters.value
  return [
    { chapterId: 'A', name: '酒店大堂入住谈判' } as CmsChapter,
    { chapterId: 'B', name: '机场值机与行李托运' } as CmsChapter
  ]
})

// 新建 / 编辑用户弹窗状态
const formModalOpen = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const editingUserId = ref('')
const editingIsSelf = ref(false)
const submittingForm = ref(false)
const modalError = ref('')
const formState = ref({
  username: '',
  password: '',
  role: 'user' as AdminUserRole,
  status: 'active' as AdminUserStatus,
  email: '',
  phone: '',
  currentChapter: 'A',
  isVerified: true,
  reason: ''
})

// 二次确认弹窗状态
const confirmDialog = ref<{
  type: 'status' | 'delete'
  account: AdminUser
  nextStatus?: 'active' | 'disabled'
  title: string
  description: string
  confirmLabel: string
  danger: boolean
  reason: string
} | null>(null)

function isSelfAccount(account: Pick<AdminUser, '_id' | 'username'>) {
  const selfId = user.value?.id || (user.value as { _id?: string } | null)?._id
  if (selfId && String(selfId) === String(account._id)) return true
  return Boolean(user.value?.username && user.value.username === account.username)
}

function roleLabel(role?: string) {
  if (role === 'admin') return '管理员'
  if (role === 'manager') return '运营只读'
  return '普通用户'
}

function roleBadgeClass(role?: string) {
  if (role === 'admin') return 'cms-badge-blue'
  if (role === 'manager') return 'cms-badge-amber'
  return 'cms-badge-slate'
}

function statusLabel(status?: string) {
  if (status === 'disabled') return '已禁用'
  if (status === 'pending') return '待验证'
  return '正常'
}

function statusBadgeClass(status?: string) {
  if (status === 'disabled') return 'cms-badge-red'
  if (status === 'pending') return 'cms-badge-amber'
  return 'cms-badge-green'
}

async function loadOverview() {
  const res = await getAdminOverview()
  overview.value = res.data.data
}

async function loadChaptersList() {
  try {
    const res = await getCmsChapters()
    chapters.value = extractArrayData<CmsChapter>(res.data)
  } catch {
    // 章节下拉回退默认列表，不阻塞用户管理主流程
  }
}

async function loadUsers() {
  loading.value = true
  errorMessage.value = ''
  try {
    const res = await getAdminUsers({
      search: searchApplied.value || undefined,
      role: roleApplied.value || undefined,
      status: statusApplied.value || undefined,
      page: pagination.value.page,
      pageSize
    })
    const parsed = extractPagedData<AdminUser>(res.data, pageSize)
    users.value = parsed.items
    pagination.value = parsed.pagination
  } catch (error) {
    errorMessage.value = getApiErrorMessage(error, '加载用户列表失败')
  } finally {
    loading.value = false
  }
}

async function loadAll() {
  errorMessage.value = ''
  try {
    await Promise.all([loadOverview(), loadUsers(), loadChaptersList()])
  } catch (error) {
    errorMessage.value = getApiErrorMessage(error, '加载后台概览失败')
  }
}

function applySearch() {
  searchApplied.value = searchDraft.value.trim()
  roleApplied.value = roleDraft.value
  statusApplied.value = statusDraft.value
  pagination.value.page = 1
  loadUsers()
}

function resetFilters() {
  searchDraft.value = ''
  roleDraft.value = ''
  statusDraft.value = ''
  applySearch()
}

function changePage(offset: number) {
  pagination.value.page += offset
  loadUsers()
}

async function openDetails(userId: string) {
  detailOpen.value = true
  detailLoading.value = true
  selectedUser.value = null
  try {
    const res = await getAdminUser(userId)
    selectedUser.value = res.data.data
  } catch (error) {
    errorMessage.value = getApiErrorMessage(error, '获取用户详情失败')
    detailOpen.value = false
  } finally {
    detailLoading.value = false
  }
}

function closeDetails() {
  detailOpen.value = false
  selectedUser.value = null
  detailLoading.value = false
}

function openCreateModal() {
  formMode.value = 'create'
  editingUserId.value = ''
  editingIsSelf.value = false
  modalError.value = ''
  formState.value = {
    username: '',
    password: '',
    role: 'user',
    status: 'active',
    email: '',
    phone: '',
    currentChapter: chapterOptions.value[0]?.chapterId || 'A',
    isVerified: true,
    reason: ''
  }
  formModalOpen.value = true
}

function openEditModal(account: AdminUser) {
  formMode.value = 'edit'
  editingUserId.value = account._id
  editingIsSelf.value = isSelfAccount(account)
  modalError.value = ''
  formState.value = {
    username: account.username,
    password: '',
    role: account.role || 'user',
    status: account.status || 'active',
    email: account.email || '',
    phone: account.phone || '',
    currentChapter: account.currentChapter || 'A',
    isVerified: account.isVerified !== false,
    reason: ''
  }
  formModalOpen.value = true
}

function closeFormModal() {
  formModalOpen.value = false
  modalError.value = ''
}

async function submitUserForm() {
  submittingForm.value = true
  modalError.value = ''
  try {
    if (formMode.value === 'create') {
      await createAdminUser({
        username: formState.value.username.trim(),
        password: formState.value.password,
        role: formState.value.role,
        status: formState.value.status,
        email: formState.value.email.trim(),
        phone: formState.value.phone.trim(),
        currentChapter: formState.value.currentChapter,
        isVerified: formState.value.isVerified,
        reason: formState.value.reason.trim()
      })
      feedbackMessage.value = `用户 "${formState.value.username.trim()}" 创建成功`
    } else {
      await updateAdminUser(editingUserId.value, {
        email: formState.value.email.trim(),
        phone: formState.value.phone.trim(),
        role: formState.value.role,
        status: formState.value.status,
        currentChapter: formState.value.currentChapter,
        isVerified: formState.value.isVerified,
        ...(formState.value.password ? { newPassword: formState.value.password } : {}),
        reason: formState.value.reason.trim()
      })
      feedbackMessage.value = `用户 "${formState.value.username}" 信息已更新`
    }
    formModalOpen.value = false
    await Promise.all([loadOverview(), loadUsers()])
  } catch (error) {
    modalError.value = getApiErrorMessage(error, '保存用户信息失败')
  } finally {
    submittingForm.value = false
  }
}

function openQuickStatusModal(account: AdminUser) {
  const nextStatus: 'active' | 'disabled' = account.status === 'disabled' ? 'active' : 'disabled'
  confirmDialog.value = {
    type: 'status',
    account,
    nextStatus,
    title: nextStatus === 'disabled' ? '确认禁用账号' : '确认启用账号',
    description:
      nextStatus === 'disabled'
        ? `禁用后用户 "${account.username}" 将立即无法登录学习平台。`
        : `确定重新启用用户 "${account.username}" 的登录权限吗？`,
    confirmLabel: nextStatus === 'disabled' ? '确认禁用' : '确认启用',
    danger: nextStatus === 'disabled',
    reason: ''
  }
}

function openDeleteModal(account: AdminUser) {
  confirmDialog.value = {
    type: 'delete',
    account,
    title: '确认删除用户',
    description: `即将永久删除账号 "${account.username}" 及其学习档案记录，此操作不可恢复。`,
    confirmLabel: '确认删除',
    danger: true,
    reason: ''
  }
}

async function executeConfirmDialog() {
  if (!confirmDialog.value) return
  const dialog = confirmDialog.value
  mutatingId.value = dialog.account._id
  errorMessage.value = ''
  try {
    if (dialog.type === 'status' && dialog.nextStatus) {
      await setAdminUserStatus(dialog.account._id, dialog.nextStatus, dialog.reason.trim())
      feedbackMessage.value = `账号 "${dialog.account.username}" 已${dialog.nextStatus === 'disabled' ? '禁用' : '启用'}`
    } else if (dialog.type === 'delete') {
      await deleteAdminUser(dialog.account._id, dialog.reason.trim())
      feedbackMessage.value = `账号 "${dialog.account.username}" 已删除`
      if (selectedUser.value?._id === dialog.account._id) {
        closeDetails()
      }
    }
    confirmDialog.value = null
    await Promise.all([loadOverview(), loadUsers()])
  } catch (error) {
    errorMessage.value = getApiErrorMessage(error, '操作失败')
    confirmDialog.value = null
  } finally {
    mutatingId.value = ''
  }
}

async function toggleUserPrivilege(userId: string, chapterId: string, nextValue: boolean) {
  mutatingId.value = userId
  try {
    const res = await updateAdminUser(userId, {
      privilegeChapterId: chapterId,
      privilegeExempted: nextValue,
      reason: `后台切换章节 ${chapterId} 免修特权为 ${nextValue ? '开启' : '关闭'}`
    })
    selectedUser.value = res.data.data
    feedbackMessage.value = `已更新章节 ${chapterId} 免修特权`
  } catch (error) {
    errorMessage.value = getApiErrorMessage(error, '切换免修特权失败')
  } finally {
    mutatingId.value = ''
  }
}

async function resetUserChapterProgress(userId: string, chapterId: string) {
  if (!window.confirm(`确定重置该用户在章节 ${chapterId} 的所有关卡和 AVG 星级记录吗？`)) return
  mutatingId.value = userId
  try {
    const res = await updateAdminUser(userId, {
      resetChapterId: chapterId,
      reason: `后台重置章节 ${chapterId} 进度`
    })
    selectedUser.value = res.data.data
    feedbackMessage.value = `已重置章节 ${chapterId} 进度`
  } catch (error) {
    errorMessage.value = getApiErrorMessage(error, '重置章节进度失败')
  } finally {
    mutatingId.value = ''
  }
}

onMounted(loadAll)
</script>

<style scoped>
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 14px;
  margin-bottom: 18px;
}

.kpi-card {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  text-decoration: none;
  color: inherit;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
  transition: border-color 0.15s ease, transform 0.15s ease;
}

.kpi-link:hover {
  border-color: #93c5fd;
  transform: translateY(-1px);
}

.kpi-label {
  font-size: 12px;
  font-weight: 600;
  color: #64748b;
}

.kpi-value {
  font-size: 26px;
  font-weight: 700;
  color: #0f172a;
  line-height: 1.1;
}

.kpi-meta {
  font-size: 12px;
  color: #64748b;
}

.search-input {
  min-width: 220px;
  flex: 1;
  max-width: 320px;
}

.user-name-cell {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.contact-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.contact-cell small {
  color: #64748b;
  font-size: 11px;
}

.detail-summary-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 18px;
}

.detail-item {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.detail-item label {
  font-size: 11px;
  font-weight: 600;
  color: #64748b;
}

.detail-item span,
.detail-item code {
  font-size: 13px;
  color: #0f172a;
  word-break: break-all;
}

.detail-chapters h4 {
  margin: 0 0 10px;
  font-size: 14px;
  color: #0f172a;
}

.confirm-desc {
  margin: 0 0 14px;
  font-size: 13.5px;
  line-height: 1.6;
  color: #334155;
}

@media (max-width: 1180px) {
  .kpi-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .detail-summary-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .kpi-grid,
  .detail-summary-grid {
    grid-template-columns: 1fr;
  }
}
</style>
