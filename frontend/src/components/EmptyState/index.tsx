import { Empty, Button } from 'antd'
import { InboxOutlined } from '@ant-design/icons'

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
    <div style={{
      textAlign: 'center',
      padding: '48px 0',
    }}>
      <Empty
        image={<InboxOutlined style={{ fontSize: 64, opacity: 0.4 }} />}
        description={
          <span style={{ opacity: 0.6 }}>
            {description}
          </span>
        }
      />
      {onButtonClick && (
        <Button type="primary" onClick={onButtonClick} style={{ marginTop: 16 }}>
          {buttonText}
        </Button>
      )}
    </div>
  )
}

export default EmptyState