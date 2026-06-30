import { useState } from 'react'
import { ConfigProvider, Layout, Steps, Typography, Button, Space } from 'antd'
import { HomeOutlined } from '@ant-design/icons'
import zhCN from 'antd/locale/zh_CN'
import './styles/global.css'
import { useAppStore } from './stores/useAppStore'
import RequirementInputPage from './pages/RequirementInput'
import RequirementAnalysisPage from './pages/RequirementAnalysis'
import ComplianceCheckPage from './pages/ComplianceCheck'
import ProductRecommendPage from './pages/ProductRecommend'
import ProposalOverviewPage from './pages/ProposalOverview'
import AgentChatPage from './pages/AgentChat'

const { Header, Content } = Layout
const { Title } = Typography

const steps = [
  { title: '输入需求' },
  { title: 'AI分析' },
  { title: '合规校验' },
  { title: '产品推荐' },
  { title: '生成方案' },
]

function App() {
  const { currentStep, setCurrentStep } = useAppStore()
  const [showAgent, setShowAgent] = useState(false)

  const goHome = () => {
    setShowAgent(false)
    setCurrentStep(1)
  }

  return (
    <ConfigProvider locale={zhCN}>
      <Layout className="app">
        <Header style={{ background: '#fff', padding: '0 24px', boxShadow: '0 1px 4px rgba(0,21,41,.08)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Title level={4} style={{ margin: 0, color: '#1890ff' }}>
            MRO 合规采购助手
          </Title>
          <Space>
            <Button icon={<HomeOutlined />} onClick={goHome}>
              首页
            </Button>
            <Button type={showAgent ? 'default' : 'primary'} onClick={() => setShowAgent(false)}>
              步骤流程
            </Button>
            <Button type={showAgent ? 'primary' : 'default'} onClick={() => setShowAgent(true)}>
              Agent Chat
            </Button>
          </Space>
        </Header>
        <Content style={{ padding: '24px', minHeight: 'calc(100vh - 64px)' }}>
          <div style={{ maxWidth: 1200, margin: '0 auto' }}>
            {showAgent ? (
              <AgentChatPage />
            ) : (
              <>
                <Steps current={currentStep - 1} items={steps} style={{ marginBottom: 24 }} />
                {currentStep === 1 && <RequirementInputPage />}
                {currentStep === 2 && <RequirementAnalysisPage />}
                {currentStep === 3 && <ComplianceCheckPage />}
                {currentStep === 4 && <ProductRecommendPage />}
                {currentStep === 5 && <ProposalOverviewPage />}
              </>
            )}
          </div>
        </Content>
      </Layout>
    </ConfigProvider>
  )
}

export default App
