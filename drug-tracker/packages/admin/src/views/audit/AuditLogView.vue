<template>
  <div class="view-container">
    <!-- 筛选区域 -->
    <el-card style="margin-bottom: 16px">
      <el-form :inline="true">
        <el-form-item label="操作类型">
          <el-select v-model="filters.action" clearable placeholder="全部" style="width: 180px">
            <el-option label="封停 VIP" value="BAN_VIP" />
            <el-option label="解散房间" value="DISSOLVE_ROOM" />
            <el-option label="生成卡密" value="GENERATE_CDK" />
            <el-option label="作废卡密" value="REVOKE_CDK_BATCH" />
          </el-select>
        </el-form-item>
        <el-form-item label="操作人">
          <el-input v-model="filters.operatorName" clearable placeholder="搜索操作人" style="width: 160px" />
        </el-form-item>
        <el-form-item label="时间范围">
          <el-date-picker
            v-model="dateRange"
            type="daterange"
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            value-format="YYYY-MM-DDTHH:mm:ss"
            style="width: 280px"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- 数据表格 -->
    <el-card>
      <el-table :data="tableData" border stripe v-loading="loading">
        <el-table-column label="操作时间" width="180">
          <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column label="操作人" prop="operatorName" width="120" />
        <el-table-column label="操作类型" width="130">
          <template #default="{ row }">
            <el-tag :type="actionTagType(row.action)">{{ actionLabel(row.action) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="对象类型" width="110">
          <template #default="{ row }">{{ targetTypeLabel(row.targetType) }}</template>
        </el-table-column>
        <el-table-column label="对象 ID" prop="targetId" width="160" />
        <el-table-column label="详情">
          <template #default="{ row }">
            <span v-if="row.detail">{{ formatDetail(row.detail) }}</span>
            <span v-else style="color: #999">-</span>
          </template>
        </el-table-column>
      </el-table>

      <!-- 分页 -->
      <div style="display: flex; justify-content: flex-end; margin-top: 16px">
        <el-pagination
          v-model:current-page="pagination.page"
          v-model:page-size="pagination.pageSize"
          :total="pagination.total"
          :page-sizes="[20, 50, 100]"
          layout="total, sizes, prev, pager, next"
          @size-change="fetchData"
          @current-change="fetchData"
        />
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { listAuditLogs } from '@/api/auditLog'
import type { AuditLogItem } from '@/api/auditLog'

const loading = ref(false)
const tableData = ref<AuditLogItem[]>([])
const dateRange = ref<[string, string] | null>(null)

const filters = reactive({
  action: '',
  operatorName: '',
})

const pagination = reactive({
  page: 1,
  pageSize: 20,
  total: 0,
})

const ACTION_LABELS: Record<string, string> = {
  BAN_VIP: '封停 VIP',
  DISSOLVE_ROOM: '解散房间',
  GENERATE_CDK: '生成卡密',
  REVOKE_CDK_BATCH: '作废卡密',
}

const TARGET_TYPE_LABELS: Record<string, string> = {
  User: '用户',
  Room: '房间',
  CdkBatch: '卡密批次',
}

function actionLabel(action: string): string {
  return ACTION_LABELS[action] || action
}

function actionTagType(action: string): 'danger' | 'warning' | 'success' | 'info' {
  if (action === 'BAN_VIP' || action === 'DISSOLVE_ROOM') return 'danger'
  if (action === 'REVOKE_CDK_BATCH') return 'warning'
  return 'success'
}

function targetTypeLabel(type: string): string {
  return TARGET_TYPE_LABELS[type] || type
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleString('zh-CN')
}

function formatDetail(detail: Record<string, unknown>): string {
  const parts: string[] = []
  for (const [key, value] of Object.entries(detail)) {
    parts.push(`${key}: ${value}`)
  }
  return parts.join(', ')
}

async function fetchData() {
  loading.value = true
  try {
    const res = await listAuditLogs({
      page: pagination.page,
      pageSize: pagination.pageSize,
      action: filters.action || undefined,
      operatorName: filters.operatorName || undefined,
      startDate: dateRange.value?.[0] || undefined,
      endDate: dateRange.value?.[1] || undefined,
    })
    const data = (res as unknown as { data: { items: AuditLogItem[]; total: number } }).data
    tableData.value = data.items
    pagination.total = data.total
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  pagination.page = 1
  fetchData()
}

function handleReset() {
  filters.action = ''
  filters.operatorName = ''
  dateRange.value = null
  pagination.page = 1
  fetchData()
}

onMounted(fetchData)
</script>

<style scoped>
.view-container {
  padding: 20px;
}
</style>
