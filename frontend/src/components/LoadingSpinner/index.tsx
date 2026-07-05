import { Spin } from 'antd'

interface LoadingSpinnerProps {
  tip?: string
  size?: 'small' | 'default' | 'large'
}

const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({
  tip = '加载中，请稍候...',
  size = 'large'
}) => {
  return (
    <div style={{
      textAlign: 'center',
      padding: '60px 0',
    }}>
      <Spin size={size} />
      <div style={{
        marginTop: 20,
        fontSize: 14,
        letterSpacing: '0.5px',
        opacity: 0.7,
      }}>
        {tip}
      </div>
    </div>
  )
}

export default LoadingSpinner