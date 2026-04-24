import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import ConfirmDialog from './ConfirmDialog.vue'
import { useConfirmDialog } from '@/shared/composables/useConfirmDialog'

describe('ConfirmDialog.vue', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  afterEach(() => {
    // 确保弹窗关闭
    const { isOpen, handleCancel } = useConfirmDialog()
    if (isOpen.value) handleCancel()
  })

  it('does not render when not open', () => {
    const wrapper = mount(ConfirmDialog)
    expect(wrapper.find('.fixed').exists()).toBe(false)
  })

  it('renders dialog when confirm is called', async () => {
    const wrapper = mount(ConfirmDialog, {
      global: { stubs: { Teleport: true } }
    })
    const { confirm } = useConfirmDialog()

    confirm({ title: '删除确认', message: '确定要删除吗？' })
    await flushPromises()

    expect(wrapper.text()).toContain('删除确认')
    expect(wrapper.text()).toContain('确定要删除吗？')
    expect(wrapper.text()).toContain('取消')
    expect(wrapper.text()).toContain('确认')
  })

  it('resolves true when confirm button is clicked', async () => {
    const wrapper = mount(ConfirmDialog, {
      global: { stubs: { Teleport: true } }
    })
    const { confirm } = useConfirmDialog()

    const result = confirm({ title: '测试', message: '确认？' })
    await flushPromises()

    // Click confirm button (second button)
    const buttons = wrapper.findAll('button')
    await buttons[buttons.length - 1].trigger('click')

    expect(await result).toBe(true)
  })

  it('resolves false when cancel button is clicked', async () => {
    const wrapper = mount(ConfirmDialog, {
      global: { stubs: { Teleport: true } }
    })
    const { confirm } = useConfirmDialog()

    const result = confirm({ title: '测试', message: '取消？' })
    await flushPromises()

    // Click cancel button (first button)
    const buttons = wrapper.findAll('button')
    await buttons[0].trigger('click')

    expect(await result).toBe(false)
  })

  it('resolves false on Escape key press', async () => {
    mount(ConfirmDialog, {
      global: { stubs: { Teleport: true } }
    })
    const { confirm } = useConfirmDialog()

    const result = confirm({ title: '测试', message: 'Escape？' })
    await flushPromises()

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))

    expect(await result).toBe(false)
  })

  it('returns false immediately on concurrent call (补丁 1)', async () => {
    mount(ConfirmDialog, {
      global: { stubs: { Teleport: true } }
    })
    const { confirm, handleCancel } = useConfirmDialog()

    // First call opens the dialog
    const firstResult = confirm({ title: '第一个', message: '1' })
    await flushPromises()

    // Second call should immediately return false
    const secondResult = await confirm({ title: '第二个', message: '2' })
    expect(secondResult).toBe(false)

    // Clean up first dialog
    handleCancel()
    expect(await firstResult).toBe(false)
  })

  it('shows custom confirm text and variant', async () => {
    const wrapper = mount(ConfirmDialog, {
      global: { stubs: { Teleport: true } }
    })
    const { confirm, handleCancel } = useConfirmDialog()

    confirm({
      title: '危险操作',
      message: '确定？',
      confirmText: '删除',
      confirmVariant: 'danger'
    })
    await flushPromises()

    expect(wrapper.text()).toContain('删除')

    handleCancel()
  })
})
