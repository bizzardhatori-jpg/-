<template>
  <div class="view-container">
    <div class="header">
      <h2>药品字典管理</h2>
      <el-button type="primary" @click="openCreateDialog">新增药品</el-button>
    </div>

    <el-table :data="drugList" v-loading="loading" border stripe>
      <el-table-column prop="key" label="标识 Key" width="140" />
      <el-table-column prop="name" label="名称" width="120" />
      <el-table-column prop="category" label="分类" width="100" />
      <el-table-column prop="sortOrder" label="排序" width="80" align="center" />
      <el-table-column label="状态" width="100" align="center">
        <template #default="{ row }">
          <el-switch
            v-model="row.isActive"
            @change="(val: boolean) => handleToggleActive(row, val)"
          />
        </template>
      </el-table-column>
      <el-table-column label="操作" width="100" align="center">
        <template #default="{ row }">
          <el-button type="primary" link @click="openEditDialog(row)">编辑</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-pagination
      v-if="total > pageSize"
      class="pagination"
      layout="prev, pager, next"
      :total="total"
      :page-size="pageSize"
      v-model:current-page="currentPage"
      @current-change="fetchList"
    />

    <!-- 新增/编辑弹窗 -->
    <el-dialog
      v-model="dialogVisible"
      :title="isEdit ? '编辑药品' : '新增药品'"
      width="450px"
      @closed="resetForm"
    >
      <el-form :model="formData" label-width="80px">
        <el-form-item label="Key">
          <el-input v-model="formData.key" :disabled="isEdit" placeholder="例如 dajin" />
        </el-form-item>
        <el-form-item label="名称">
          <el-input v-model="formData.name" placeholder="例如 大金" />
        </el-form-item>
        <el-form-item label="分类">
          <el-input v-model="formData.category" placeholder="例如 恢复/控制/法宝" />
        </el-form-item>
        <el-form-item label="排序">
          <el-input-number v-model="formData.sortOrder" :min="0" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="handleSubmit">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import request from '@/api'

interface DrugItem {
  id: number
  key: string
  name: string
  category: string
  sortOrder: number
  isActive: boolean
}

const loading = ref(false)
const submitting = ref(false)
const dialogVisible = ref(false)
const isEdit = ref(false)
const drugList = ref<DrugItem[]>([])
const total = ref(0)
const currentPage = ref(1)
const pageSize = 20
const editingId = ref<number | null>(null)

const formData = ref({
  key: '',
  name: '',
  category: '',
  sortOrder: 0,
})

async function fetchList() {
  loading.value = true
  try {
    const res = await request.get('/admin/drugs', {
      params: { page: currentPage.value, pageSize },
    })
    drugList.value = res.data.items
    total.value = res.data.total
  } finally {
    loading.value = false
  }
}

function openCreateDialog() {
  isEdit.value = false
  editingId.value = null
  dialogVisible.value = true
}

function openEditDialog(row: DrugItem) {
  isEdit.value = true
  editingId.value = row.id
  formData.value = {
    key: row.key,
    name: row.name,
    category: row.category,
    sortOrder: row.sortOrder,
  }
  dialogVisible.value = true
}

function resetForm() {
  formData.value = { key: '', name: '', category: '', sortOrder: 0 }
  editingId.value = null
}

async function handleSubmit() {
  submitting.value = true
  try {
    if (isEdit.value && editingId.value !== null) {
      await request.put(`/admin/drugs/${editingId.value}`, {
        name: formData.value.name,
        category: formData.value.category,
        sortOrder: formData.value.sortOrder,
      })
      ElMessage.success('更新成功')
    } else {
      await request.post('/admin/drugs', formData.value)
      ElMessage.success('新增成功')
    }
    dialogVisible.value = false
    await fetchList()
  } finally {
    submitting.value = false
  }
}

async function handleToggleActive(row: DrugItem, val: boolean) {
  try {
    await request.put(`/admin/drugs/${row.id}`, { isActive: val })
    ElMessage.success(val ? '已启用' : '已停用')
  } catch {
    // 恢复原状态
    row.isActive = !val
  }
}

onMounted(fetchList)
</script>

<style scoped>
.view-container {
  padding: 20px;
}
.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
}
.pagination {
  margin-top: 16px;
  justify-content: center;
}
</style>
