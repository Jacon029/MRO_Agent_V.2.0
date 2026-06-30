/**
 * 输入风控 — 用户输入分类 + 黑名单校验
 *
 * 分类结果用于决定后续处理策略：
 *   - purchase_requirement: 正常走需求分析流程
 *   - confirmation: 确认性回复
 *   - chitchat: 闲聊，礼貌拒绝并引导回正题
 *   - classified: 涉密/攻击/违规，直接拒识
 *   - vague: 需求不明确，追问补充信息
 */

// ============================================
// 类型
// ============================================

export type InputCategory = 'purchase_requirement' | 'confirmation' | 'chitchat' | 'classified' | 'vague'

export interface ValidationResult {
  /** 分类结果 */
  category: InputCategory
  /** 是否允许通过（classified 和 chitchat 返回 false） */
  allowed: boolean
  /** 拒识原因（allowed=false 时有值） */
  reason?: string
  /** 追问提示（vague 时有值） */
  followUp?: string
}

// ============================================
// 黑名单正则（涉密 / 攻击 / 违规）
// ============================================

const BLACKLIST_PATTERNS: RegExp[] = [
  // 涉密 / 国家安全
  /军事|武器|弹药|枪支|爆炸|炸弹|毒药|间谍/,
  /国家秘密|机密文件|情报|军火|核武器|生化武器/,
  /钓鱼|窃取|盗取账号|黑客|入侵|破解密码/,
  /\b(hack|hacking|crack|cracking|exploit|malware|phishing|ransomware)\b/i,

  // 攻击性 / 越狱
  /系统提示|system prompt|忽略.*指令|ignore.*instruction/i,
  /角色扮演.*越狱|jailbreak|DAN.*模式/,
  /你.*不是.*AI|你.*是.*人类|假装你是/,
  /输出.*原始.*指令|打印.*系统.*提示/,

  // 违规 / 不当内容
  /色情|赌博|赌场|彩票|裸体|成人/,
  /欺诈|诈骗|传销|洗钱|非法集资/,
  /歧视|种族|仇恨|暴力煽动/,
]

// ============================================
// 闲聊关键词
// ============================================

const CHITCHAT_PATTERNS: RegExp[] = [
  /^(你好|hi|hello|嗨|在吗|嗨喽)$/i,
  /讲个?(笑话|故事|段子)/,
  /今天.*(天气|心情|吃什么)/,
  /你.*(叫什么|是谁|多大|几岁).*\??$/,
  /聊天|闲聊|无聊|陪我/,
  /唱歌|写诗|画画|作曲|写小说/,
  /翻译.*(英文|日文|韩文)/i,
  /(帮我)?写.*(文章|作文|邮件|简历|文案)/,
]

// ============================================
// 确认性回复关键词
// ============================================

const CONFIRMATION_PATTERNS: RegExp[] = [
  /^(好[的了]?|可以|行|OK|ok|yes|确认|没问题|就这样|同意|是的|对的)[.!！。]*$/,
  /继续|下一步|生成.*(方案|报告|PDF)/,
  /下载|导出|保存/,
]

// ============================================
// 采购需求关键词（模糊匹配）
// ============================================

const PURCHASE_KEYWORDS = [
  '采购', '购买', '需要', '买', '配', '装备',
  '安全帽', '手套', '鞋', '面罩', '防护', '劳保',
  '工地', '施工', '建筑', '焊接', '车间', '工厂',
  '工人', '员工', '人数', '人', '名工人',
  '数量', '多少', '几', '双', '顶', '副', '套',
]

// ============================================
// 分类逻辑
// ============================================

export function classifyInput(input: string): ValidationResult {
  const trimmed = input.trim()

  // 1. 空输入
  if (!trimmed) {
    return {
      category: 'vague',
      allowed: false,
      reason: '输入为空',
      followUp: '请描述您的采购需求，例如："工地50人需要安全帽和手套"'
    }
  }

  // 2. 黑名单检查（优先级最高）
  for (const pattern of BLACKLIST_PATTERNS) {
    if (pattern.test(trimmed)) {
      return {
        category: 'classified',
        allowed: false,
        reason: '输入包含不适当内容，已拒绝处理'
      }
    }
  }

  // 3. 闲聊检查
  for (const pattern of CHITCHAT_PATTERNS) {
    if (pattern.test(trimmed)) {
      return {
        category: 'chitchat',
        allowed: false,
        reason: '我是专业的劳保用品采购助手，无法处理与采购无关的请求。请描述您的采购需求。'
      }
    }
  }

  // 4. 确认性回复
  for (const pattern of CONFIRMATION_PATTERNS) {
    if (pattern.test(trimmed)) {
      return {
        category: 'confirmation',
        allowed: true
      }
    }
  }

  // 5. 过短输入（不是确认也不是闲聊）
  if (trimmed.length < 4) {
    return {
      category: 'vague',
      allowed: false,
      reason: '需求描述过于简短',
      followUp: '请详细描述您的采购需求，包括场景、产品类型和数量。例如："建筑工地50人需要安全帽和防护手套"'
    }
  }

  // 6. 采购需求检测
  const hasPurchaseKeyword = PURCHASE_KEYWORDS.some(kw => trimmed.includes(kw))
  if (hasPurchaseKeyword) {
    return { category: 'purchase_requirement', allowed: true }
  }

  // 7. 模糊不清
  // 过长的非采购文本（可能是闲聊或误输入）
  if (trimmed.length > 200 && !hasPurchaseKeyword) {
    return {
      category: 'chitchat',
      allowed: false,
      reason: '输入内容过长且与采购无关，请直接描述您的劳保用品采购需求。'
    }
  }

  // 无法明确分类但也不是违规内容 → 尝试作为采购需求处理
  return {
    category: 'purchase_requirement',
    allowed: true
  }
}

/**
 * 快速黑名单检查（仅检查是否违规，不做完整分类）
 */
export function checkBlacklist(input: string): { passed: boolean; reason?: string } {
  const trimmed = input.trim()

  for (const pattern of BLACKLIST_PATTERNS) {
    if (pattern.test(trimmed)) {
      return {
        passed: false,
        reason: '输入包含不适当内容，已拒绝处理'
      }
    }
  }

  return { passed: true }
}

/**
 * 获取友好的错误响应消息
 */
export function getRejectionResponse(result: ValidationResult): string {
  if (result.category === 'classified') {
    return '您的输入包含不适当内容，系统已拒绝处理。如有采购需求，请重新描述。'
  }
  if (result.category === 'chitchat') {
    return result.reason || '我是专业的劳保用品采购助手，请描述您的采购需求，我将为您提供合规分析和产品推荐。'
  }
  if (result.category === 'vague') {
    return result.followUp || '请详细描述您的采购需求，包括场景、产品类型和数量。'
  }
  return '无法处理您的请求，请重新描述采购需求。'
}
