import { Spin, Typography } from 'antd'

const { Paragraph } = Typography

interface LoadingSpinnerProps {
  tip?: string
  size?: 'small' | 'default' | 'large'
}

const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({ 
  tip = '加载中，请稍候...', 
  size = 'large' 
}) => {
  return (
    <div style={{ textAlign: 'center', padding: '60px 0' }}>
      <Spin size={size} tip={tip} />
      <Paragraph type="secondary" style={{ marginTop: 16 }}>
        {tip}
      </Paragraph>
    </div>
  )
}

export default LoadingSpinner