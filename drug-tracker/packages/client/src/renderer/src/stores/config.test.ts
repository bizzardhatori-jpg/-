import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useConfigStore } from './config'
import type { DrugConfig } from '@drug-tracker/shared'

// Mock apiClient
const mockGet = vi.fn()
const mockPut = vi.fn()
vi.mock('@/shared/composables/useApi', () => ({
  apiClient: {
    get: (...args: unknown[]) => mockGet(...args),
    put: (...args: unknown[]) => mockPut(...args),
  }
}))

// Mock useToast
const mockToastError = vi.fn()
vi.mock('@/shared/composables/useToast', () => ({
  useToast: () => ({
    success: vi.fn(),
    error: (...args: unknown[]) => mockToastError(...args),
    info: vi.fn(),
  })
}))

// Mock useAuthStore
const mockIsVip = vi.fn(() => false)
vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({
    get isVip() { return mockIsVip() },
  })
}))

// Mock localStorage
const localStorageMock = (() => {
  let store: Record<string, string> = {}
  return {
    getItem: vi.fn((key: string) => store[key] ?? null),
    setItem: vi.fn((key: string, value: string) => { store[key] = value }),
    removeItem: vi.fn((key: string) => { delete store[key] }),
    clear: vi.fn(() => { store = {} }),
    _getStore: () => store
  }
})()

Object.defineProperty(globalThis, 'localStorage', {
  value: localStorageMock,
  writable: true
})

const SAMPLE_DRUGS: DrugConfig[] = [
  { key: 'dajin', name: '大金', category: '恢复', sortOrder: 1 },
  { key: 'jiuzhuan', name: '九转', category: '恢复', sortOrder: 2 },
  { key: 'wulong', name: '五龙', category: '恢复', sortOrder: 3 },
]

describe('config store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    localStorageMock.clear()
    mockIsVip.mockReturnValue(false)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('initial state', () => {
    it('drugDictionary defaults to empty array', () => {
      const store = useConfigStore()
      expect(store.drugDictionary).toEqual([])
    })

    it('drugDictionary is typed as DrugConfig[]', () => {
      const store = useConfigStore()
      // TypeScript compile check — runtime array
      const drugs: DrugConfig[] = store.drugDictionary
      expect(Array.isArray(drugs)).toBe(true)
    })
  })

  describe('DEFAULT_DICTIONARY', () => {
    it('has exactly 11 entries', () => {
      const store = useConfigStore()
      expect(store.DEFAULT_DICTIONARY).toHaveLength(11)
    })

    it('first entry is dajin', () => {
      const store = useConfigStore()
      expect(store.DEFAULT_DICTIONARY[0].key).toBe('dajin')
      expect(store.DEFAULT_DICTIONARY[0].name).toBe('大金')
    })

    it('last entry is heiyu', () => {
      const store = useConfigStore()
      const last = store.DEFAULT_DICTIONARY[store.DEFAULT_DICTIONARY.length - 1]
      expect(last.key).toBe('heiyu')
      expect(last.name).toBe('黑玉')
    })

    it('keys match seed.ts order', () => {
      const store = useConfigStore()
      const keys = store.DEFAULT_DICTIONARY.map(d => d.key)
      expect(keys).toEqual([
        'dajin', 'jiuzhuan', 'wulong', 'shexie', 'wuhun',
        'lingbao', 'baoxindan', 'dingshen', 'fawenxia', 'jinghunling', 'heiyu'
      ])
    })
  })

  describe('ensureFallback', () => {
    it('uses localStorage cache when store is empty and cache exists', () => {
      localStorageMock.setItem('drug_dictionary', JSON.stringify(SAMPLE_DRUGS))
      // Clear the mock call count from setItem above
      localStorageMock.getItem.mockReturnValueOnce(JSON.stringify(SAMPLE_DRUGS))

      const store = useConfigStore()
      store.ensureFallback()

      expect(store.drugDictionary).toEqual(SAMPLE_DRUGS)
    })

    it('uses DEFAULT_DICTIONARY when store is empty and no cache', () => {
      localStorageMock.getItem.mockReturnValueOnce(null)

      const store = useConfigStore()
      store.ensureFallback()

      expect(store.drugDictionary).toHaveLength(11)
      expect(store.drugDictionary[0].key).toBe('dajin')
    })

    it('does nothing when store already has data', () => {
      const store = useConfigStore()
      store.drugDictionary = SAMPLE_DRUGS

      // Clear mock counts from store init
      localStorageMock.getItem.mockClear()

      store.ensureFallback()

      expect(store.drugDictionary).toEqual(SAMPLE_DRUGS)
      expect(localStorageMock.getItem).not.toHaveBeenCalled()
    })

    it('falls back to DEFAULT_DICTIONARY when localStorage has invalid JSON', () => {
      localStorageMock.getItem.mockReturnValueOnce('not valid json{')

      const store = useConfigStore()
      store.ensureFallback()

      expect(store.drugDictionary).toHaveLength(11)
    })
  })

  describe('localStorage persistence on startup', () => {
    it('loads from localStorage on store init when cache exists', () => {
      localStorageMock.getItem.mockReturnValueOnce(JSON.stringify(SAMPLE_DRUGS))

      const store = useConfigStore()
      // Store should auto-load from localStorage
      expect(store.drugDictionary).toEqual(SAMPLE_DRUGS)
    })
  })

  describe('fetchDictionary', () => {
    it('updates store and localStorage on success', async () => {
      mockGet.mockResolvedValue({
        data: { code: 200, data: { drugs: SAMPLE_DRUGS } }
      })

      const store = useConfigStore()
      await store.fetchDictionary()

      expect(mockGet).toHaveBeenCalledWith('/api/drugs/dictionary')
      expect(store.drugDictionary).toEqual(SAMPLE_DRUGS)
      expect(localStorageMock.setItem).toHaveBeenCalledWith(
        'drug_dictionary',
        JSON.stringify(SAMPLE_DRUGS)
      )
    })

    it('silently catches errors without throwing', async () => {
      mockGet.mockRejectedValue(new Error('Network error'))

      const store = useConfigStore()
      // Should NOT throw
      await expect(store.fetchDictionary()).resolves.toBeUndefined()
    })

    it('does not update store on failure', async () => {
      mockGet.mockRejectedValue(new Error('Timeout'))

      const store = useConfigStore()
      store.drugDictionary = SAMPLE_DRUGS

      await store.fetchDictionary()

      // Store should remain unchanged
      expect(store.drugDictionary).toEqual(SAMPLE_DRUGS)
    })
  })

  describe('fetchDictionaryWithTimeout', () => {
    it('resolves with data when fetch completes within timeout', async () => {
      mockGet.mockResolvedValue({
        data: { code: 200, data: { drugs: SAMPLE_DRUGS } }
      })

      const store = useConfigStore()
      await store.fetchDictionaryWithTimeout(2000)

      expect(store.drugDictionary).toEqual(SAMPLE_DRUGS)
    })

    it('resolves with fallback data when fetch times out', async () => {
      // Mock a slow fetch that takes longer than timeout
      mockGet.mockImplementation(() => new Promise((resolve) => {
        setTimeout(() => resolve({ data: { code: 200, data: { drugs: SAMPLE_DRUGS } } }), 5000)
      }))

      const store = useConfigStore()
      await store.fetchDictionaryWithTimeout(50) // 50ms timeout

      // Should have fallback data (DEFAULT_DICTIONARY since no cache)
      expect(store.drugDictionary.length).toBeGreaterThan(0)
    }, 10000)

    it('calls ensureFallback after race completes', async () => {
      mockGet.mockRejectedValue(new Error('Network error'))

      const store = useConfigStore()
      await store.fetchDictionaryWithTimeout(2000)

      // ensureFallback should have filled with DEFAULT_DICTIONARY
      expect(store.drugDictionary).toHaveLength(11)
    })
  })

  describe('DEFAULT_TEMPLATE', () => {
    it('has correct default drugs', () => {
      const store = useConfigStore()
      expect(store.DEFAULT_TEMPLATE.drugs).toEqual([
        'dajin', 'jiuzhuan', 'wulong', 'shexie', 'wuhun', 'lingbao'
      ])
    })

    it('has correct default targets', () => {
      const store = useConfigStore()
      expect(store.DEFAULT_TEMPLATE.targets).toEqual([
        '一速', '二速', '物理', '法系', '化生'
      ])
    })
  })

  describe('currentTemplate', () => {
    it('initializes with DEFAULT_TEMPLATE values', () => {
      const store = useConfigStore()
      expect(store.currentTemplate.drugs).toEqual([
        'dajin', 'jiuzhuan', 'wulong', 'shexie', 'wuhun', 'lingbao'
      ])
      expect(store.currentTemplate.targets).toEqual([
        '一速', '二速', '物理', '法系', '化生'
      ])
    })

    it('initial value is a deep copy of DEFAULT_TEMPLATE (not same reference)', () => {
      const store = useConfigStore()
      expect(store.currentTemplate.drugs).not.toBe(store.DEFAULT_TEMPLATE.drugs)
      expect(store.currentTemplate.targets).not.toBe(store.DEFAULT_TEMPLATE.targets)
    })
  })

  describe('updateTemplate', () => {
    it('overwrites currentTemplate with new values', () => {
      const store = useConfigStore()
      const newTemplate = {
        drugs: ['wulong', 'dajin'],
        targets: ['T1', 'T2', 'T3', 'T4', 'T5'],
      }
      store.updateTemplate(newTemplate)

      expect(store.currentTemplate.drugs).toEqual(['wulong', 'dajin'])
      expect(store.currentTemplate.targets).toEqual(['T1', 'T2', 'T3', 'T4', 'T5'])
    })

    it('deep copies input to prevent external mutation', () => {
      const store = useConfigStore()
      const inputDrugs = ['a', 'b']
      const inputTargets = ['x', 'y']
      store.updateTemplate({ drugs: inputDrugs, targets: inputTargets })

      // Mutate original arrays
      inputDrugs.push('c')
      inputTargets.push('z')

      // Store should not be affected
      expect(store.currentTemplate.drugs).toEqual(['a', 'b'])
      expect(store.currentTemplate.targets).toEqual(['x', 'y'])
    })

    it('persists template to localStorage', () => {
      const store = useConfigStore()
      const newTemplate = { drugs: ['dajin'], targets: ['一速'] }
      store.updateTemplate(newTemplate)

      expect(localStorageMock.setItem).toHaveBeenCalledWith(
        'drug_template',
        JSON.stringify(newTemplate)
      )
    })

    it('calls saveTemplateToCloud when user is VIP', () => {
      mockIsVip.mockReturnValue(true)
      mockPut.mockResolvedValue({ data: { code: 200 } })

      const store = useConfigStore()
      const newTemplate = { drugs: ['dajin'], targets: ['一速'] }
      store.updateTemplate(newTemplate)

      expect(mockPut).toHaveBeenCalledWith('/api/users/drug-template', {
        drugs: ['dajin'],
        targets: ['一速'],
      })
    })

    it('does NOT call saveTemplateToCloud when user is free', () => {
      mockIsVip.mockReturnValue(false)

      const store = useConfigStore()
      store.updateTemplate({ drugs: ['dajin'], targets: ['一速'] })

      expect(mockPut).not.toHaveBeenCalled()
    })
  })

  describe('loadTemplate', () => {
    it('restores template from localStorage on store init', () => {
      const savedTemplate = { drugs: ['wulong'], targets: ['T1', 'T2'] }
      localStorageMock.setItem('drug_template', JSON.stringify(savedTemplate))

      const store = useConfigStore()

      expect(store.currentTemplate.drugs).toEqual(['wulong'])
      expect(store.currentTemplate.targets).toEqual(['T1', 'T2'])
    })

    it('keeps DEFAULT_TEMPLATE when localStorage has no template', () => {
      const store = useConfigStore()

      expect(store.currentTemplate.drugs).toEqual([
        'dajin', 'jiuzhuan', 'wulong', 'shexie', 'wuhun', 'lingbao'
      ])
    })

    it('keeps DEFAULT_TEMPLATE when localStorage has invalid JSON', () => {
      localStorageMock.setItem('drug_template', 'invalid{json')

      const store = useConfigStore()

      expect(store.currentTemplate.drugs).toEqual([
        'dajin', 'jiuzhuan', 'wulong', 'shexie', 'wuhun', 'lingbao'
      ])
    })

    it('keeps DEFAULT_TEMPLATE when localStorage template has invalid structure', () => {
      localStorageMock.setItem('drug_template', JSON.stringify({ drugs: 'not-array', targets: [] }))

      const store = useConfigStore()

      expect(store.currentTemplate.drugs).toEqual([
        'dajin', 'jiuzhuan', 'wulong', 'shexie', 'wuhun', 'lingbao'
      ])
    })
  })

  describe('saveTemplateToCloud', () => {
    it('shows toast on cloud save failure', async () => {
      mockPut.mockRejectedValue(new Error('Network error'))

      const store = useConfigStore()
      await store.saveTemplateToCloud({ drugs: ['dajin'], targets: ['一速'] })

      expect(mockToastError).toHaveBeenCalledWith('云端同步失败，配置已暂存在本机')
    })

    it('does not show toast on success', async () => {
      mockPut.mockResolvedValue({ data: { code: 200 } })

      const store = useConfigStore()
      await store.saveTemplateToCloud({ drugs: ['dajin'], targets: ['一速'] })

      expect(mockToastError).not.toHaveBeenCalled()
    })
  })

  describe('fetchCloudTemplate', () => {
    it('overwrites local template with cloud data when cloud has template', async () => {
      const cloudTemplate = { drugs: ['shexie', 'wuhun'], targets: ['T1', 'T2', 'T3'] }
      mockGet.mockResolvedValue({
        data: { code: 200, data: { template: cloudTemplate } }
      })

      const store = useConfigStore()
      await store.fetchCloudTemplate()

      expect(store.currentTemplate.drugs).toEqual(['shexie', 'wuhun'])
      expect(store.currentTemplate.targets).toEqual(['T1', 'T2', 'T3'])
      expect(localStorageMock.setItem).toHaveBeenCalledWith(
        'drug_template',
        JSON.stringify(cloudTemplate)
      )
    })

    it('keeps local template when cloud returns null', async () => {
      mockGet.mockResolvedValue({
        data: { code: 200, data: { template: null } }
      })

      const store = useConfigStore()
      // Set a local template first
      store.updateTemplate({ drugs: ['dajin'], targets: ['一速'] })
      vi.clearAllMocks()

      await store.fetchCloudTemplate()

      // Should keep the local template
      expect(store.currentTemplate.drugs).toEqual(['dajin'])
      expect(store.currentTemplate.targets).toEqual(['一速'])
      // Should NOT overwrite localStorage
      expect(localStorageMock.setItem).not.toHaveBeenCalledWith(
        'drug_template',
        expect.anything()
      )
    })

    it('silently handles fetch errors without throwing', async () => {
      mockGet.mockRejectedValue(new Error('Network error'))

      const store = useConfigStore()
      await expect(store.fetchCloudTemplate()).resolves.toBeUndefined()

      // Should keep default template
      expect(store.currentTemplate.drugs).toEqual([
        'dajin', 'jiuzhuan', 'wulong', 'shexie', 'wuhun', 'lingbao'
      ])
    })
  })

  describe('migrateTemplateToCloud', () => {
    it('uploads local template to cloud when localStorage has template', async () => {
      mockPut.mockResolvedValue({ data: { code: 200 } })
      localStorageMock.setItem('drug_template', JSON.stringify({
        drugs: ['dajin', 'jiuzhuan'],
        targets: ['一速', '二速'],
      }))

      const store = useConfigStore()
      await store.migrateTemplateToCloud()

      expect(mockPut).toHaveBeenCalledWith('/api/users/drug-template', {
        drugs: ['dajin', 'jiuzhuan'],
        targets: ['一速', '二速'],
      })
    })

    it('does NOT call API when localStorage has no template', async () => {
      const store = useConfigStore()
      await store.migrateTemplateToCloud()

      expect(mockPut).not.toHaveBeenCalled()
    })

    it('silently handles migration failure', async () => {
      mockPut.mockRejectedValue(new Error('Server error'))
      localStorageMock.setItem('drug_template', JSON.stringify({
        drugs: ['dajin'],
        targets: ['一速'],
      }))

      const store = useConfigStore()
      await expect(store.migrateTemplateToCloud()).resolves.toBeUndefined()
    })

    it('does NOT call API when localStorage template has invalid structure', async () => {
      localStorageMock.setItem('drug_template', JSON.stringify({ drugs: 'not-array' }))

      const store = useConfigStore()
      await store.migrateTemplateToCloud()

      expect(mockPut).not.toHaveBeenCalled()
    })
  })
})
