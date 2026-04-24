<template>
  <div class="view-container">
    <!-- 搜索栏 -->
    <el-card style="margin-bottom: 16px">
      <el-form :inline="true" :model="filters">
        <el-form-item label="用户名">
          <el-input v-model="filters.username" placeholder="输入用户名搜索" clearable style="width: 200px" @keyup.enter="handleSearch" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- 数据表格 -->
    <el-card>
      <el-table :data="tableData" v-loading="loading" border stripe>
        <el-table-column label="用户名" prop="username" width="140" />
        <el-table-column label="VIP 状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="row.isVip ? 'success' : 'info'">{{ row.isVip ? 'VIP' : '普通' }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="VIP 到期时间" width="180">
          <template #default="{ row }">{{ formatTime(row.vipExpireAt) }}</template>
        </el-table-column>
        <el-table-column label="注册时间" width="180">
          <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column label="最后登录" width="180">
          <template #default="{ row }">{{ formatTime(row.lastLoginAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="120" align="center">
          <template #default="{ row }">
            <el-button
              v-if="row.isVip"
              type="danger"
              link
              @click="handleBanVip(row)"
            >封停 VIP</el-button>
            <span v-else style="color: #999">-</span>
          </template>
        </el-table-column>
      </el-table>

      <div style="margin-top: 16px; display: flex; justify-content: flex-end">
        <el-pagination
          v-model:current-page="currentPage"
          :page-size="pageSize"
          :total="total"
          layout="total, prev, pager, next"
          @current-change="fetchList"
        />
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { listUsers, banVip } from '@/api/users'
import type { UserListItem } from '@/api/users'

const loading = ref(false)
const tableData = ref<UserListItem[]>([])
const total = ref(0)
const currentPage = ref(1)
const pageSize = 20

const filters = reactive({ username: '' })

function formatTime(iso: string | null): string {
  if (!iso) return '-'
  return new Date(iso).toLocaleString('zh-CN')
}

async function fetchList() {
  loading.value = true
  try {
    const res = await listUsers({
      page: currentPage.value,
      pageSize,
      username: filters.username || undefined,
    })
    tableData.value = res.data.items
    total.value = res.data.total
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  currentPage.value = 1
  fetchList()
}

function handleReset() {
  filters.username = ''
  currentPage.value = 1
  fetchList()
}

async function handleBanVip(row: UserListItem) {
  try {
    await ElMessageBox.confirm(
      `确定封停用户「${row.username}」的 VIP 权限？此操作将立即生效且不可撤销。`,
      '封停 VIP 确认',
      { confirmButtonText: '确认封停', cancelButtonText: '取消', type: 'warning' }
    )
    await banVip(row.id)
    ElMessage.success(`已封停用户「${row.username}」的 VIP`)
    fetchList()
  } catch {
    // 用户取消或 axios 拦截器已处理
  }
}

onMounted(fetchList)
</script>

<style scoped>
.view-container { padding: 20px; }
</style>
