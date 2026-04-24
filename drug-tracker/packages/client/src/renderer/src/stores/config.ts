import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import type { DrugConfig, DrugTemplate } from '@drug-tracker/shared'
import { apiClient } from '@/shared/composables/useApi'
import { useToast } from '@/shared/composables/useToast'
import { useAuthStore } from '@/stores/auth'

const STORAGE_KEY = 'drug_dictionary'
const TEMPLATE_STORAGE_KEY = 'drug_template'

// 药品标准携带量上限映射（阈值变色基准）
const DRUG_MAX_QUANTITY: Record<string, number> = {
  dajin: 10,
  jiuzhuan: 10,
  wulong: 10,
  shexie: 10,
  wuhun: 10,
  lingbao: 10,
  baoxindan: 10,
  dingshen: 10,
  fawenxia: 10,
  jinghunling: 10,
  heiyu: 10,
}

const DEFAULT_DICTIONARY: DrugConfig[] = [
  { key: 'dajin', name: '大金', category: '恢复', sortOrder: 1 },
  { key: 'jiuzhuan', name: '九转', category: '恢复', sortOrder: 2 },
  { key: 'wulong', name: '五龙', category: '恢复', sortOrder: 3 },
  { key: 'shexie', name: '蛇蝎', category: '控制', sortOrder: 4 },
  { key: 'wuhun', name: '无魂', category: '控制', sortOrder: 5 },
  { key: 'lingbao', name: '灵宝', category: '法宝', sortOrder: 6 },
  { key: 'baoxindan', name: '保心丹', category: '恢复', sortOrder: 7 },
  { key: 'dingshen', name: '定神', category: '控制', sortOrder: 8 },
  { key: 'fawenxia', name: '发瘟匣', category: '法宝', sortOrder: 9 },
  { key: 'jinghunling', name: '惊魂铃', category: '法宝', sortOrder: 10 },
  { key: 'heiyu', name: '黑玉', category: '法宝', sortOrder: 11 },
]

export const DEFAULT_TEMPLATE: DrugTemplate = {
  drugs: ['dajin', 'jiuzhuan', 'wulong', 'shexie', 'wuhun', 'lingbao'],
  targets: ['一速', '二速', '物理', '法系', '化生'],
}

// 目标称呼预设列表（按分组，供局内快捷切换）
export const TARGET_PRESETS: { group: string; options: string[] }[] = [
  { group: '位置', options: ['一速', '二速', '三速', '四速', '五速'] },
  { group: '定位', options: ['物理', '法系', '封系', '辅助', '化生'] },
  { group: '人族', options: ['大唐官府', '方寸山', '化生寺', '女儿村', '神木林', '天机城'] },
  { group: '仙族', options: ['龙宫', '天宫', '普陀山', '五庄观', '凌波城', '花果山'] },
  { group: '魔族', options: ['狮驼岭', '魔王寨', '盘丝洞', '阴曹地府', '无底洞', '女魃墓'] },
  { group: '其他', options: ['东海渊', '九黎城'] },
]

function loadFromLocalStorage(): DrugConfig[] {
  try {
    const cached = localStorage.getItem(STORAGE_KEY)
    if (cached) {
      return JSON.parse(cached) as DrugConfig[]
    }
  } catch {
    // Invalid JSON — ignore
  }
  return []
}

export const useConfigStore = defineStore('config', () => {
  // state — 药品字典、本地模板配置
  const drugDictionary = ref<DrugConfig[]>(loadFromLocalStorage())
  const templateConfig = ref<Record<string, unknown>>({})
  const currentTemplate = ref<DrugTemplate>({ ...DEFAULT_TEMPLATE, drugs: [...DEFAULT_TEMPLATE.drugs], targets: [...DEFAULT_TEMPLATE.targets] })

  // 启动时恢复：localStorage → currentTemplate
  loadTemplate()

  function ensureFallback(): void {
    if (drugDictionary.value.length > 0) return

    // Priority: localStorage cache > DEFAULT_DICTIONARY
    const cached = loadFromLocalStorage()
    if (cached.length > 0) {
      drugDictionary.value = cached
      return
    }

    drugDictionary.value = [...DEFAULT_DICTIONARY]
  }

  async function fetchDictionary(): Promise<void> {
    try {
      const res = await apiClient.get('/api/drugs/dictionary')
      const drugs: DrugConfig[] = res.data.data.drugs
      drugDictionary.value = drugs
      localStorage.setItem(STORAGE_KEY, JSON.stringify(drugs))
    } catch {
      // 静默——拦截器已处理 401，其余错误直接忽略
    }
  }

  async function fetchDictionaryWithTimeout(ms = 2000): Promise<void> {
    const fetchPromise = fetchDictionary()

    const timeoutPromise = new Promise<void>((resolve) => {
      setTimeout(() => {
        console.warn('[configStore] 字典拉取超时，执行本地降级')
        resolve()
      }, ms)
    })

    await Promise.race([fetchPromise, timeoutPromise])
    ensureFallback()
  }

  function updateTemplate(newTemplate: DrugTemplate): void {
    currentTemplate.value = { ...newTemplate, drugs: [...newTemplate.drugs], targets: [...newTemplate.targets] }

    // 持久化到 localStorage
    localStorage.setItem(TEMPLATE_STORAGE_KEY, JSON.stringify(newTemplate))

    // VIP 用户静默同步到云端（不阻塞 UI）
    const authStore = useAuthStore()  // 惰性获取，避免 Store 初始化循环依赖
    if (authStore.isVip) {
      saveTemplateToCloud(newTemplate)
    }
  }

  async function saveTemplateToCloud(template: DrugTemplate): Promise<void> {
    try {
      await apiClient.put('/api/users/drug-template', {
        drugs: template.drugs,
        targets: template.targets,
      })
    } catch {
      const toast = useToast()
      toast.error('云端同步失败，配置已暂存在本机')
    }
  }

  function loadTemplate(): void {
    try {
      const raw = localStorage.getItem(TEMPLATE_STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as DrugTemplate
        if (Array.isArray(parsed.drugs) && Array.isArray(parsed.targets)) {
          currentTemplate.value = parsed
        }
      }
    } catch {
      // JSON 解析失败，保持 DEFAULT_TEMPLATE
    }
  }

  async function fetchCloudTemplate(): Promise<void> {
    try {
      const res = await apiClient.get('/api/users/drug-template')
      const template = res.data.data.template
      if (template && Array.isArray(template.drugs) && Array.isArray(template.targets)) {
        currentTemplate.value = template
        localStorage.setItem(TEMPLATE_STORAGE_KEY, JSON.stringify(template))
      }
      // 云端无数据（null）→ 保持当前本地模板/默认模板
    } catch {
      // 静默——拉取失败保持本地数据
    }
  }

  async function migrateTemplateToCloud(): Promise<void> {
    try {
      const raw = localStorage.getItem(TEMPLATE_STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as DrugTemplate
        if (Array.isArray(parsed.drugs) && Array.isArray(parsed.targets)) {
          await saveTemplateToCloud(parsed)
        }
      }
    } catch {
      // 静默——迁移失败不影响正常使用
    }
  }

  // 药品列交集：模板选中的 drugKey 与字典的交集，保持模板排序
  const activeDrugColumns = computed<DrugConfig[]>(() => {
    const templateKeys = currentTemplate.value?.drugs ?? []
    const dict = drugDictionary.value ?? []
    return templateKeys
      .map(key => dict.find(d => d.key === key))
      .filter((drug): drug is DrugConfig => drug !== undefined)
  })

  function getDrugMaxQuantity(drugKey: string): number {
    return DRUG_MAX_QUANTITY[drugKey] ?? 10
  }

  return {
    drugDictionary,
    templateConfig,
    currentTemplate,
    activeDrugColumns,
    DEFAULT_DICTIONARY,
    DEFAULT_TEMPLATE,
    ensureFallback,
    fetchDictionary,
    fetchDictionaryWithTimeout,
    updateTemplate,
    loadTemplate,
    saveTemplateToCloud,
    fetchCloudTemplate,
    migrateTemplateToCloud,
    getDrugMaxQuantity,
  }
})
