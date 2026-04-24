import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import BaseButton from './BaseButton.vue'

describe('BaseButton.vue', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('renders with default primary variant', () => {
    const wrapper = mount(BaseButton, { slots: { default: '按钮' } })
    expect(wrapper.text()).toBe('按钮')
    expect(wrapper.attributes('style')).toContain('background: #238636')
    expect(wrapper.attributes('style')).toContain('color: #fff')
  })

  it('renders secondary variant with border style', () => {
    const wrapper = mount(BaseButton, {
      props: { variant: 'secondary' },
      slots: { default: '次要' }
    })
    expect(wrapper.attributes('style')).toContain('border-color: #30363d')
    expect(wrapper.attributes('style')).toContain('color: #c9d1d9')
    expect(wrapper.classes()).toContain('border')
  })

  it('renders text variant with no border', () => {
    const wrapper = mount(BaseButton, {
      props: { variant: 'text' },
      slots: { default: '文字' }
    })
    expect(wrapper.attributes('style')).toContain('color: #8b949e')
    expect(wrapper.classes()).toContain('border-none')
  })

  it('applies disabled state with opacity and cursor', () => {
    const wrapper = mount(BaseButton, {
      props: { disabled: true },
      slots: { default: '禁用' }
    })
    expect(wrapper.attributes('disabled')).toBeDefined()
    expect(wrapper.classes()).toContain('opacity-50')
    expect(wrapper.classes()).toContain('cursor-not-allowed')
    expect(wrapper.classes()).toContain('pointer-events-none')
  })

  it('shows spinner and disables when loading', () => {
    const wrapper = mount(BaseButton, {
      props: { loading: true },
      slots: { default: '加载中' }
    })
    expect(wrapper.attributes('disabled')).toBeDefined()
    expect(wrapper.find('svg.animate-spin').exists()).toBe(true)
    expect(wrapper.classes()).toContain('opacity-50')
  })

  it('does not show spinner when not loading', () => {
    const wrapper = mount(BaseButton, {
      slots: { default: '正常' }
    })
    expect(wrapper.find('svg.animate-spin').exists()).toBe(false)
  })

  it('applies md size by default', () => {
    const wrapper = mount(BaseButton, { slots: { default: 'md' } })
    expect(wrapper.classes()).toContain('px-4')
    expect(wrapper.classes()).toContain('py-2')
    expect(wrapper.classes()).toContain('text-sm')
  })

  it('applies sm size when specified', () => {
    const wrapper = mount(BaseButton, {
      props: { size: 'sm' },
      slots: { default: 'sm' }
    })
    expect(wrapper.classes()).toContain('px-3')
    expect(wrapper.classes()).toContain('py-1')
    expect(wrapper.classes()).toContain('text-xs')
  })
})
