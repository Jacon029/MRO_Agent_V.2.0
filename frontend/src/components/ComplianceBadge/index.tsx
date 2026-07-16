import { Tag, Tooltip } from 'antd'

interface ComplianceBadgeProps {
  /** 置信度 0~1（可选，suspended 时展示 AI 置信度） */
  confidence?: number
}

/**
 * suspended 专用徽标：待人工确认 + 置信度展示。
 * 对应方向3 决策 2.3：suspended 产品保留在推荐列表并带「待人工确认」徽标。
 */
export const ComplianceBadge: React.FC<ComplianceBadgeProps> = ({ confidence }) => {
  const percent = typeof confidence === 'number' ? Math.round(confidence * 100) : null
  return (
    <Tooltip title={percent !== null ? `AI 置信度 ${percent}%` : '待人工确认'}>
      <Tag color="warning" style={{ fontSize: 13, padding: '2px 10px', fontWeight: 500 }}>
        待人工确认{percent !== null ? ` · ${percent}%` : ''}
      </Tag>
    </Tooltip>
  )
}

export default ComplianceBadge
