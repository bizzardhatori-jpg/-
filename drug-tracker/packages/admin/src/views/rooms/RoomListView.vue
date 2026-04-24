<template>
  <div class="view-container">
    <!-- 搜索栏 -->
    <el-card style="margin-bottom: 16px">
      <el-form :inline="true" :model="filters">
        <el-form-item label="房间号">
          <el-input v-model="filters.roomId" placeholder="输入房间号搜索" clearable style="width: 200px" @keyup.enter="handleSearch" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- 数据表格 -->
    <el-card>
      <template #header>
        <div style="display: flex; justify-content: space-between; align-items: center">
          <span>在线房间（{{ tableData.length }} 个）</span>
          <el-button @click="fetchList" :loading="loading">刷新</el-button>
        </div>
      </template>

      <el-table :data="tableData" v-loading="loading" border stripe>
        <el-table-column label="房间号" prop="roomId" width="140">
          <template #default="{ row }">
            <span style="font-family: monospace; font-weight: bold">{{ row.roomId }}</span>
          </template>
        </el-table-column>
        <el-table-column label="房主" prop="hostUsername" width="140" />
        <el-table-column label="当前人数" width="100" align="center">
          <template #default="{ row }">
            <el-tag>{{ row.memberCount }} / 8</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="180">
          <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="120" align="center">
          <template #default="{ row }">
            <el-button type="danger" link @click="handleDissolve(row)">强制解散</el-button>
          </template>
        </el-table-column>
      </el-table>

      <div v-if="tableData.length === 0 && !loading" style="text-align: center; padding: 40px; color: #999">
        当前没有在线房间
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted, onUnmounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { listActiveRooms, forceDissolveRoom } from '@/api/rooms'
import type { ActiveRoomItem } from '@/api/rooms'

const loading = ref(false)
const tableData = ref<ActiveRoomItem[]>([])
const filters = reactive({ roomId: '' })
let refreshTimer: ReturnType<typeof setInterval> | null = null

function formatTime(iso: string | null): string {
  if (!iso) return '-'
  return new Date(iso).toLocaleString('zh-CN')
}

async function fetchList() {
  loading.value = true
  try {
    const search = filters.roomId.trim() || undefined
    const res = await listActiveRooms(search)
    tableData.value = res.data
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  fetchList()
}

function handleReset() {
  filters.roomId = ''
  fetchList()
}

async function handleDissolve(room: ActiveRoomItem) {
  try {
    await ElMessageBox.confirm(
      `确定强制解散房间「${room.roomId}」？该房间当前有 ${room.memberCount} 人，所有成员将被踢出。`,
      '强制解散确认',
      { confirmButtonText: '确认解散', cancelButtonText: '取消', type: 'warning' }
    )
    const res = await forceDissolveRoom(room.roomId)
    ElMessage.success(`已解散房间「${room.roomId}」，${res.data.memberCount} 名成员已被踢出`)
    fetchList()
  } catch {
    // 用户取消或 axios 拦截器已处理
  }
}

onMounted(() => {
  fetchList()
  // 自动刷新：每 30 秒轮询
  refreshTimer = setInterval(fetchList, 30000)
})

onUnmounted(() => {
  if (refreshTimer) clearInterval(refreshTimer)
})
</script>

<style scoped>
.view-container { padding: 20px; }
</style>
