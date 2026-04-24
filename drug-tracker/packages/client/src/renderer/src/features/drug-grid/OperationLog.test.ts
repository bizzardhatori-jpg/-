import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import OperationLog from './OperationLog.vue'
import { useOperationLog } from './useOperationLog'

describe('OperationLog.vue', () => {
  let wrapper: VueWrapper

  beforeEach(() => {
    setActivePinia(createPinia())
    const { clearLogs } = useOperationLog()
    clearLogs()
  })

  afterEach(() => {
    wrapper?.unmount()
  })

  function mountComponent() {
    wrapper = mount(OperationLog)
    return wrapper
  }

  it('初始渲染显示"暂无操作记录"', () => {
    const wrapper = mountComponent()
    expect(wrapper.text()).toContain('暂无操作记录')
  })

  it('添加日志后显示正确格式', async () => {
    const wrapper = mountComponent()
    const { addLog } = useOperationLog()

    addLog({
      timestamp: new Date('2026-03-20T14:30:15'),
      username: '玩家A',
      targetName: '一速',
      drugName: '大金',
      delta: 1,
    })
    await wrapper.vm.$nextTick()

    const entries = wrapper.findAll('[data-testid="log-entry"]')
    expect(entries).toHaveLength(1)
    expect(entries[0].text()).toContain('[14:30:15]')
    expect(entries[0].text()).toContain('玩家A')
    expect(entries[0].text()).toContain('一速')
    expect(entries[0].text()).toContain('大金')
    expect(entries[0].text()).toContain('+1')
  })

  it('delta -1 显示 -1', async () => {
    const wrapper = mountComponent()
    const { addLog } = useOperationLog()

    addLog({
      timestamp: new Date('2026-03-20T14:30:15'),
      username: '玩家B',
      targetName: '二速',
      drugName: '九转',
      delta: -1,
    })
    await wrapper.vm.$nextTick()

    const entries = wrapper.findAll('[data-testid="log-entry"]')
    expect(entries[0].text()).toContain('-1')
  })

  it('添加日志后隐藏"暂无操作记录"提示', async () => {
    const wrapper = mountComponent()
    const { addLog } = useOperationLog()

    addLog({
      timestamp: new Date(),
      username: '玩家A',
      targetName: '一速',
      drugName: '大金',
      delta: 1,
    })
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).not.toContain('暂无操作记录')
  })

  it('日志条目包含正确的 data-testid', async () => {
    const wrapper = mountComponent()
    const { addLog } = useOperationLog()

    addLog({
      timestamp: new Date(),
      username: '玩家A',
      targetName: '一速',
      drugName: '大金',
      delta: 1,
    })
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[data-testid="operation-log"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="log-entry"]').exists()).toBe(true)
  })

  // ===== ARIA (Story 5.8) =====

  it('容器具有 aria-live="polite" 和 aria-relevant="additions"', () => {
    const wrapper = mountComponent()
    const container = wrapper.find('[data-testid="operation-log"]')
    expect(container.attributes('aria-live')).toBe('polite')
    expect(container.attributes('aria-relevant')).toBe('additions')
  })
})
