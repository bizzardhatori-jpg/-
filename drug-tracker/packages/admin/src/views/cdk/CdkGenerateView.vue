<template>
  <div class="cdk-generate">
    <el-card>
      <template #header>
        <span>批量生成卡密</span>
      </template>

      <el-form
        ref="formRef"
        :model="form"
        :rules="rules"
        label-width="100px"
        style="max-width: 500px"
      >
        <el-form-item label="生成数量" prop="count">
          <el-input-number
            v-model="form.count"
            :min="1"
            :max="500"
            :step="10"
            style="width: 200px"
          />
        </el-form-item>

        <el-form-item label="时长类型" prop="durationType">
          <el-select v-model="form.durationType" placeholder="请选择时长" style="width: 200px">
            <el-option label="1 天" value="day_1" />
            <el-option label="30 天" value="day_30" />
            <el-option label="90 天" value="day_90" />
          </el-select>
        </el-form-item>

        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleGenerate">
            生成卡密
          </el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- 生成结果 -->
    <el-card v-if="result" style="margin-top: 16px">
      <template #header>
        <div style="display: flex; justify-content: space-between; align-items: center">
          <span>生成结果</span>
          <el-button type="success" size="small" @click="handleCopyAll">
            复制全部卡密
          </el-button>
        </div>
      </template>

      <el-descriptions :column="3" border>
        <el-descriptions-item label="批次号">{{ result.batchId }}</el-descriptions-item>
        <el-descriptions-item label="数量">{{ result.count }}</el-descriptions-item>
        <el-descriptions-item label="时长类型">{{ durationLabel(result.durationType) }}</el-descriptions-item>
      </el-descriptions>

      <div style="margin-top: 16px; max-height: 400px; overflow-y: auto">
        <el-tag
          v-for="code in result.codes"
          :key="code"
          style="margin: 4px; font-family: monospace"
        >
          {{ code }}
        </el-tag>
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive } from 'vue'
import type { FormInstance, FormRules } from 'element-plus'
import { ElMessage } from 'element-plus'
import { generateCdkBatch } from '@/api/cdk'
import type { CdkTimeType } from '@drug-tracker/shared'

const formRef = ref<FormInstance>()
const loading = ref(false)

const form = reactive({
  count: 10,
  durationType: '' as CdkTimeType | '',
})

const rules: FormRules = {
  count: [{ required: true, message: '请输入生成数量', trigger: 'blur' }],
  durationType: [{ required: true, message: '请选择时长类型', trigger: 'change' }],
}

interface GenerateResult {
  batchId: string
  count: number
  durationType: CdkTimeType
  codes: string[]
}

const result = ref<GenerateResult | null>(null)

function durationLabel(type: string): string {
  const map: Record<string, string> = { day_1: '1 天', day_30: '30 天', day_90: '90 天' }
  return map[type] || type
}

async function handleGenerate() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return

  result.value = null
  loading.value = true
  try {
    const res = await generateCdkBatch(form.count, form.durationType as CdkTimeType)
    result.value = res.data
    ElMessage.success(`成功生成 ${res.data.count} 个卡密`)
  } catch {
    // axios 响应拦截器已自动 ElMessage.error
  } finally {
    loading.value = false
  }
}

async function handleCopyAll() {
  if (!result.value) return
  const text = result.value.codes.join('\n')

  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text)
      ElMessage.success('已复制全部卡密到剪贴板')
    } catch {
      ElMessage.error('复制失败，请手动选择复制')
    }
  } else {
    ElMessage.warning('当前网络环境非 HTTPS，请手动框选复制')
  }
}
</script>
