/**
 * VibeAIProvider is a class that handles interactions with an AI provider's API.
 * It supports fetching available models, checking model health, and managing a local list of model definitions.
 */
export class VibeAIProvider {
  public models: ModelDefinition[] = [];
  public baseUrl: string;
  public meta: ProviderMeta;

  constructor(meta: ProviderMeta) {
    this.baseUrl = meta.baseUrl.replace(/\/+$/, "");
    this.meta = meta;
  }

  static fromJSON(data: any): VibeAIProvider {
    const json = typeof data === "string" ? JSON.parse(data) : data;
    const instance = new VibeAIProvider(json.meta);
    instance.models = json.models || [];
    return instance;
  }

  toJSON() {
    return { meta: this.meta, models: this.models };
  }

  private async api(
    path: string,
    options: RequestInit & { timeout?: number } = {},
  ) {
    const { timeout = 15000, ...fetchOptions } = options;
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), timeout);

    try {
      const response = await fetch(`${this.baseUrl}${path}`, {
        ...fetchOptions,
        headers: {
          Authorization: `Bearer ${this.meta.apiKey}`,
          "Content-Type": "application/json",
          ...fetchOptions.headers,
        },
        signal: controller.signal,
      });

      if (!response.ok) throw new Error(`API_ERROR: ${response.status}`);
      return await response.json();
    } finally {
      clearTimeout(id);
    }
  }

  /**
   * Fetches models and merges with existing local state to preserve health status.
   */
  public async requestModels(retryV1 = true): Promise<ModelDefinition[]> {
    try {
      const data = await this.api("/models");
      const fetched: ModelDefinition[] = (data.data || []).map((m: any) => ({
        code: m.id,
        health: undefined,
        capabilities: [],
      }));

      // Merge: Update existing models (preserving health) or add new ones
      this.models = fetched.map((newModel) => {
        const existing = this.models.find((m) => m.code === newModel.code);
        return existing ? { ...newModel, health: existing.health } : newModel;
      });

      return this.models;
    } catch (err) {
      // Auto-discovery of /v1 if the base URL was too shallow
      if (retryV1 && !this.baseUrl.endsWith("/v1")) {
        this.baseUrl += "/v1";
        return this.requestModels(false);
      }
      throw err;
    }
  }

  /**
   * Fast health check (1 token). Updates the local model state automatically.
   */
  public async checkModel(code: string, timeout = 10000): Promise<boolean> {
    try {
      const data = await this.api("/chat/completions", {
        method: "POST",
        timeout,
        body: JSON.stringify({
          model: code,
          messages: [{ role: "user", content: "Reply with one digit: 3+4=" }],
          max_tokens: 1,
          temperature: 0,
        }),
      });

      const result = data.choices?.[0]?.message?.content?.trim();
      const isHealthy = result === "7";

      // Update local state
      const model = this.models.find((m) => m.code === code);
      if (model) model.health = isHealthy;

      return isHealthy;
    } catch {
      const model = this.models.find((m) => m.code === code);
      if (model) model.health = false;
      return false;
    }
  }

  addModel(model: ModelDefinition) {
    this.deleteModel(model.code);
    this.models.push(model);
  }

  deleteModel(code: string) {
    this.models = this.models.filter((m) => m.code !== code);
  }
}

/**
 * Represents a capability that a model may support.
 * - "reasoning": The model can perform reasoning tasks.
 * - "image-input": The model can accept images as input.
 * - "image-output": The model can generate images as output.
 * - "tool-use": The model can use tools.
 */
export type ModelCapability =
  | "reasoning"
  | "image-input"
  | "image-output"
  | "tool-use";

/**
 * Defines a model available from a provider.
 */
export interface ModelDefinition {
  /** Unique identifier for the model. */
  code: string;
  /** Health status: true for healthy, false for unhealthy, undefined if not checked. */
  health?: boolean;
  selected?: boolean;
  /** Capabilities supported by the model (currently **not in use**). */
  capabilities: ModelCapability[];
}

/**
 * Metadata for an AI provider.
 */
export interface ProviderMeta {
  /** Unique identifier for the provider. */
  id: string;
  /** Display name of the provider. */
  name: string;
  /** Optional description of the provider. */
  description?: string;
  /** Base URL for the provider's API. */
  baseUrl: string;
  /** API key for authentication. */
  apiKey: string;
}
