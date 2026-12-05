export interface EffortTierSpec {
  readonly idx: number; readonly key: 'low' | 'medium' | 'high' | 'max'; readonly name: string; readonly short: string
  readonly sub: string; readonly snap: number; readonly latency: string; readonly tokens: string; readonly cost: string
  readonly hex: string; readonly pairHex: string
  readonly cTop: readonly [number, number, number]; readonly cMid: readonly [number, number, number]; readonly cBot: readonly [number, number, number]
}

export const EFFORT_TIERS: readonly EffortTierSpec[] = Object.freeze([
  { idx: 0, key: 'low', name: 'Low 极速', short: '极速', sub: '毫秒直觉响应 · 轻量问答与补全', snap: 0.22, latency: '~0.4s', tokens: '1k tok', cost: '1x', hex: '#38bdf8', pairHex: '#0284c7', cTop: [125, 211, 252], cMid: [56, 189, 248], cBot: [2, 132, 199] },
  { idx: 1, key: 'medium', name: 'Balanced 均衡', short: '均衡', sub: '隐式思维链 · 日常编码与重构', snap: 0.48, latency: '~1.5s', tokens: '4k tok', cost: '2.5x', hex: '#34d399', pairHex: '#38bdf8', cTop: [110, 231, 183], cMid: [52, 211, 153], cBot: [5, 150, 105] },
  { idx: 2, key: 'high', name: 'High 深度', short: '深度', sub: '多步推演与自我纠错 · 复杂架构分析', snap: 0.74, latency: '~5.8s', tokens: '16k tok', cost: '6x', hex: '#a78bfa', pairHex: '#38bdf8', cTop: [216, 180, 254], cMid: [167, 139, 250], cBot: [109, 40, 217] },
  { idx: 3, key: 'max', name: 'Max 极限', short: '极限', sub: '多路径并行穷举验证 · 极限算力超频', snap: 0.96, latency: '~16s', tokens: '64k tok', cost: '15x', hex: '#fb7185', pairHex: '#f59e0b', cTop: [253, 186, 116], cMid: [251, 113, 133], cBot: [190, 18, 60] },
])

export type ModelAccent = 'cobalt' | 'iris' | 'amber' | 'emerald' | 'coral'
export interface DiscoveredModel { provider: string; providerDisplay: string; id: string; name: string; symbol: string; family: string; contextWindow: number; maxTokens: number; efforts: string[]; isRouter: boolean; accent: ModelAccent }
export interface QuotaPoolItem { name: string; icon: string; remainPct: number; resetLabel: string; gradient: [string, string] }
export interface TelemetrySnapshot {
  verified: boolean; activeProvider: string; activeModelId: string; activeModelRoute: string; contextWindow: number; usedTokens: number
  slices: { system: number; conversation: number; tools: number }; ttftSec: number; tps: number; cacheHitPct: number
  estimatedCostUsd: number; mainAgentPct: number; subagentPct: number; cacheSizeMb: number; sessionCount: number; pools: QuotaPoolItem[]; updatedAt: number
}
export interface ProjectPartition { id: string; name: string; collapsed: boolean; projectKeys: string[] }
export interface PartitionStore { version: 1; partitions: ProjectPartition[] }

export const DEFAULT_PARTITIONS: PartitionStore = {
  version: 1,
  partitions: [
    { id: 'core', name: '核心工程', collapsed: false, projectKeys: [] },
    { id: 'lab', name: 'AI 实验', collapsed: false, projectKeys: [] },
    { id: 'archive', name: '日常归档', collapsed: true, projectKeys: [] },
  ],
}

export const FALLBACK_MODELS: readonly DiscoveredModel[] = Object.freeze([
  { provider: 'default', providerDisplay: 'Default', id: 'deepseek/deepseek-reasoner', name: 'DeepSeek-Reasoner', symbol: 'Ds', family: 'DeepSeek', contextWindow: 1_000_000, maxTokens: 64_000, efforts: ['low', 'high', 'xhigh', 'max'], isRouter: false, accent: 'cobalt' },
  { provider: 'default', providerDisplay: 'Default', id: 'zhipu/glm-5', name: 'GLM-5', symbol: 'Gl', family: 'Zhipu', contextWindow: 1_000_000, maxTokens: 32_768, efforts: ['low', 'high', 'max'], isRouter: false, accent: 'iris' },
  { provider: 'default', providerDisplay: 'Default', id: 'moonshot/kimi-pro', name: 'Kimi-Pro', symbol: 'Km', family: 'Moonshot', contextWindow: 1_000_000, maxTokens: 32_000, efforts: ['low', 'high', 'max'], isRouter: false, accent: 'emerald' },
  { provider: 'default', providerDisplay: 'Default', id: 'group/smart-split', name: 'Smart-Split 路由', symbol: 'Or', family: 'Router', contextWindow: 1_000_000, maxTokens: 131_072, efforts: ['low', 'high', 'max'], isRouter: true, accent: 'amber' },
])

const FAMILY_RULES: ReadonlyArray<readonly [RegExp, string, string, ModelAccent, boolean]> = [
  [/group\/|smart-split|orchestrator/, 'Router', 'Or', 'amber', true],
  [/deepseek/, 'DeepSeek', 'Ds', 'cobalt', false],
  [/glm.*flash|flash.*glm/, 'Zhipu', 'Gf', 'iris', false],
  [/glm/, 'Zhipu', 'Gl', 'iris', false],
  [/kimi/, 'Moonshot', 'Km', 'emerald', false],
  [/claude/, 'Anthropic', 'Cl', 'coral', false],
  [/gemini/, 'Google', 'Ge', 'cobalt', false],
  [/hy4|hunyuan/, 'Hunyuan', 'Hy', 'coral', false],
]

export function inferModelMeta(id: string, name: string): { family: string; symbol: string; accent: ModelAccent; isRouter: boolean } {
  const hay = `${id} ${name}`.toLowerCase()
  for (const [re, family, symbol, accent, isRouter] of FAMILY_RULES) if (re.test(hay)) return { family, symbol, accent, isRouter }
  const clean = id.replace(/[^a-zA-Z]/g, '')
  return { family: 'Custom', symbol: clean ? clean[0].toUpperCase() + (clean[1]?.toLowerCase() || 'x') : 'Ai', accent: 'cobalt', isRouter: false }
}
