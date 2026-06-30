import { Empty, Button } from 'antd'

interface EmptyStateProps {
  description?: string
  buttonText?: string
  onButtonClick?: () => void
}

const EmptyState: React.FC<EmptyStateProps> = ({ 
  description = '暂无数据', 
  buttonText = '去输入',
  onButtonClick 
}) => {
  return (
    <div style={{ textAlign: 'center' }}>
      <Empty description={description} />
      {onButtonClick && (
        <Button type="primary" onClick={onButtonClick} style={{ marginTop: 16 }}>
          {buttonText}
        </Button>
      )}
    </div>
  )
}

export default EmptyState