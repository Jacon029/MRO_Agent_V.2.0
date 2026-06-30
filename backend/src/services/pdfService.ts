/**
 * PDF 报告生成服务 — 三级降级策略
 *
 * 链路：PDFKit → HTML 输出 → JSON 下载
 * - 优先使用 pdfkit 生成标准 PDF
 * - PDFKit 失败时降级为 HTML 格式
 * - HTML 也失败时降级为 JSON 数据下载
 */

import PDFDocument from 'pdfkit'
import type { Proposal } from '../types/proposal'

// ============================================
// 类型
// ============================================

export interface PDFGenerationResult {
  success: boolean
  format: 'pdf' | 'html' | 'json'
  content: Buffer | string  // PDF 为 Buffer，HTML/JSON 为 string
  filename: string
  mimeType: string
}

// ============================================
// 场景中文映射
// ============================================

const SCENE_LABELS: Record<string, string> = {
  construction: '建筑工地/重体力作业',
  welding: '焊接/热加工作业'
}

const CATEGORY_LABELS: Record<string, string> = {
  gloves: '防护手套',
  helmet: '安全帽',
  shoes: '安全鞋',
  clothing: '防护服',
  accessories: '防护配件'
}

const COMPLIANCE_LABELS: Record<string, string> = {
  pass: '✅ 通过',
  warning: '⚠️ 需确认',
  fail: '❌ 不合规'
}

// ============================================
// Tier 1: PDFKit 生成标准 PDF
// ============================================

function generatePDF(proposal: Proposal): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    try {
      const chunks: Buffer[] = []
      const doc = new PDFDocument({
        size: 'A4',
        margins: { top: 50, bottom: 50, left: 50, right: 50 },
        info: {
          Title: `采购方案-${proposal.id}`,
          Author: 'MRO 合规采购助手',
          Subject: '劳保用品采购方案'
        }
      })

      doc.on('data', (chunk: Buffer) => chunks.push(chunk))
      doc.on('end', () => resolve(Buffer.concat(chunks)))
      doc.on('error', reject)

      // ---- 页眉 ----
      doc.fontSize(20).font('Helvetica-Bold').text('MRO 合规采购方案', { align: 'center' })
      doc.moveDown(0.5)
      doc.fontSize(10).font('Helvetica').fillColor('#666')
        .text(`方案编号: ${proposal.id}`, { align: 'center' })
        .text(`生成日期: ${new Date(proposal.createdAt).toLocaleDateString('zh-CN')}`, { align: 'center' })
      doc.moveDown(1)
      doc.fillColor('#000')

      // ---- 分隔线 ----
      doc.moveTo(50, doc.y).lineTo(545, doc.y).strokeColor('#ddd').stroke()
      doc.moveDown(1)

      // ---- 需求确认表 ----
      doc.fontSize(14).font('Helvetica-Bold').text('一、采购需求确认')
      doc.moveDown(0.5)

      const sceneLabel = SCENE_LABELS[proposal.scene] || proposal.scene
      doc.fontSize(10).font('Helvetica')
        .text(`应用场景：${sceneLabel}`)
        .text(`产品数量：${proposal.products.length} 项`)
        .text(`合规率：${proposal.complianceRate}%`)
      doc.moveDown(0.5)

      // 产品表格
      drawProductTable(doc, proposal)
      doc.moveDown(1)

      // ---- 分隔线 ----
      doc.moveTo(50, doc.y).lineTo(545, doc.y).strokeColor('#ddd').stroke()
      doc.moveDown(1)

      // ---- 供应商汇总 ----
      doc.fontSize(14).font('Helvetica-Bold').text('二、供应商汇总')
      doc.moveDown(0.5)

      drawSupplierTable(doc, proposal)
      doc.moveDown(1)

      // ---- 分隔线 ----
      doc.moveTo(50, doc.y).lineTo(545, doc.y).strokeColor('#ddd').stroke()
      doc.moveDown(1)

      // ---- 合规状态 ----
      doc.fontSize(14).font('Helvetica-Bold').text('三、合规状态')
      doc.moveDown(0.5)

      for (const p of proposal.products) {
        const statusLabel = COMPLIANCE_LABELS[p.complianceStatus] || p.complianceStatus
        doc.fontSize(10).font('Helvetica')
          .text(`${statusLabel}  ${p.productName}  (${CATEGORY_LABELS[p.category] || p.category})`)
      }
      doc.moveDown(1)

      // ---- 分隔线 ----
      doc.moveTo(50, doc.y).lineTo(545, doc.y).strokeColor('#ddd').stroke()
      doc.moveDown(1)

      // ---- 费用汇总 ----
      doc.fontSize(14).font('Helvetica-Bold').text('四、费用汇总')
      doc.moveDown(0.5)
      doc.fontSize(10).font('Helvetica')
        .text(`产品总金额：¥${proposal.totalAmount.toFixed(2)}`)
      doc.moveDown(1.5)

      // ---- 免责声明 ----
      doc.fontSize(8).font('Helvetica').fillColor('#999')
        .text('免责声明：本报告由 MRO 合规采购助手 AI 自动生成，仅供参考。',
          { align: 'center' })
        .text('实际采购决策请以国家最新标准和产品实物认证为准。本系统不对因使用本报告产生的任何损失承担责任。',
          { align: 'center' })
      doc.moveDown(0.3)
      doc.text(`报告生成时间：${new Date().toISOString()}`, { align: 'center' })

      doc.end()
    } catch (error) {
      reject(error)
    }
  })
}

// ---- 产品明细表格 ----

function drawProductTable(doc: PDFKit.PDFDocument, proposal: Proposal): void {
  const tableTop = doc.y
  const colWidths = [160, 60, 70, 70, 80] // name, qty, unitPrice, totalPrice, compliance
  const rowHeight = 20

  // 表头
  doc.font('Helvetica-Bold').fontSize(9)
  const headers = ['产品名称', '数量', '单价(¥)', '小计(¥)', '合规状态']
  let x = 50
  headers.forEach((h, i) => {
    doc.text(h, x, tableTop, { width: colWidths[i], align: 'left' })
    x += colWidths[i]
  })

  // 表头下划线
  doc.moveTo(50, doc.y + 2).lineTo(545, doc.y + 2).strokeColor('#333').stroke()
  doc.moveDown(0.5)

  // 数据行
  doc.font('Helvetica').fontSize(9)
  for (const p of proposal.products) {
    const y = doc.y
    if (y > 680) {
      doc.addPage()
    }
    const rowY = doc.y
    x = 50
    const statusShort = p.complianceStatus === 'pass' ? '✅' : p.complianceStatus === 'warning' ? '⚠️' : '❌'
    const cells = [
      p.productName.substring(0, 28),
      String(p.quantity),
      p.unitPrice.toFixed(2),
      p.totalPrice.toFixed(2),
      statusShort
    ]
    cells.forEach((cell, i) => {
      doc.text(cell, x, rowY, { width: colWidths[i], align: i === 0 ? 'left' : 'right' })
      x += colWidths[i]
    })
    doc.moveDown(0.2)
  }
}

// ---- 供应商汇总表格 ----

function drawSupplierTable(doc: PDFKit.PDFDocument, proposal: Proposal): void {
  const supplierMap = new Map<string, { name: string; rating: number; products: string[] }>()
  for (const p of proposal.products) {
    const sid = p.supplier?.id || 'unknown'
    if (!supplierMap.has(sid)) {
      supplierMap.set(sid, {
        name: p.supplier?.name || '未知供应商',
        rating: p.supplier?.rating || 0,
        products: []
      })
    }
    supplierMap.get(sid)!.products.push(p.productName)
  }

  doc.fontSize(9)
  for (const [, s] of supplierMap) {
    doc.font('Helvetica-Bold').text(`${s.name}`)
    doc.font('Helvetica').fillColor('#666')
      .text(`  评分: ${s.rating}/5.0  |  供应产品: ${s.products.join('、')}`)
    doc.fillColor('#000')
    doc.moveDown(0.3)
  }
}

// ============================================
// Tier 2: HTML 降级输出
// ============================================

function generateHTML(proposal: Proposal): string {
  const sceneLabel = SCENE_LABELS[proposal.scene] || proposal.scene

  const productRows = proposal.products.map(p => `
    <tr>
      <td>${p.productName}</td>
      <td>${CATEGORY_LABELS[p.category] || p.category}</td>
      <td style="text-align:right">${p.quantity}</td>
      <td style="text-align:right">¥${p.unitPrice.toFixed(2)}</td>
      <td style="text-align:right">¥${p.totalPrice.toFixed(2)}</td>
      <td>${COMPLIANCE_LABELS[p.complianceStatus]}</td>
      <td>${p.supplier?.name || '-'}</td>
    </tr>
  `).join('')

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>采购方案 - ${proposal.id}</title>
<style>
  body { font-family: "Microsoft YaHei", sans-serif; max-width: 800px; margin: 0 auto; padding: 40px 20px; color: #333; }
  h1 { text-align: center; border-bottom: 2px solid #1890ff; padding-bottom: 10px; }
  h2 { color: #1890ff; margin-top: 30px; }
  table { width: 100%; border-collapse: collapse; margin: 15px 0; font-size: 13px; }
  th { background: #f0f5ff; padding: 8px 10px; text-align: left; border-bottom: 2px solid #1890ff; }
  td { padding: 6px 10px; border-bottom: 1px solid #e8e8e8; }
  .info { color: #666; font-size: 14px; }
  .summary { background: #f6ffed; border: 1px solid #b7eb8f; padding: 15px; border-radius: 4px; margin: 20px 0; }
  .disclaimer { color: #999; font-size: 11px; text-align: center; margin-top: 40px; border-top: 1px solid #eee; padding-top: 15px; }
</style>
</head>
<body>
<h1>MRO 合规采购方案</h1>
<p class="info" style="text-align:center">
  方案编号: ${proposal.id}<br>
  生成日期: ${new Date(proposal.createdAt).toLocaleDateString('zh-CN')}
</p>

<h2>一、采购需求确认</h2>
<p class="info">应用场景: ${sceneLabel} | 产品数量: ${proposal.products.length} 项 | 合规率: ${proposal.complianceRate}%</p>

<table>
<tr><th>产品名称</th><th>品类</th><th>数量</th><th>单价</th><th>小计</th><th>合规</th><th>供应商</th></tr>
${productRows}
</table>

<div class="summary">
  <strong>费用汇总：</strong>产品总金额 <strong>¥${proposal.totalAmount.toFixed(2)}</strong>
</div>

<h2>二、合规状态</h2>
<table>
<tr><th>产品名称</th><th>合规状态</th></tr>
${proposal.products.map(p => `<tr><td>${p.productName}</td><td>${COMPLIANCE_LABELS[p.complianceStatus]}</td></tr>`).join('')}
</table>

<p class="disclaimer">
  免责声明：本报告由 MRO 合规采购助手 AI 自动生成，仅供参考。<br>
  实际采购决策请以国家最新标准和产品实物认证为准。<br>
  报告生成时间：${new Date().toISOString()}
</p>
</body>
</html>`
}

// ============================================
// Tier 3: JSON 降级输出
// ============================================

function generateJSON(proposal: Proposal): string {
  return JSON.stringify({
    reportType: 'MRO 合规采购方案',
    generatedAt: new Date().toISOString(),
    proposal,
    disclaimer: '本报告由 AI 自动生成，仅供参考。实际采购决策请以国家标准和产品实物认证为准。'
  }, null, 2)
}

// ============================================
// 公开 API
// ============================================

export const pdfService = {
  /**
   * 生成采购方案报告（三级降级）
   *
   * @param proposal  采购方案数据
   * @param format    期望输出格式（默认 'pdf'）
   */
  generate: async (
    proposal: Proposal,
    format: 'pdf' | 'html' | 'json' = 'pdf'
  ): Promise<PDFGenerationResult> => {
    const baseFilename = `采购方案-${proposal.id}`

    // Tier 1: PDF
    if (format === 'pdf') {
      try {
        const pdfBuffer = await generatePDF(proposal)
        return {
          success: true,
          format: 'pdf',
          content: pdfBuffer,
          filename: `${baseFilename}.pdf`,
          mimeType: 'application/pdf'
        }
      } catch (error: any) {
        console.warn('[PDFService] PDFKit 生成失败，降级为 HTML:', error.message)
      }
    }

    // Tier 2: HTML
    if (format === 'pdf' || format === 'html') {
      try {
        const html = generateHTML(proposal)
        return {
          success: true,
          format: 'html',
          content: html,
          filename: `${baseFilename}.html`,
          mimeType: 'text/html; charset=utf-8'
        }
      } catch (error: any) {
        console.warn('[PDFService] HTML 生成失败，降级为 JSON:', error.message)
      }
    }

    // Tier 3: JSON
    const json = generateJSON(proposal)
    return {
      success: true,
      format: 'json',
      content: json,
      filename: `${baseFilename}.json`,
      mimeType: 'application/json; charset=utf-8'
    }
  }
}
