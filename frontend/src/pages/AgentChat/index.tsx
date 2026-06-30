import React, { useState, useRef, useEffect } from 'react'
import { Input, Button, Card, List, Typography, Space, Collapse, Tag, Spin, Alert } from 'antd'
import { UserOutlined, RobotOutlined, ToolOutlined, LoadingOutlined, BulbOutlined } from '@ant-design/icons'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { agentService } from '@/services/agentService'
import type { AgentToolCall } from '@/services/types'
import './chat-markdown.css'

const { TextArea } = Input
const { Title, Text } = Typography
const { Panel } = Collapse

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  toolCalls?: AgentToolCall[]
  reasoning?: string[]
  timestamp: Date
}

const AgentChatPage: React.FC = () => {
  const [inputMessage, setInputMessage] = useState('')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [expandedPanels, setExpandedPanels] = useState<Record<string, string[]>>({})
  const messagesEndRef = useRef<HTMLDivElement>(null)

  // 自动滚动到最新消息
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isLoading])

  const handleSend = async () => {
    if (!inputMessage.trim() || isLoading) return

    const userMessage: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      content: inputMessage.trim(),
      timestamp: new Date()
    }

    setMessages(prev => [...prev, userMessage])
    setInputMessage('')
    setIsLoading(true)
    setError(null)

    try {
      const response = await agentService.chat(
        inputMessage.trim(),
        undefined,
        { maxLoops: 10 }
      )

      if (response.success && response.data) {
        const assistantMessage: ChatMessage = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: response.data.response,
          toolCalls: response.data.toolCalls,
          reasoning: response.data.reasoning,
          timestamp: new Date()
        }
        setMessages(prev => [...prev, assistantMessage])

        // 自动展开工具调用面板
        if (response.data.toolCalls && response.data.toolCalls.length > 0) {
          setExpandedPanels(prev => ({
            ...prev,
            [assistantMessage.id]: ['tools']
          }))
        }
      } else {
        setError(response.error?.message || '发送消息失败，请重试')
      }
    } catch (err: any) {
      setError(err.message || '发送消息失败，请重试')
    } finally {
      setIsLoading(false)
    }
  }

  const togglePanel = (messageId: string, panelKey: string) => {
    setExpandedPanels(prev => {
      const current = prev[messageId] || []
      const next = current.includes(panelKey)
        ? current.filter(k => k !== panelKey)
        : [...current, panelKey]
      return { ...prev, [messageId]: next }
    })
  }

  const isPanelExpanded = (messageId: string, panelKey: string) => {
    return (expandedPanels[messageId] || []).includes(panelKey)
  }

  // ---- 推理过程折叠面板 ----
  const renderReasoning = (reasoning: string[], messageId: string) => {
    if (!reasoning || reasoning.length === 0) return null

    return (
      <Collapse
        activeKey={isPanelExpanded(messageId, 'reasoning') ? ['reasoning'] : []}
        onChange={() => togglePanel(messageId, 'reasoning')}
        ghost
        style={{ marginTop: 8 }}
      >
        <Panel
          header={
            <Space>
              <BulbOutlined style={{ color: '#faad14' }} />
              <span>推理过程 ({reasoning.length} 步)</span>
            </Space>
          }
          key="reasoning"
        >
          <List
            size="small"
            dataSource={reasoning}
            renderItem={(step, index) => (
              <List.Item style={{ padding: '6px 0', borderBottom: '1px dashed #f0f0f0' }}>
                <Space align="start">
                  <Tag color="orange" style={{ minWidth: 32, textAlign: 'center' }}>
                    {index + 1}
                  </Tag>
                  <Text style={{ fontSize: 13, whiteSpace: 'pre-wrap' }}>
                    {step}
                  </Text>
                </Space>
              </List.Item>
            )}
          />
        </Panel>
      </Collapse>
    )
  }

  // ---- 工具调用折叠面板 ----
  const renderToolCalls = (toolCalls: AgentToolCall[], messageId: string) => {
    if (!toolCalls || toolCalls.length === 0) return null

    const successCount = toolCalls.filter(t => t.success).length
    const failCount = toolCalls.filter(t => !t.success).length

    return (
      <Collapse
        activeKey={isPanelExpanded(messageId, 'tools') ? ['tools'] : []}
        onChange={() => togglePanel(messageId, 'tools')}
        ghost
        style={{ marginTop: 8 }}
      >
        <Panel
          header={
            <Space>
              <ToolOutlined />
              <span>工具调用 ({toolCalls.length})</span>
              {successCount > 0 && <Tag color="green" style={{ fontSize: 11 }}>✓ {successCount}</Tag>}
              {failCount > 0 && <Tag color="red" style={{ fontSize: 11 }}>✗ {failCount}</Tag>}
            </Space>
          }
          key="tools"
        >
          <List
            size="small"
            dataSource={toolCalls}
            renderItem={(tool) => (
              <List.Item style={{ padding: '8px 0' }}>
                <Card
                  size="small"
                  style={{ width: '100%' }}
                  styles={{ body: { padding: 10 } }}
                >
                  <Space direction="vertical" style={{ width: '100%' }} size={4}>
                    <Space>
                      <Tag color={tool.success ? 'green' : 'red'}>
                        {tool.toolName}
                      </Tag>
                      {tool.duration !== undefined && (
                        <Text type="secondary" style={{ fontSize: 11 }}>
                          {tool.duration}ms
                        </Text>
                      )}
                    </Space>

                    <Text type="secondary" style={{ fontSize: 12 }}>
                      参数: {JSON.stringify(tool.arguments, null, 2)}
                    </Text>

                    {tool.success && tool.result && (
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        结果: {typeof tool.result === 'string'
                          ? tool.result.substring(0, 500)
                          : JSON.stringify(tool.result, null, 2).substring(0, 500)}
                      </Text>
                    )}

                    {!tool.success && tool.error && (
                      <Text type="danger" style={{ fontSize: 12 }}>
                        错误: {tool.error}
                      </Text>
                    )}
                  </Space>
                </Card>
              </List.Item>
            )}
          />
        </Panel>
      </Collapse>
    )
  }

  return (
    <div className="agent-chat-page" style={{ maxWidth: 800, margin: '0 auto' }}>
      <Card>
        <Title level={3} style={{ marginBottom: 4 }}>🤖 AI 智能助手</Title>
        <Text type="secondary">
          与 AI 助手对话，获取劳保用品采购合规建议和产品推荐。支持自动调用工具查询产品和供应商信息。
        </Text>
      </Card>

      <Card style={{ marginTop: 16 }}>
        <div style={{
          height: 420,
          overflowY: 'auto',
          marginBottom: 16,
          padding: '0 8px'
        }}>
          {messages.length === 0 ? (
            <div style={{ textAlign: 'center', paddingTop: 120, color: '#bbb' }}>
              <RobotOutlined style={{ fontSize: 56, marginBottom: 16, color: '#d9d9d9' }} />
              <p style={{ fontSize: 15, color: '#999' }}>开始对话吧！有什么可以帮助您的？</p>
              <p style={{ fontSize: 12, color: '#ccc' }}>
                试试输入: "帮我找建筑工地用的安全帽和手套"
              </p>
            </div>
          ) : (
            <List
              dataSource={messages}
              renderItem={(message) => (
                <List.Item style={{
                  justifyContent: message.role === 'user' ? 'flex-end' : 'flex-start',
                  borderBottom: 'none',
                  padding: '8px 0'
                }}>
                  <div style={{ maxWidth: '85%', width: '100%' }}>
                    <Space align="start">
                      {message.role === 'assistant' && (
                        <Tag icon={<RobotOutlined />} color="blue" style={{ marginTop: 4 }}>AI</Tag>
                      )}
                      <div style={{ flex: 1 }}>
                        <Card
                          size="small"
                          styles={{ body: { padding: '8px 12px' } }}
                          style={{
                            backgroundColor: message.role === 'user' ? '#1890ff' : '#fafafa',
                            borderColor: message.role === 'user' ? '#1890ff' : '#e8e8e8'
                          }}
                        >
                          <div className={`chat-markdown ${message.role === 'user' ? 'chat-markdown--user' : 'chat-markdown--assistant'}`}>
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>
                              {message.content}
                            </ReactMarkdown>
                          </div>
                        </Card>

                        <Text type="secondary" style={{ fontSize: 11, display: 'block', marginTop: 3, marginLeft: 4 }}>
                          {message.timestamp.toLocaleTimeString()}
                        </Text>

                        {/* 推理过程 */}
                        {message.role === 'assistant' && message.reasoning && (
                          renderReasoning(message.reasoning, message.id)
                        )}

                        {/* 工具调用 */}
                        {message.role === 'assistant' && message.toolCalls && (
                          renderToolCalls(message.toolCalls, message.id)
                        )}
                      </div>
                      {message.role === 'user' && (
                        <Tag icon={<UserOutlined />} color="green" style={{ marginTop: 4 }}>用户</Tag>
                      )}
                    </Space>
                  </div>
                </List.Item>
              )}
            />
          )}
          {isLoading && (
            <div style={{ textAlign: 'center', padding: 20 }}>
              <Spin indicator={<LoadingOutlined style={{ fontSize: 22 }} spin />} />
              <Text type="secondary" style={{ marginLeft: 10 }}>
                AI 正在分析...
              </Text>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {error && (
          <Alert
            message="请求失败"
            description={error}
            type="error"
            showIcon
            closable
            onClose={() => setError(null)}
            style={{ marginBottom: 16 }}
          />
        )}

        <Space.Compact style={{ width: '100%' }}>
          <TextArea
            value={inputMessage}
            onChange={(e) => setInputMessage(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                handleSend()
              }
            }}
            placeholder="输入采购需求或问题，Enter 发送，Shift+Enter 换行..."
            autoSize={{ minRows: 1, maxRows: 4 }}
            disabled={isLoading}
            style={{ fontSize: 14 }}
          />
          <Button type="primary" onClick={handleSend} loading={isLoading} style={{ height: 'auto' }}>
            发送
          </Button>
        </Space.Compact>
      </Card>
    </div>
  )
}

export default AgentChatPage
