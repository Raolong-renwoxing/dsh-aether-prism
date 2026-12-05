import deepseekSvg from '@lobehub/icons-static-svg/icons/deepseek-color.svg'
import zaiSvg from '@lobehub/icons-static-svg/icons/zai.svg'
import kimiSvg from '@lobehub/icons-static-svg/icons/kimi-color.svg'
import hunyuanSvg from '@lobehub/icons-static-svg/icons/hunyuan-color.svg'
import openrouterSvg from '@lobehub/icons-static-svg/icons/openrouter.svg'
import claudeSvg from '@lobehub/icons-static-svg/icons/claude-color.svg'
import geminiSvg from '@lobehub/icons-static-svg/icons/gemini-color.svg'
import openaiSvg from '@lobehub/icons-static-svg/icons/openai.svg'
import qwenSvg from '@lobehub/icons-static-svg/icons/qwen-color.svg'
import grokSvg from '@lobehub/icons-static-svg/icons/grok.svg'
import metaSvg from '@lobehub/icons-static-svg/icons/meta-color.svg'
import minimaxSvg from '@lobehub/icons-static-svg/icons/minimax-color.svg'
import doubaoSvg from '@lobehub/icons-static-svg/icons/doubao-color.svg'
import mistralSvg from '@lobehub/icons-static-svg/icons/mistral-color.svg'

export interface BrandVisual { readonly key: string; readonly accent: string; readonly svg: string }

const BRAND_TABLE: Record<string, BrandVisual> = {
  deepseek: { key: 'deepseek', accent: '#4d6bfe', svg: deepseekSvg.trim() },
  zai: { key: 'zai', accent: '#6366f1', svg: zaiSvg.trim() },
  kimi: { key: 'kimi', accent: '#1783ff', svg: kimiSvg.trim() },
  hunyuan: { key: 'hunyuan', accent: '#3b82f6', svg: hunyuanSvg.trim() },
  router: { key: 'router', accent: '#f59e0b', svg: openrouterSvg.trim() },
  claude: { key: 'claude', accent: '#d97757', svg: claudeSvg.trim() },
  gemini: { key: 'gemini', accent: '#4285f4', svg: geminiSvg.trim() },
  openai: { key: 'openai', accent: '#10a37f', svg: openaiSvg.trim() },
  qwen: { key: 'qwen', accent: '#615ced', svg: qwenSvg.trim() },
  grok: { key: 'grok', accent: '#94a3b8', svg: grokSvg.trim() },
  meta: { key: 'meta', accent: '#0081fb', svg: metaSvg.trim() },
  minimax: { key: 'minimax', accent: '#f43f5e', svg: minimaxSvg.trim() },
  doubao: { key: 'doubao', accent: '#38bdf8', svg: doubaoSvg.trim() },
  mistral: { key: 'mistral', accent: '#f97316', svg: mistralSvg.trim() },
}

const MATCHERS: ReadonlyArray<readonly [RegExp, keyof typeof BRAND_TABLE]> = [
  [/group\/|smart-split|orchestrator|openrouter/, 'router'],
  [/deepseek/, 'deepseek'],
  [/glm|zhipu|\bz\.?ai\b/, 'zai'],
  [/kimi|moonshot/, 'kimi'],
  [/hy4|hunyuan/, 'hunyuan'],
  [/claude|anthropic/, 'claude'],
  [/gemini|google/, 'gemini'],
  [/gpt|openai|\bo[134](-|\b)/, 'openai'],
  [/qwen|tongyi/, 'qwen'],
  [/grok|xai/, 'grok'],
  [/llama|meta/, 'meta'],
  [/minimax|abab/, 'minimax'],
  [/doubao|seed/, 'doubao'],
  [/mistral|codestral/, 'mistral'],
]

export function matchBrandVisual(id: string, name = '', provider = ''): BrandVisual {
  const h = `${id} ${name} ${provider}`.toLowerCase()
  for (const [re, key] of MATCHERS) {
    if (re.test(h)) return BRAND_TABLE[key]
  }
  return BRAND_TABLE.router
}
