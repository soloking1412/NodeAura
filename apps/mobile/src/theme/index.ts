export const colors = {
  bg: '#09090b',
  surface: '#111118',
  surfaceHigh: '#1a1a2e',
  border: '#1e1e2e',
  borderLight: '#2a2a3e',

  primary: '#6366f1',
  primaryDark: '#4f46e5',
  primaryLight: '#818cf8',
  secondary: '#8b5cf6',

  success: '#10b981',
  successDim: '#064e3b',
  warning: '#f59e0b',
  error: '#ef4444',

  text: '#f8fafc',
  textMuted: '#94a3b8',
  textDim: '#475569',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 9999,
} as const;

export const font = {
  regular: '400',
  medium: '500',
  semiBold: '600',
  bold: '700',
  extraBold: '800',
} as const;
