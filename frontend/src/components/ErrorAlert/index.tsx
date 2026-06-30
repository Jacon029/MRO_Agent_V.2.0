import { Alert, Button } from 'antd'

interface ErrorAlertProps {
  message?: string
  description?: string
  onRetry?: () => void
}

const ErrorAlert: React.FC<ErrorAlertProps> = ({ 
  message = '操作失败', 
  description,
  onRetry 
}) => {
  return (
    <Alert
      message={message}
      description={description}
      type="error"
      showIcon
      action={onRetry ? <Button onClick={onRetry}>重试</Button> : undefined}
      style={{ marginBottom: 16 }}
    />
  )
}

export default ErrorAlert