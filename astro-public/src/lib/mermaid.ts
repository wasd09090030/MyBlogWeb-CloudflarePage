import { createMermaidRenderer } from 'mermaid-isomorphic'

export type MermaidVariant = {
  light: string
  dark: string
}

export type MermaidRenderer = (sources: string[]) => Promise<Array<MermaidVariant | null>>

type ThemeTokens = Record<string, string>

const LIGHT_TOKENS: ThemeTokens = {
  '--bg-primary': '#fdf6f1',
  '--bg-secondary': '#f7e8e1',
  '--bg-tertiary': '#f0ddd6',
  '--bg-hover': '#fbeae7',
  '--text-primary': '#3d2f2b',
  '--text-secondary': '#8a7368',
  '--text-muted': '#c4a89b',
  '--accent-primary': '#e11d48',
  '--accent-warning': '#f59e0b',
  '--card-bg': '#ffffff',
  '--border-color': '#f2e4da',
  '--border-color-dark': '#d9b8a8'
}

const DARK_TOKENS: ThemeTokens = {
  '--bg-primary': '#241a17',
  '--bg-secondary': '#2e211d',
  '--bg-tertiary': '#2a1e1b',
  '--bg-hover': '#4a322b',
  '--text-primary': '#fdf5f1',
  '--text-secondary': '#e7d9d2',
  '--text-muted': '#b7a096',
  '--accent-primary': '#fb7185',
  '--accent-warning': '#fbbf24',
  '--card-bg': '#33241f',
  '--border-color': '#4a332b',
  '--border-color-dark': '#6b4c40'
}

const pick = (tokens: ThemeTokens, name: string, fallback?: string): string => {
  if (tokens[name]) return tokens[name]
  return fallback ? tokens[fallback] || '' : ''
}

const buildThemeVariables = (tokens: ThemeTokens) => ({
  primaryColor: pick(tokens, '--bg-tertiary', '--bg-secondary'),
  primaryTextColor: pick(tokens, '--text-primary'),
  primaryBorderColor: pick(tokens, '--accent-primary'),
  lineColor: pick(tokens, '--text-muted', '--text-secondary'),
  secondaryColor: pick(tokens, '--bg-secondary'),
  tertiaryColor: pick(tokens, '--bg-tertiary', '--bg-secondary'),
  background: pick(tokens, '--bg-primary'),
  mainBkg: pick(tokens, '--card-bg', '--bg-secondary'),
  secondBkg: pick(tokens, '--bg-secondary'),
  nodeBorder: pick(tokens, '--accent-primary'),
  clusterBkg: pick(tokens, '--bg-secondary'),
  clusterBorder: pick(tokens, '--border-color-dark', '--border-color'),
  titleColor: pick(tokens, '--text-primary'),
  edgeLabelBackground: pick(tokens, '--bg-primary'),
  textColor: pick(tokens, '--text-secondary', '--text-primary'),
  nodeTextColor: pick(tokens, '--text-primary'),
  actorTextColor: pick(tokens, '--text-primary'),
  actorBkg: pick(tokens, '--bg-tertiary', '--bg-secondary'),
  actorBorder: pick(tokens, '--accent-primary'),
  actorLineColor: pick(tokens, '--text-muted', '--text-secondary'),
  signalColor: pick(tokens, '--text-muted', '--text-secondary'),
  signalTextColor: pick(tokens, '--text-secondary', '--text-primary'),
  labelBoxBkgColor: pick(tokens, '--bg-secondary'),
  labelBoxBorderColor: pick(tokens, '--border-color-dark', '--border-color'),
  labelTextColor: pick(tokens, '--text-secondary', '--text-primary'),
  loopTextColor: pick(tokens, '--text-secondary', '--text-primary'),
  noteBkgColor: pick(tokens, '--bg-hover', '--bg-secondary'),
  noteBorderColor: pick(tokens, '--accent-warning', '--accent-primary'),
  noteTextColor: pick(tokens, '--text-primary'),
  activationBkgColor: pick(tokens, '--bg-tertiary', '--bg-secondary'),
  activationBorderColor: pick(tokens, '--accent-primary'),
  sequenceNumberColor: pick(tokens, '--text-primary')
})

const buildMermaidConfig = (tokens: ThemeTokens) => ({
  startOnLoad: false,
  theme: 'base' as const,
  securityLevel: 'loose' as const,
  fontFamily: 'Space Grotesk, "Noto Sans SC", ui-sans-serif, system-ui, sans-serif',
  themeVariables: buildThemeVariables(tokens),
  flowchart: {
    useMaxWidth: true,
    htmlLabels: true,
    curve: 'basis' as const
  },
  sequence: {
    useMaxWidth: true,
    wrap: true,
    mirrorActors: false
  },
  gantt: {
    useMaxWidth: true
  }
})

const renderMermaid = createMermaidRenderer()

export const renderMermaidVariants: MermaidRenderer = async (sources) => {
  const [lightResults, darkResults] = await Promise.all([
    renderMermaid(sources, {
      prefix: 'mermaid-light',
      mermaidConfig: buildMermaidConfig(LIGHT_TOKENS)
    }),
    renderMermaid(sources, {
      prefix: 'mermaid-dark',
      mermaidConfig: buildMermaidConfig(DARK_TOKENS)
    })
  ])

  return sources.map((_, index) => {
    const light = lightResults[index]
    const dark = darkResults[index]
    if (light?.status !== 'fulfilled' || dark?.status !== 'fulfilled') return null
    return { light: light.value.svg, dark: dark.value.svg }
  })
}
