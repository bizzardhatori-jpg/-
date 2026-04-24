import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import HistoryGridReadOnly from './HistoryGridReadOnly.vue'

describe('HistoryGridReadOnly.vue', () => {
  const defaultProps = {
    gridData: { '0:dajin': '3', '0:jiuzhuan': '1', '1:dajin': '2' } as Record<string, string>,
    targets: ['一速', '二速'],
    drugs: [
      { key: 'dajin', name: '大金' },
      { key: 'jiuzhuan', name: '九转' },
    ],
  }

  it('传入 props 正确渲染表格', () => {
    const wrapper = mount(HistoryGridReadOnly, { props: defaultProps })

    // 药品表头
    expect(wrapper.text()).toContain('大金')
    expect(wrapper.text()).toContain('九转')

    // 目标行
    expect(wrapper.text()).toContain('一速')
    expect(wrapper.text()).toContain('二速')

    // 数值
    expect(wrapper.text()).toContain('3')
    expect(wrapper.text()).toContain('1')
    expect(wrapper.text()).toContain('2')
  })

  it('getCellValue 缺失 key 返回 0', () => {
    const wrapper = mount(HistoryGridReadOnly, { props: defaultProps })

    // 1:jiuzhuan 不存在于 gridData，应显示 0
    const cells = wrapper.findAll('td')
    // 行结构: [一速, 3, 1] [二速, 2, 0]
    // 最后一个 td 应该是 0
    const lastCell = cells[cells.length - 1]
    expect(lastCell.text()).toBe('0')
  })

  it('不引用任何 Pinia Store', async () => {
    // 读取源文件内容检查 import
    const fs = await import('fs')
    const path = await import('path')
    const filePath = path.resolve(__dirname, 'HistoryGridReadOnly.vue')
    const content = fs.readFileSync(filePath, 'utf-8')

    expect(content).not.toContain('useStore')
    expect(content).not.toContain('useDrugGridStore')
    expect(content).not.toContain('pinia')
    expect(content).not.toContain('defineStore')
  })

  it('无 click 事件绑定', async () => {
    const fs = await import('fs')
    const path = await import('path')
    const filePath = path.resolve(__dirname, 'HistoryGridReadOnly.vue')
    const content = fs.readFileSync(filePath, 'utf-8')

    expect(content).not.toContain('@click')
    expect(content).not.toContain('v-on:click')
  })

  it('空 gridData 不崩溃，所有单元格显示 0', () => {
    const wrapper = mount(HistoryGridReadOnly, {
      props: {
        gridData: {},
        targets: ['一速'],
        drugs: [{ key: 'dajin', name: '大金' }],
      },
    })

    const dataCells = wrapper.findAll('span.font-mono')
    expect(dataCells).toHaveLength(1)
    expect(dataCells[0].text()).toBe('0')
  })
})
