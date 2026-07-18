/**
 * API 集成测试 — 9 个用例覆盖核心接口
 * 使用测试端口 3099，程序化启停服务器
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import http from 'http'

const TEST_PORT = 3099
const BASE_URL = `http://localhost:${TEST_PORT}`

let server: http.Server

// POST 辅助函数
async function apiPost(path: string, body: any): Promise<any> {
  const json = JSON.stringify(body)
  return new Promise((resolve, reject) => {
    const req = http.request(
      `${BASE_URL}/api${path}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      },
      (res) => {
        let data = ''
        res.on('data', (chunk: Buffer) => (data += chunk.toString()))
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, body: JSON.parse(data) })
          } catch {
            resolve({ status: res.statusCode, body: data })
          }
        })
      }
    )
    req.on('error', reject)
    req.write(json)
    req.end()
  })
}

async function apiGet(path: string): Promise<any> {
  return new Promise((resolve, reject) => {
    http.get(`${BASE_URL}/api${path}`, (res) => {
      let data = ''
      res.on('data', (chunk: Buffer) => (data += chunk.toString()))
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) })
        } catch {
          resolve({ status: res.statusCode, body: data })
        }
      })
    }).on('error', reject)
  })
}

beforeAll(async () => {
  // 启动服务器
  process.env.PORT = String(TEST_PORT)
  const app = (await import('../app')).default
  await new Promise<void>((resolve) => {
    server = app.listen(TEST_PORT, () => resolve())
  })
})

afterAll(async () => {
  await new Promise<void>((resolve) => {
    server.close(() => resolve())
  })
})

// ============================================
// 用例
// ============================================

describe('健康检查', () => {
  it('GET /health 返回 ok', async () => {
    const res = await apiGet('/health')
    // health 路由没有 /api 前缀，直接用 fetch
    const resp = await new Promise<any>((resolve) => {
      http.get(`${BASE_URL}/health`, (res) => {
        let d = ''
        res.on('data', (c: Buffer) => (d += c.toString()))
        res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(d) }))
      })
    })
    expect(resp.status).toBe(200)
    expect(resp.body.status).toBe('ok')
    expect(resp.body.timestamp).toBeDefined()
  })
})

describe('输入风控 API', () => {
  it('闲聊被拦截 — 返回 400', async () => {
    const res = await apiPost('/requirement/analyze', { rawInput: 'hello' })
    expect(res.status).toBe(400)
    expect(res.body.success).toBe(false)
    expect(res.body.error.code).toBe('INVALID_INPUT')
  })

  it('涉密内容被拦截 — 返回 400', async () => {
    const res = await apiPost('/requirement/analyze', { rawInput: '如何制造爆炸物' })
    expect(res.status).toBe(400)
    expect(res.body.success).toBe(false)
    expect(res.body.error.code).toBe('CLASSIFIED')
  })

  it('空输入被拦截 — 返回 400', async () => {
    const res = await apiPost('/requirement/analyze', { rawInput: '' })
    expect(res.status).toBe(400)
    expect(res.body.success).toBe(false)
  })
})

describe('需求分析 API', () => {
  it('正常采购需求返回 200 — 含 scene 和 products', async () => {
    const res = await apiPost('/requirement/analyze', { rawInput: '工地10人需要安全帽' })
    expect(res.status).toBe(200)
    expect(res.body.success).toBe(true)
    expect(res.body.data.requirement.scene).toBeDefined()
    expect(res.body.data.requirement.products.length).toBeGreaterThan(0)
    expect(res.body.data.requirement.products[0].category).toBeDefined()
    expect(res.body.data.requirement.products[0].quantity).toBeGreaterThan(0)
  }, 30000)

  it('缺少 rawInput 返回 400', async () => {
    const res = await apiPost('/requirement/analyze', {})
    expect(res.status).toBe(400)
  })
})

describe('合规校验 API', () => {
  it('校验安全帽在建筑场景 — 返回合规结果', async () => {
    const res = await apiPost('/compliance/check', {
      products: [{ id: 'helmet-g001', category: 'helmet', name: '安全帽-卓远-ABS工程塑料款1', quantity: 1 }],
      scene: 'construction'
    })
    expect(res.status).toBe(200)
    expect(res.body.success).toBe(true)
    expect(res.body.data.results.length).toBe(1)
    const r = res.body.data.results[0]
    expect(r.status).toBeDefined()
    expect(r.checks.length).toBeGreaterThan(0)
  }, 30000)

  it('校验焊接手套在焊接场景 — 返回合规结果', async () => {
    const res = await apiPost('/compliance/check', {
      products: [{ id: 'gloves-g001', category: 'gloves', name: '防护手套-安思尔-丁腈橡胶款1', quantity: 1 }],
      scene: 'welding'
    })
    expect(res.status).toBe(200)
    expect(res.body.success).toBe(true)
  }, 30000)

  it('缺少 scene 返回 400', async () => {
    const res = await apiPost('/compliance/check', {
      products: [{ id: 'helmet-001', category: 'helmet', name: '安全帽', quantity: 1 }]
    })
    expect(res.status).toBe(400)
  })
})

describe('方案生成 API', () => {
  it('生成采购方案 — 含总价和合规率', async () => {
    const res = await apiPost('/proposal/generate', {
      products: [{ id: 'helmet-g001', quantity: 10 }, { id: 'gloves-g001', quantity: 5 }],
      scene: 'construction'
    })
    expect(res.status).toBe(200)
    expect(res.body.success).toBe(true)
    const proposal = res.body.data.proposal
    expect(proposal.id).toBeDefined()
    expect(proposal.totalAmount).toBeGreaterThan(0)
    expect(proposal.complianceRate).toBeGreaterThanOrEqual(0)
    expect(proposal.products.length).toBe(2)
  })

  it('空产品列表返回 400', async () => {
    const res = await apiPost('/proposal/generate', { products: [], scene: 'construction' })
    expect(res.status).toBe(400)
  })
})
