/**
 * Represents a payload for interacting with the VibeAI API.
 *
 * This class provides a fluent interface for constructing API request payloads,
 * including messages (system, user, assistant) and various options like
 * temperature, streaming, response format, etc.
 *
 * Note: If `stream` is set to `true`, the `include_usage` option will be
 * automatically enabled by the API to provide token usage statistics in the
 * streaming response.
 */
export class VibeAIPayload {
  public messages: VibeAIMessageParam[];
  public options: VibeAIPayloadOptions;

  constructor(init?: Partial<VibeAIPayload>) {
    this.messages = init?.messages ?? [];
    this.options = init?.options ?? {};
  }

  // meta

  public into(): object {
    const { otherSettings, ...restOptions } = this.options;
    return {
      messages: this.messages,
      ...restOptions,
      ...otherSettings,
    };
  }

  public static fromJSON(json: string): VibeAIPayload {
    const parsed = JSON.parse(json);
    return new VibeAIPayload(parsed);
  }

  public toJSON(): string {
    return JSON.stringify({
      messages: this.messages,
      options: this.options,
    });
  }

  public copy(): VibeAIPayload {
    return VibeAIPayload.fromJSON(this.toJSON());
  }

  // messages

  public addMessages(...messages: VibeAIMessageParam[]) {
    this.messages.push(...messages);
  }

  public system(message: MessageParamContent["content"]) {
    this.addMessages({
      role: "system",
      content: message,
    });
  }

  public user(message: VibeAIMessageParamUser["content"]) {
    this.addMessages({
      role: "user",
      content: message,
    });
  }

  public assistant(message: MessageParamAssistant["content"]) {
    this.addMessages({
      role: "assistant",
      content: message,
    });
  }

  // options

  public setOptions(options: Partial<VibeAIPayloadOptions>) {
    this.options = { ...this.options, ...options };
  }

  public stream(enable?: boolean) {
    this.setOptions({ stream: enable ?? true });
  }

  public temp(temperature: number) {
    this.setOptions({ temperature });
  }

  /**
   * Configures the response format to be JSON.
   *
   * If a `schema` is provided, the response will be constrained to the given JSON schema.
   *
   * @param schema - An optional JSON schema object to constrain the response. Some models **may be incompatible with** this option.
   */
  public json(schema?: any) {
    const response_format = schema
      ? { type: "json_schema" as const, json_schema: schema }
      : { type: "json_object" as const };
    this.setOptions({ response_format });
  }

  public reasoningEffort(effort: "low" | "medium" | "high") {
    this.setOptions({ reasoning_effort: effort });
  }

  /**
   * Sets the maximum number of tokens to generate in the completion.
   *
   * @param max_completion_tokens - The maximum number of tokens to generate.
   */
  public maxTokens(max_completion_tokens: number) {
    this.setOptions({ max_completion_tokens });
  }
}

export type VibeAIMessageParam =
  | VibeAIMessageParamUser
  | MessageParamAssistant
  | MessageParamContent;

export interface VibeAIPayloadOptions {
  // Critical
  stream?: boolean;

  // The Essentials
  temperature?: number;
  max_completion_tokens?: number;
  response_format?:
    | { type: "text" }
    | { type: "json_object" }
    | { type: "json_schema"; json_schema: any };

  // Advanced Options
  top_p?: number;
  presence_penalty?: number;
  frequency_penalty?: number;

  // Reasoning Meta
  reasoning_effort?: "low" | "medium" | "high";

  // Logic Control
  stop?: string | string[];
  seed?: number;

  // Model-specific
  /**
   * Enables thinking for models that support it (**mix‑thinking models only**).
   */
  enable_thinking?: boolean;

  /**
   * The maximum number of thinking tokens the model can use for reasoning.
   *
   * **Only applicable when** `enable_thinking` is true for mix‑thinking models or calling a thinking model and the provider supports it.
   */
  thinking_budget?: number;

  // Search
  /**
   * Enables web search for models that support it.
   */
  enable_search?: boolean;

  /**
   * Options to configure web search behavior.
   */
  search_options?: object;

  // Other Settings
  /**
   * A catch-all for other provider-specific or experimental settings.
   */
  otherSettings?: object;
}

export interface VibeAIMessageParamUser {
  role: RoleUser;
  content: string | Array<TextContent | ImageContent>;
}

export interface MessageParamAssistant {
  role: RoleAssistant;
  content: string | Array<TextContent | ImageContent>;
}

export interface MessageParamContent {
  role: RoleContent;
  content: string | TextContent;
}

export interface TextContent {
  type: "text";
  text: string;
}

export interface ImageContent {
  type: "image";
  url: string;
}

export type RoleUser = "user";
export type RoleAssistant = "assistant";
export type RoleContent = "system";
