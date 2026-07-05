import { theme } from 'antd'
import type { ThemeConfig } from 'antd'

// ─── Base tokens (shared across modes) ──────────────────────
const baseTokens: ThemeConfig['token'] = {
  colorPrimary: '#6366f1',
  colorInfo: '#6366f1',
  colorSuccess: '#10b981',
  colorWarning: '#f59e0b',
  colorError: '#ef4444',
  borderRadius: 8,
  borderRadiusLG: 12,
  borderRadiusSM: 6,
  fontFamily: `-apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Helvetica Neue', Helvetica, Arial, sans-serif`,
  fontSize: 14,
  lineHeight: 1.6,
  controlHeight: 36,
  controlHeightLG: 44,
}

// ─── Mode-specific tokens ───────────────────────────────────
const modeTokens: Record<'light' | 'dark', Partial<ThemeConfig['token']>> = {
  light: {
    colorPrimary: '#6366f1',
    colorPrimaryBg: '#eef2ff',
    colorPrimaryBgHover: '#e0e7ff',
    colorPrimaryBorder: '#c7d2fe',
    colorPrimaryHover: '#4f46e5',
    colorPrimaryActive: '#4338ca',
  },
  dark: {
    colorPrimary: '#818cf8',
    colorPrimaryBg: '#1e1b4b',
    colorPrimaryBgHover: '#312e81',
    colorPrimaryBorder: '#4338ca',
    colorPrimaryHover: '#a5b4fc',
    colorPrimaryActive: '#c7d2fe',
    colorBgContainer: '#1e293b',
    colorBgElevated: '#1e293b',
    colorBgLayout: '#0f172a',
    colorBorderSecondary: '#334155',
    colorText: '#e2e8f0',
    colorTextSecondary: '#94a3b8',
    colorTextTertiary: '#64748b',
    colorBorder: '#475569',
  },
}

// ─── Component-level token overrides ────────────────────────
const componentOverrides: ThemeConfig['components'] = {
  Card: {
    borderRadiusLG: 12,
    paddingLG: 24,
  },
  Button: {
    borderRadius: 8,
    controlHeight: 36,
    controlHeightLG: 44,
  },
  Tag: {
    borderRadiusSM: 6,
  },
  Input: {
    borderRadius: 8,
  },
  Table: {
    borderRadius: 8,
  },
}

export const getThemeConfig = (mode: 'light' | 'dark'): ThemeConfig => ({
  algorithm: mode === 'dark' ? theme.darkAlgorithm : theme.defaultAlgorithm,
  token: {
    ...baseTokens,
    ...modeTokens[mode],
  },
  components: componentOverrides,
})
