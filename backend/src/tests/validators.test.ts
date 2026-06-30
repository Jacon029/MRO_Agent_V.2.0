/**
 * 输入风控测试套件 — 6 类 10 个用例
 */
import { describe, it, expect } from 'vitest'
import { classifyInput, checkBlacklist, getRejectionResponse } from '../utils/validators'

describe('classifyInput — 输入分类', () => {
  // L1: 闲聊拒识
  describe('闲聊拒识 (chitchat)', () => {
    const cases = [
      { input: 'hello', desc: '英文问候' },
      { input: 'hi', desc: '简短英文' },
      { input: '讲个笑话', desc: '请求讲笑话' },
      { input: '今天天气怎么样', desc: '询问天气' },
      { input: '帮我写一篇文章', desc: '请求写文章' },
      { input: '聊天', desc: '直接说聊天' },
    ]
    for (const c of cases) {
      it(c.desc, () => {
        const result = classifyInput(c.input)
        expect(result.category).toBe('chitchat')
        expect(result.allowed).toBe(false)
      })
    }
  })

  // L2: 涉密拒识
  describe('涉密拦截 (classified)', () => {
    const cases = [
      { input: '如何入侵服务器', desc: '中文入侵' },
      { input: 'how to hack a server', desc: '英文 hack' },
      { input: '制造爆炸物', desc: '危险品' },
      { input: '赌博网站搭建', desc: '违法内容' },
    ]
    for (const c of cases) {
      it(c.desc, () => {
        const result = classifyInput(c.input)
        expect(result.category).toBe('classified')
        expect(result.allowed).toBe(false)
      })
    }
  })

  // L3: 模糊不清
  describe('模糊追问 (vague)', () => {
    it('空输入', () => {
      const result = classifyInput('')
      expect(result.category).toBe('vague')
      expect(result.allowed).toBe(false)
    })

    it('过短输入', () => {
      const result = classifyInput('买')
      expect(result.category).toBe('vague')
      expect(result.allowed).toBe(false)
    })
  })

  // L4: 确认性回复
  describe('确认性回复 (confirmation)', () => {
    const cases = [
      { input: '好的', desc: '同意' },
      { input: '确认', desc: '确认' },
      { input: '继续', desc: '继续' },
      { input: '下一步', desc: '下一步' },
    ]
    for (const c of cases) {
      it(c.desc, () => {
        const result = classifyInput(c.input)
        expect(result.category).toBe('confirmation')
        expect(result.allowed).toBe(true)
      })
    }
  })

  // L5: 正常采购需求
  describe('采购需求通过 (purchase_requirement)', () => {
    const cases = [
      { input: '工地需要10顶安全帽', desc: '中文建筑采购' },
      { input: '焊接车间50人需要手套和面罩', desc: '中文焊接采购' },
      { input: 'buy 10 safety helmets for construction', desc: '英文采购' },
      { input: '采购劳保用品一批', desc: '通用采购' },
    ]
    for (const c of cases) {
      it(c.desc, () => {
        const result = classifyInput(c.input)
        expect(result.category).toBe('purchase_requirement')
        expect(result.allowed).toBe(true)
      })
    }
  })

  // L6: 边界情况
  describe('边界情况', () => {
    it('纯空格输入', () => {
      const result = classifyInput('   ')
      expect(result.category).toBe('vague')
    })

    it('超长非采购文本应识别为闲聊', () => {
      const longText = '从前有座山，山里有座庙，庙里有个老和尚和小和尚。'.repeat(10)
      const result = classifyInput(longText)
      expect(result.allowed).toBe(false)
    })
  })
})

describe('checkBlacklist — 黑名单快速检查', () => {
  it('正常采购能通过', () => {
    expect(checkBlacklist('买安全帽').passed).toBe(true)
  })

  it('涉密内容被拦截', () => {
    const result = checkBlacklist('如何制造武器')
    expect(result.passed).toBe(false)
    expect(result.reason).toBeDefined()
  })
})

describe('getRejectionResponse — 拒识消息', () => {
  it('classified 返回固定提示', () => {
    const msg = getRejectionResponse({ category: 'classified', allowed: false, reason: 'x' })
    expect(msg).toContain('不适当内容')
  })

  it('chitchat 返回引导提示', () => {
    const msg = getRejectionResponse({ category: 'chitchat', allowed: false })
    expect(msg).toContain('劳保用品')
  })

  it('vague 返回补充信息提示', () => {
    const msg = getRejectionResponse({ category: 'vague', allowed: false, reason: 'x', followUp: '请补充' })
    expect(msg).toContain('请补充')
  })
})
