<template>
  <div class="cdk-list">
    <!-- 筛选区域 -->
    <el-card style="margin-bottom: 16px">
      <el-form :inline="true" :model="filters">
        <el-form-item label="状态">
          <el-select v-model="filters.status" placeholder="全部" clearable style="width: 140px">
            <el-option label="未使用" value="unused" />
            <el-option label="已使用" value="used" />
            <el-option label="已作废" value="revoked" />
          </el-select>
        </el-form-item>
        <el-form-item label="批次号">
          <el-input v-model="filters.batchId" placeholder="输入批次号" clearable style="width: 280px" />
        </el-form-item>
        <el-form-item label="卡密码">
          <el-input v-model="filters.code" placeholder="输入卡密码搜索" clearable style="width: 200px" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- 操作栏 + 数据表格 -->
    <el-card>
      <template #header>
        <div style="display: flex; justify-content: space-between; align-items: center">
          <span>卡密列表</span>
          <div>
            <el-dropdown @command="handleExport" style="margin-right: 12px">
              <el-button type="success" :loading="exporting">
                导出 <el-icon class="el-icon--right"><ArrowDown /></el-icon>
              </el-button>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item command="csv">导出 CSV (Excel)</el-dropdown-item>
                  <el-dropdown-item command="txt">导出文本</el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
            <el-button type="danger" @click="showRevokeDialog = true">批次作废</el-button>
          </div>
        </div>
      </template>

      <el-table :data="tableData" v-loading="loading" border stripe>
        <el-table-column label="卡密码" prop="code" width="220">
          <template #default="{ row }">
            <span style="font-family: monospace">{{ maskCode(row.code) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="状态" prop="status" width="100">
          <template #default="{ row }">
            <el-tag :type="statusTagType(row.status)">{{ statusLabel(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="时长类型" prop="type" width="100">
          <template #default="{ row }">{{ typeLabel(row.type) }}</template>
        </el-table-column>
        <el-table-column label="批次号" prop="batchId" width="300">
          <template #default="{ row }">
            <span style="font-family: monospace; font-size: 12px">{{ row.batchId }}</span>
          </template>
        </el-table-column>
        <el-table-column label="激活账号" prop="activatedUsername" width="120">
          <template #default="{ row }">{{ row.activatedUsername || '-' }}</template>
        </el-table-column>
        <el-table-column label="激活时间" prop="activatedAt" width="180">
          <template #default="{ row }">{{ formatTime(row.activatedAt) }}</template>
        </el-table-column>
        <el-table-column label="到期时间" prop="expireAt" width="180">
          <template #default="{ row }">{{ formatTime(row.expireAt) }}</template>
        </el-table-column>
        <el-table-column label="创建时间" prop="createdAt" width="180">
          <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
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

    <!-- 批次作废弹窗 -->
    <el-dialog v-model="showRevokeDialog" title="批次作废" width="440px">
      <el-form>
        <el-form-item label="批次号">
          <el-input v-model="revokeBatchId" placeholder="请输入要作废的批次号" />
        </el-form-item>
      </el-form>
      <p style="color: #e6a23c; font-size: 13px">
        ⚠️ 此操作将作废该批次下所有未使用的卡密，已使用的卡密不受影响，操作不可撤销。
      </p>
      <template #footer>
        <el-button @click="showRevokeDialog = false">取消</el-button>
        <el-button type="danger" :loading="revoking" @click="handleRevoke">确认作废</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { ArrowDown } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { listCdkCodes, revokeBatch, exportCdkCodes } from '@/api/cdk'
import type { CdkCodeItem } from '@/api/cdk'

const loading = ref(false)
const exporting = ref(false)
const revoking = ref(false)
const showRevokeDialog = ref(false)
const revokeBatchId = ref('')
const tableData = ref<CdkCodeItem[]>([])
const total = ref(0)
const currentPage = ref(1)
const pageSize = 20

const filters = reactive({
  status: '',
  batchId: '',
  code: '',
})

// === 工具函数 ===
function maskCode(code: string): string {
  const parts = code.split('-')
  if (parts.length === 4) return `${parts[0]}-${parts[1]}-****-${parts[3]}`
  return code
}

const STATUS_MAP: Record<string, string> = { unused: '未使用', used: '已使用', revoked: '已作废' }
function statusLabel(s: string): string { return STATUS_MAP[s] || s }
function statusTagType(s: string): 'success' | 'danger' | 'warning' | 'info' {
  if (s === 'unused') return 'success'
  if (s === 'used') return 'info'
  if (s === 'revoked') return 'danger'
  return 'warning'
}

const TYPE_MAP: Record<string, string> = { day_1: '1天', day_30: '30天', day_90: '90天' }
function typeLabel(t: string): string { return TYPE_MAP[t] || t }

function formatTime(iso: string | null): string {
  if (!iso) return '-'
  return new Date(iso).toLocaleString('zh-CN')
}

// === 数据加载 ===
async function fetchList() {
  loading.value = true
  try {
    const params: Record<string, unknown> = { page: currentPage.value, pageSize }
    if (filters.status) params.status = filters.status
    if (filters.batchId) params.batchId = filters.batchId
    if (filters.code) params.code = filters.code

    const res = await listCdkCodes(params as unknown as Parameters<typeof listCdkCodes>[0])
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
  filters.status = ''
  filters.batchId = ''
  filters.code = ''
  currentPage.value = 1
  fetchList()
}

// === 导出 ===
async function handleExport(format: string) {
  exporting.value = true
  try {
    const params: Record<string, string> = {}
    if (filters.status) params.status = filters.status
    if (filters.batchId) params.batchId = filters.batchId
    if (filters.code) params.code = filters.code

    await exportCdkCodes(params, format as 'csv' | 'txt')
    ElMessage.success('导出成功')
  } catch (err: unknown) {
    ElMessage.error(err instanceof Error ? err.message : '导出失败')
  } finally {
    exporting.value = false
  }
}

// === 批次作废 ===
async function handleRevoke() {
  if (!revokeBatchId.value.trim()) {
    ElMessage.warning('请输入批次号')
    return
  }

  revoking.value = true
  try {
    const res = await revokeBatch(revokeBatchId.value.trim())
    ElMessage.success(`已作废 ${res.data.revokedCount} 张卡密`)
    showRevokeDialog.value = false
    revokeBatchId.value = ''
    fetchList()
  } catch {
    // axios 拦截器已处理错误提示
  } finally {
    revoking.value = false
  }
}

onMounted(fetchList)
</script>
