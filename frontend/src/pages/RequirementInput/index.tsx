import React, { useState } from 'react'
import { Input, Button, Card, Tag, Space, Typography, Modal } from 'antd'
import { useRequirementStore } from '@/stores/useRequirementStore'
import { useAppStore } from '@/stores/useAppStore'
import { requirementService } from '@/services/requirementService'
import { sceneTags } from '@/constants'

const { TextArea } = Input
const { Title, Paragraph } = Typography

const examples = [
  { text: '我们工地有50个工人，要配一批劳保用品', scene: 'construction' },
  { text: '焊接车间有20个焊工，要配焊接防护用品', scene: 'welding' },
  { text: '需要采购100副防割手套和50顶安全帽', scene: 'construction' },
]

const RequirementInputPage: React.FC = () => {
  const { rawInput, setRawInput, setParsedRequirement } = useRequirementStore()
  const { setCurrentStep, setLoading, setError, isLoading } = useAppStore()
  const [localInput, setLocalInput] = useState(rawInput)
  const [nonMROModal, setNonMROModal] = useState<{ visible: boolean; message: string }>({
    visible: false,
    message: ''
  })

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setLocalInput(e.target.value)
    setRawInput(e.target.value)
  }

  const handleClear = () => {
    setLocalInput('')
    setRawInput('')
  }

  const handleExampleClick = (example: string) => {
    setLocalInput(example)
    setRawInput(example)
  }

  const handleSubmit = async () => {
    setLoading(true)
    setError(null)

    try {
      const response = await requirementService.analyze({ rawInput: localInput })
      if (response.success && response.data) {
        const requirement = response.data.requirement
        setParsedRequirement(requirement)
        setLoading(false)
        setCurrentStep(2)
      } else {
        setError(response.error?.message || '分析失败，请重试')
        setLoading(false)
      }
    } catch (err: any) {
      // 检查是否为非 MRO 输入
      const errorCode = err?.response?.data?.error?.code
      const errorMessage = err?.response?.data?.error?.message
      if (errorCode === 'NON_MRO') {
        setNonMROModal({ visible: true, message: errorMessage || '抱歉，本系统仅支持MRO劳保用品采购需求分析，请输入相关的采购需求' })
      } else {
        setError(errorMessage || err.message || '分析失败，请重试')
      }
      setLoading(false)
    }
  }

  return (
    <div className="requirement-input-page">
      <Card>
        <Title level={3}>输入采购需求</Title>
        <Paragraph>请用自然语言描述您的采购需求，系统将自动分析并拆解</Paragraph>
        
        <div style={{ marginBottom: 16 }}>
          <TextArea
            value={localInput}
            onChange={handleInputChange}
            placeholder="例如：我们工地有50个工人，需要采购一批劳保用品..."
            rows={6}
            maxLength={500}
            showCount
          />
        </div>

        <Space style={{ marginBottom: 16 }}>
          <Button onClick={handleClear}>清空</Button>
          <Button type="primary" loading={isLoading} onClick={handleSubmit}>
            开始分析
          </Button>
        </Space>

        <div>
          <Title level={4} style={{ marginBottom: 8 }}>示例需求</Title>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {examples.map((example, index) => (
              <Tag 
                key={index} 
                onClick={() => handleExampleClick(example.text)}
                style={{ cursor: 'pointer', padding: '8px 12px' }}
                color={sceneTags[example.scene]?.color || 'blue'}
              >
                <span>{sceneTags[example.scene]?.label || example.scene}</span>
                <span style={{ marginLeft: 8, opacity: 0.8 }}>{example.text}</span>
              </Tag>
            ))}
          </div>
        </div>
      </Card>

      <Modal
        title="提示"
        open={nonMROModal.visible}
        onOk={() => setNonMROModal({ visible: false, message: '' })}
        onCancel={() => setNonMROModal({ visible: false, message: '' })}
        okText="我知道了"
      >
        <p>{nonMROModal.message}</p>
      </Modal>
    </div>
  )
}

export default RequirementInputPage
