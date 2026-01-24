import { VibeAIModel, type VibeAIModelProvider } from "./model.js";
import { VibeAIPayload } from "./payload.js";
import { VibeAIMainUI, type VibeAIUI } from "./ui.js";
import { VibeAICompletion } from "./completion.js";
import { VibeAIBatch } from "./batch.js";
import { VibeAIProvider, type ProviderMeta } from "./provider.js";
import { VibeAIStore } from "./store.js";

/**
 * Main VibeAI class.
 * This is the Linus way - simple, direct, no nonsense.
 */
class VibeAI {
  private ui: VibeAIUI;
  private payloadInstance: VibeAIPayload | null = null;
  private modelBindings: Map<HTMLElement, VibeAIModel> = new Map();
  private providers: VibeAIProvider[] = [];
  private store: VibeAIStore;

  constructor() {
    this.ui = new VibeAIMainUI();
    this.store = new VibeAIStore();
  }

  public init(elModal?: HTMLElement, ui?: VibeAIUI) {
    this.ui = ui ?? new VibeAIMainUI();
    this.ui.initialize(elModal);

    // Load providers from store
    this.providers = this.store.providers;
    if (this.providers.length > 0) {
      this.ui.renderProviders(this.providers);
    }
  }

  public payload(): VibeAIPayload {
    if (!this.payloadInstance) {
      this.payloadInstance = new VibeAIPayload();
    }
    return this.payloadInstance;
  }

  /**
   * Bind a model selector to a DOM element.
   * This actually works, unlike the previous garbage implementation.
   */
  public bind(
    selector: string | HTMLElement,
    options?: {
      providerId?: string;
      modelCode?: string;
      autoCreate?: boolean;
    },
  ): VibeAIModel {
    // Find or create the element
    let element: HTMLElement;

    if (typeof selector === "string") {
      const found = document.querySelector(selector);
      if (!found) {
        if (options?.autoCreate) {
          element = this.createModelSelectorElement(selector);
        } else {
          throw new Error(`Element not found: ${selector}`);
        }
      } else {
        if (!(found instanceof HTMLElement)) {
          throw new Error(
            `Selector ${selector} does not point to an HTMLElement`,
          );
        }
        element = found;
      }
    } else {
      element = selector;
    }

    // Check if already bound
    const existing = this.modelBindings.get(element);
    if (existing) {
      return existing;
    }

    // Find or create provider
    let provider: VibeAIModelProvider;
    if (options?.providerId) {
      const foundProvider = this.providers.find(
        (p) => p.meta.id === options.providerId,
      );
      if (!foundProvider) {
        throw new Error(`Provider not found: ${options.providerId}`);
      }
      provider = {
        id: foundProvider.meta.id,
        baseUrl: foundProvider.baseUrl,
        apiKey: foundProvider.meta.apiKey,
      };
    } else if (this.providers.length > 0) {
      // Use first provider as default
      const firstProvider = this.providers[0];
      provider = {
        id: firstProvider.meta.id,
        baseUrl: firstProvider.baseUrl,
        apiKey: firstProvider.meta.apiKey,
      };
    } else {
      // Create a dummy provider - user will need to configure it
      provider = {
        id: "default",
        baseUrl: "",
        apiKey: "",
      };
    }

    // Create model
    const modelCode = options?.modelCode || "";
    const model = new VibeAIModel(provider, modelCode);

    // Setup the element
    this.setupModelSelector(element, model, provider.id);

    // Store binding
    this.modelBindings.set(element, model);

    // Listen for model changes
    element.addEventListener("change", () => {
      const select = element as HTMLSelectElement;
      model.setModel(select.value);
    });

    return model;
  }

  /**
   * Add a provider to the system.
   * Simple and direct.
   */
  public addProvider(meta: ProviderMeta): VibeAIProvider {
    const provider = new VibeAIProvider(meta);
    this.providers.push(provider);
    this.store.addProvider(provider);
    this.ui.addProvider(provider);
    return provider;
  }

  /**
   * Get all providers.
   */
  public getProviders(): VibeAIProvider[] {
    return [...this.providers];
  }

  /**
   * Remove a provider.
   */
  public removeProvider(id: string): boolean {
    const index = this.providers.findIndex((p) => p.meta.id === id);
    if (index === -1) return false;

    this.providers.splice(index, 1);
    this.store.removeProvider(id);
    this.ui.deleteProvider(id);
    return true;
  }

  /**
   * Create a model selector element if it doesn't exist.
   */
  private createModelSelectorElement(selector: string): HTMLElement {
    const element = document.createElement("select");
    element.className = "vibeai-model-selector";

    const container = document.createElement("div");
    container.appendChild(element);

    // Try to find where to insert it
    const target = document.querySelector(selector);
    if (target && target.parentNode) {
      target.parentNode.insertBefore(container, target.nextSibling);
    } else {
      document.body.appendChild(container);
    }

    return element;
  }

  /**
   * Setup a model selector element with options.
   */
  private setupModelSelector(
    element: HTMLElement,
    model: VibeAIModel,
    providerId: string,
  ): void {
    // Make it a select element if it isn't already
    if (element.tagName !== "SELECT") {
      const select = document.createElement("select");
      select.className = "vibeai-model-selector";
      select.innerHTML = element.innerHTML;
      element.parentNode?.replaceChild(select, element);
      this.modelBindings.delete(element);
      this.modelBindings.set(select, model);
      element = select;
    }

    const select = element as HTMLSelectElement;
    select.className = "vibeai-model-selector";

    // Clear existing options
    select.innerHTML = "";

    // Add placeholder
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Select a model...";
    placeholder.disabled = true;
    placeholder.selected = true;
    select.appendChild(placeholder);

    // Find provider and add its models
    const provider = this.providers.find((p) => p.meta.id === providerId);
    if (provider) {
      provider.models.forEach((modelDef) => {
        const option = document.createElement("option");
        option.value = modelDef.code;
        option.textContent = modelDef.code;
        option.className = "vibeai-model-option";
        if (modelDef.health === false) {
          option.disabled = true;
          option.textContent += " (unavailable)";
        }
        select.appendChild(option);
      });
    }

    // Set current value if model has one
    if (model.modelCode) {
      select.value = model.modelCode;
    }
  }

  /**
   * Update model options when providers change.
   * This keeps everything in sync - no magic, just simple updates.
   */
  public refreshModelSelectors(): void {
    for (const [element, model] of this.modelBindings) {
      // Find which provider this model belongs to
      const provider = this.providers.find(
        (p) => p.meta.id === model.provider.id,
      );

      if (provider) {
        this.setupModelSelector(element, model, provider.meta.id);
      }
    }
  }
}

// 导出所有主要类
export { VibeAI };
export type { VibeAIModel };
export type { VibeAIPayload };
export type { VibeAICompletion };
export type { VibeAIBatch };
export type { VibeAIProvider };
export type { VibeAIStore };
export type { VibeAIMainUI, VibeAIUI };

// 导出类型
export type { VibeAIModelProvider, VibeAIModelCallbacks } from "./model.js";
export type {
  VibeAIPayloadOptions,
  VibeAIMessageParam as MessageParam,
  VibeAIMessageParamUser as VibeAIMessageParamUser,
  MessageParamAssistant as VibeAIMessageParamAssistant,
  MessageParamContent as VibeAIMessageParamContent,
} from "./payload.js";
export type {
  VibeAICompletionResult,
  VibeAICompletionResultStats,
  VibeAICompletionMeta,
  VibeAICompletionHandle,
  VibeAICompletionOptions,
  VibeAICompletionCallbacks,
} from "./completion.js";
export type {
  VibeAIBatchOptions,
  VibeAIBatchListener,
  VibeAIBatchExecutor,
} from "./batch.js";
export type {
  ProviderMeta as VibeAIProviderMeta,
  ModelDefinition as VibeAIModelDefinition,
  ModelCapability as VibeAIModelCapability,
} from "./provider.js";
export type {
  VibeAIPreferences,
  VibeAIStatistics,
  VibeAIPreset,
} from "./store.js";
export type { VibeAIUICallbacks } from "./ui.js";

export default VibeAI;
