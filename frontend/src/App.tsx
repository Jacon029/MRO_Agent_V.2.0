import { useState, useEffect } from 'react'
import { ConfigProvider, Layout, Button, Space } from 'antd'
import { HomeOutlined, SunOutlined, MoonOutlined, RobotOutlined, AppstoreOutlined } from '@ant-design/icons'
import zhCN from 'antd/locale/zh_CN'
import { useAppStore } from './stores/useAppStore'
import { useFlowStore } from './stores/useFlowStore'
import { getThemeConfig } from './theme/themeConfig'
import { flowStateToStep } from './hooks/useFlow'
import FlowStepper from './components/Stepper'
import ReviewQueue from './components/ReviewQueue'
import RequirementInputPage from './pages/RequirementInput'
import RequirementAnalysisPage from './pages/RequirementAnalysis'
import ComplianceCheckPage from './pages/ComplianceCheck'
import ProductRecommendPage from './pages/ProductRecommend'
import ProposalOverviewPage from './pages/ProposalOverview'
import AgentChatPage from './pages/AgentChat'

const { Header, Content } = Layout

function App() {
  const { theme: mode, toggleTheme } = useAppStore()
  const { flowState, flowContext, resetFlow } = useFlowStore()
  const [showAgent, setShowAgent] = useState(false)

  // Sync dark class to <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', mode === 'dark')
  }, [mode])

  const goHome = () => {
    setShowAgent(false)
    resetFlow()
  }

  const currentStep = flowStateToStep(flowState)
  const showReviewQueue =
    flowState === 'SUSPENDED' || flowState === 'REVIEW_QUEUE' || flowContext.hasSuspended === true

  const renderPage = () => {
    switch (currentStep) {
      case 1:
        return <RequirementInputPage />
      case 2:
        return <RequirementAnalysisPage />
      case 3:
        return <ComplianceCheckPage />
      case 4:
        return <ProductRecommendPage />
      case 5:
        return <ProposalOverviewPage />
      default:
        return <RequirementInputPage />
    }
  }

  return (
    <ConfigProvider locale={zhCN} theme={getThemeConfig(mode)}>
      <Layout className="app">
        <Header
          style={{
            background: 'linear-gradient(135deg, rgba(99,102,241,0.08) 0%, rgba(139,92,246,0.04) 100%)',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            borderBottom: '1px solid var(--glass-border)',
            padding: '0 24px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            transition: 'all 0.3s ease',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 36,
              height: 36,
              borderRadius: 8,
              background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
              color: '#fff',
              fontSize: 18,
            }}>
              <AppstoreOutlined />
            </span>
            <span style={{ margin: 0, color: 'var(--color-primary)', fontSize: 20, fontWeight: 600 }}>
              MRO 合规采购助手
            </span>
          </div>
          <Space>
            <Button icon={<HomeOutlined />} onClick={goHome}>
              首页
            </Button>
            <Button
              type={showAgent ? 'default' : 'primary'}
              icon={<AppstoreOutlined />}
              onClick={() => setShowAgent(false)}
            >
              步骤流程
            </Button>
            <Button
              type={showAgent ? 'primary' : 'default'}
              icon={<RobotOutlined />}
              onClick={() => setShowAgent(true)}
            >
              Agent Chat
            </Button>
            <Button
              type="text"
              icon={mode === 'dark' ? <SunOutlined /> : <MoonOutlined />}
              onClick={toggleTheme}
              title={mode === 'dark' ? '切换到亮色模式' : '切换到暗色模式'}
              style={{
                fontSize: 18,
                color: 'var(--color-primary)',
                transition: 'all 0.3s ease',
              }}
            />
          </Space>
        </Header>
        <Content
          style={{
            padding: '24px',
            minHeight: 'calc(100vh - 64px)',
            background: 'var(--bg-app)',
            transition: 'background-color 0.3s ease',
          }}
        >
          <div style={{ maxWidth: 1200, margin: '0 auto' }}>
            {showAgent ? (
              <AgentChatPage />
            ) : (
              <>
                <FlowStepper />
                {renderPage()}
                {showReviewQueue && <ReviewQueue />}
              </>
            )}
          </div>
        </Content>
      </Layout>
    </ConfigProvider>
  )
}

export default App
