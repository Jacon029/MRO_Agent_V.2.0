import * as XLSX from 'xlsx'
import type { Product } from '../types/product'
import type { Supplier, ProductCategory, ComplianceStatus } from '../types/supplier'
import { suppliers } from '../data/suppliers'
import * as path from 'path'
import * as fs from 'fs'

/**
 * Excel行数据接口 - 安全帽数据工作表
 */
interface HelmetExcelRow {
  product_id: string
  category: string
  product_name: string
  brand: string
  model: string
  executive_standard: string
  material: string
  shell_shape: string
  protective_type: string
  not_applicable_scenes: string
  unit_price: string
  min_order: string
  supplier: string
  合规状态: string
}

/**
 * Excel行数据接口 - 劳保手套数据工作表
 */
interface GlovesExcelRow {
  product_id: string
  category: string
  product_name: string
  brand: string
  model: string
  executive_standard: string
  material: string
  applicable_scenes: string
  not_applicable_scenes: string
  unit_price: string
  min_order: string
  supplier: string
  合规状态: string
}

/**
 * 合并的Excel行数据类型
 */
type ExcelRow = HelmetExcelRow | GlovesExcelRow

/**
 * 价格字符串解析
 * @param priceStr 价格字符串，如 "142元"、"142.5元"
 * @returns 解析后的数字价格
 */
function parsePrice(priceStr: string): number {
  if (!priceStr) {
    return 0
  }
  
  // 移除"元"字符，提取数字部分
  const cleanedStr = priceStr.replace(/元/g, '').trim()
  const price = parseFloat(cleanedStr)
  
  return isNaN(price) ? 0 : price
}

/**
 * 场景字符串解析
 * @param scenesStr 场景字符串，如 "建筑工地,一般作业"
 * @returns 解析后的场景数组
 */
function parseScenes(scenesStr: string): string[] {
  if (!scenesStr || scenesStr.trim() === '') {
    return []
  }
  
  // 按逗号分割并去除空白
  return scenesStr
    .split(/[,，]/)
    .map(scene => scene.trim())
    .filter(scene => scene.length > 0)
}

/**
 * 产品类别映射
 */
const CATEGORY_MAP: Record<string, ProductCategory> = {
  '安全帽': 'helmet',
  '劳保手套': 'gloves',
  '安全鞋': 'shoes',
  '防护服': 'clothing',
  '防护配件': 'accessories'
}

/**
 * 解析产品类别
 * @param categoryStr 类别字符串
 * @returns ProductCategory
 */
function parseCategory(categoryStr: string): ProductCategory {
  const category = CATEGORY_MAP[categoryStr]
  if (!category) {
    // 默认返回 accessories
    return 'accessories'
  }
  return category
}

/**
 * 合规状态映射
 */
const COMPLIANCE_STATUS_MAP: Record<string, ComplianceStatus> = {
  '合规': 'pass',
  '通过': 'pass',
  '正常': 'pass',
  '警告': 'warning',
  '注意': 'warning',
  '不合规': 'fail',
  '不通过': 'fail',
  '禁用': 'fail'
}

/**
 * 解析合规状态
 * @param statusStr 状态字符串
 * @returns ComplianceStatus
 */
function parseComplianceStatus(statusStr: string): ComplianceStatus {
  const status = COMPLIANCE_STATUS_MAP[statusStr]
  if (!status) {
    // 默认返回 warning
    return 'warning'
  }
  return status
}

/**
 * 根据供应商名称查找供应商对象
 * @param supplierName 供应商名称
 * @returns Supplier对象或undefined
 */
function findSupplier(supplierName: string): Supplier | undefined {
  if (!supplierName) {
    return undefined
  }
  
  return suppliers.find(s => s.name === supplierName.trim())
}

/**
 * 解析执行标准为认证数组
 * @param standardStr 执行标准字符串
 * @returns 认证数组
 */
function parseCertifications(standardStr: string): string[] {
  if (!standardStr || standardStr.trim() === '') {
    return []
  }
  
  // 按逗号、顿号或分号分割
  return standardStr
    .split(/[,，、;；]/)
    .map(cert => cert.trim())
    .filter(cert => cert.length > 0)
}

/**
 * 将Excel行数据转换为Product对象
 * @param row Excel行数据
 * @param index 行索引（用于生成ID）
 * @returns Product对象或null（如果转换失败）
 */
function convertRowToProduct(row: ExcelRow, index: number): Product | null {
  try {
    // 查找供应商
    const supplier = findSupplier(row.supplier)
    if (!supplier) {
      console.warn(`未找到供应商: ${row.supplier}，产品: ${row.product_name}`)
      return null
    }
    
    // 解析价格
    const price = parsePrice(row.unit_price)
    
    // 解析类别
    const category = parseCategory(row.category)
    
    // 解析合规状态
    const complianceStatus = parseComplianceStatus(row.合规状态)
    
    // 解析认证标准
    const certifications = parseCertifications(row.executive_standard)
    
    // 构建规格对象
    const specifications: Record<string, string> = {
      material: row.material
    }
    
    // 安全帽特有的壳型字段
    if ('shell_shape' in row && row.shell_shape) {
      specifications.shellShape = row.shell_shape
    }
    
    // 最小订购量
    if (row.min_order) {
      specifications.minOrder = row.min_order
    }
    
    // 解析适用场景
    const applicableScenes = 'protective_type' in row 
      ? parseScenes(row.protective_type) 
      : parseScenes((row as GlovesExcelRow).applicable_scenes)
    
    // 解析不适用场景
    const notApplicableScenes = parseScenes(row.not_applicable_scenes)
    
    // 构建Product对象
    const product: Product = {
      id: row.product_id || `p${String(index + 1).padStart(3, '0')}`,
      name: row.product_name,
      category,
      specifications,
      certifications,
      price,
      supplier,
      complianceStatus,
      brand: row.brand || undefined,
      model: row.model || undefined,
      applicableScenes: applicableScenes.length > 0 ? applicableScenes : undefined,
      notApplicableScenes: notApplicableScenes.length > 0 ? notApplicableScenes : undefined
    }
    
    return product
  } catch (error) {
    console.error(`转换行 ${index + 1} 失败:`, error)
    return null
  }
}

/**
 * 读取Excel工作表数据
 * @param workbook Excel工作簿
 * @param sheetName 工作表名称
 * @returns Excel行数据数组
 */
function readSheet(workbook: XLSX.WorkBook, sheetName: string): ExcelRow[] {
  const worksheet = workbook.Sheets[sheetName]
  if (!worksheet) {
    console.warn(`工作表 "${sheetName}" 不存在`)
    return []
  }
  
  // 将工作表转换为JSON，第一行作为表头
  const jsonData = XLSX.utils.sheet_to_json<ExcelRow>(worksheet, {
    defval: ''
  })
  
  return jsonData
}

/**
 * 转换结果接口
 */
export interface ConversionResult {
  success: boolean
  products: Product[]
  helmetCount: number
  glovesCount: number
  errors: string[]
}

/**
 * 从Excel文件转换产品数据
 * @param excelPath Excel文件路径
 * @returns 转换结果
 */
export async function convertExcelToProducts(excelPath: string): Promise<ConversionResult> {
  const errors: string[] = []
  const products: Product[] = []
  let helmetCount = 0
  let glovesCount = 0
  
  try {
    // 检查文件是否存在
    if (!fs.existsSync(excelPath)) {
      throw new Error(`Excel文件不存在: ${excelPath}`)
    }
    
    // 读取Excel文件
    const workbook = XLSX.readFile(excelPath)
    
    // 获取所有工作表名称
    const sheetNames = workbook.SheetNames
    console.log(`发现工作表: ${sheetNames.join(', ')}`)
    
    // 读取安全帽数据
    const helmetSheetName = sheetNames.find(name => 
      name.includes('安全帽') || name.toLowerCase().includes('helmet')
    )
    
    if (helmetSheetName) {
      const helmetRows = readSheet(workbook, helmetSheetName)
      console.log(`读取到 ${helmetRows.length} 条安全帽数据`)
      
      for (let i = 0; i < helmetRows.length; i++) {
        const product = convertRowToProduct(helmetRows[i], products.length)
        if (product) {
          products.push(product)
          helmetCount++
        }
      }
    } else {
      errors.push('未找到安全帽数据工作表')
    }
    
    // 读取劳保手套数据
    const glovesSheetName = sheetNames.find(name => 
      name.includes('手套') || name.toLowerCase().includes('gloves')
    )
    
    if (glovesSheetName) {
      const glovesRows = readSheet(workbook, glovesSheetName)
      console.log(`读取到 ${glovesRows.length} 条劳保手套数据`)
      
      for (let i = 0; i < glovesRows.length; i++) {
        const product = convertRowToProduct(glovesRows[i], products.length)
        if (product) {
          products.push(product)
          glovesCount++
        }
      }
    } else {
      errors.push('未找到劳保手套数据工作表')
    }
    
    return {
      success: true,
      products,
      helmetCount,
      glovesCount,
      errors
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : '未知错误'
    errors.push(`转换失败: ${errorMessage}`)
    
    return {
      success: false,
      products,
      helmetCount,
      glovesCount,
      errors
    }
  }
}

/**
 * 默认Excel文件路径
 */
const DEFAULT_EXCEL_PATH = 'C:\\Users\\Administrator\\Desktop\\劳保知识库\\数据库-知识库.xlsx'

/**
 * 加载并转换产品数据
 * @param excelPath 可选的Excel文件路径，默认使用预设路径
 * @returns 转换结果
 */
export async function loadProductsFromExcel(
  excelPath: string = DEFAULT_EXCEL_PATH
): Promise<ConversionResult> {
  return convertExcelToProducts(excelPath)
}

/**
 * 将产品数据导出为TypeScript代码字符串
 * @param products 产品数据数组
 * @returns TypeScript代码字符串
 */
export function exportProductsToCode(products: Product[]): string {
  const productLines = products.map(p => JSON.stringify(p, null, 2))
  return `import type { Product } from '../types/product'\n\nexport const convertedProducts: Product[] = [\n${productLines.join(',\n')}\n]`
}

// 使用示例（在需要时调用）
// async function main() {
//   const result = await loadProductsFromExcel()
//   if (result.success) {
//     console.log(`成功转换 ${result.products.length} 条产品数据`)
//     console.log(`安全帽: ${result.helmetCount} 条`)
//     console.log(`劳保手套: ${result.glovesCount} 条`)
//   } else {
//     console.error('转换失败:', result.errors)
//   }
// }