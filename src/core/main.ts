import { VibeAIModel } from './model.js'
import { VibeAIPayload } from './payload.js'
import { VibeAICompletion } from './completion.js'
import { VibeAIBatch } from './batch.js'
import { VibeAIProvider } from './provider.js'
import { VibeAIStore } from './store.js'

/**
 * Main VibeAI Orchestrator
 */
class VibeAI {
  private store: VibeAIStore
  private providers: VibeAIProvider[] = []
  private modelBindings: Map<HTMLElement, { model: VibeAIModel; providerId: string }> = new Map()

  constructor() {
    this.store = new VibeAIStore()
    this.providers = this.store.providers // Load initial state
  }

  /**
   * Bind a <select> or element to a model instance.
   */
  public bind(
    selector: string | HTMLElement,
    options?: { providerId?: string; modelCode?: string },
  ): VibeAIModel {
    const element =
      typeof selector === 'string' ? (document.querySelector(selector) as HTMLElement) : selector

    if (!element) throw new Error(`Target ${selector} not found.`)

    // Determine Provider
    const provider = options?.providerId
      ? this.providers.find((p) => p.meta.id === options.providerId)
      : this.providers[0]

    if (!provider) {
      console.warn('VibeAI: Binding called but no providers configured.')
    }

    const model = new VibeAIModel(
      {
        id: provider?.meta.id || 'default',
        baseUrl: provider?.meta.baseUrl || '',
        apiKey: provider?.meta.apiKey || '',
      },
      options?.modelCode || provider?.models[0]?.code || '',
    )

    this.modelBindings.set(element, {
      model,
      providerId: provider?.meta.id || '',
    })
    this.setupElement(element, model)

    return model
  }

  private setupElement(el: HTMLElement, model: VibeAIModel) {
    if (el instanceof HTMLSelectElement) {
      el.addEventListener('change', () => model.setModel(el.value))
      this.updateSelectOptions(el)
    }
  }

  public refreshModelSelectors() {
    for (const [el, binding] of this.modelBindings) {
      const provider = this.providers.find((p) => p.meta.id === binding.providerId)
      if (provider && el instanceof HTMLSelectElement) {
        this.updateSelectOptions(el)
      }
    }
  }

  private updateSelectOptions(select: HTMLSelectElement) {
    const binding = this.modelBindings.get(select)
    if (!binding) return

    select.innerHTML = ''
    this.providers.forEach((provider) => {
      const optgroup = document.createElement('optgroup')
      optgroup.label = provider.meta.name
      provider.models
        .filter((m) => m.selected !== false)
        .forEach((m) => {
          const opt = document.createElement('option')
          opt.value = m.code
          opt.textContent = m.code
          opt.selected = m.code === binding.model.modelCode
          optgroup.appendChild(opt)
        })
      select.appendChild(optgroup)
    })
  }
}

// 导出所有主要类
export { VibeAI }
export type { VibeAIModel }
export type { VibeAIPayload }
export type { VibeAICompletion }
export type { VibeAIBatch }
export type { VibeAIProvider }
export type { VibeAIStore }

// 导出类型
export type { VibeAIModelProvider, VibeAIModelCallbacks } from './model.js'
export type {
  VibeAIPayloadOptions,
  VibeAIMessageParam as MessageParam,
  VibeAIMessageParamUser as VibeAIMessageParamUser,
  MessageParamAssistant as VibeAIMessageParamAssistant,
  MessageParamContent as VibeAIMessageParamContent,
} from './payload.js'
export type {
  VibeAICompletionResult,
  VibeAICompletionResultStats,
  VibeAICompletionMeta,
  VibeAICompletionHandle,
  VibeAICompletionOptions,
  VibeAICompletionCallbacks,
} from './completion.js'
export type { VibeAIBatchOptions, VibeAIBatchListener, VibeAIBatchExecutor } from './batch.js'
export type {
  ProviderMeta as VibeAIProviderMeta,
  ModelDefinition as VibeAIModelDefinition,
  ModelCapability as VibeAIModelCapability,
} from './provider.js'
export type { VibeAIPreferences, VibeAIStatistics, VibeAIPreset } from './store.js'

export default VibeAI
