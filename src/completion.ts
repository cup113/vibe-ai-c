import { EventListener } from "./event-listener.js";

/**
 * Main class for handling AI completions with support for streaming and non-streaming responses.
 * Provides a chainable API for configuration and callbacks.
 */
export class VibeAICompletion {
  public stream: boolean;
  public result: VibeAICompletionResult;
  public handle: VibeAICompletionHandle;
  public options: VibeAICompletionOptions;
  public eventListener: EventListener<VibeAICompletionCallbacks>;

  constructor(init: {
    handle: VibeAICompletionHandle;
    meta: VibeAICompletionMeta;
    stream?: boolean;
  }) {
    this.stream = init.stream ?? false;
    this.handle = init.handle;
    this.options = { throttle: 0 };
    this.result = new VibeAICompletionResult({ meta: init.meta });
    this.eventListener = new EventListener();
  }

  // --- Chainable API ---

  /**
   * Sets the throttle duration for callback notifications.
   * @param ms - Throttle duration in milliseconds.
   * @returns The instance for chaining.
   */
  public throttle(ms: number): this {
    this.options.throttle = ms;
    return this;
  }

  /**
   * Registers a callback for a specific event type.
   * @param event - The event type to listen for.
   * @param fn - The callback function.
   * @returns The instance for chaining.
   */
  public on<K extends keyof VibeAICompletionCallbacks>(
    event: K,
    fn: VibeAICompletionCallbacks[K],
  ): this {
    this.eventListener.on(event, fn);
    return this;
  }

  /**
   * Aborts the ongoing completion request.
   */
  public abort(): void {
    this.handle.abortController.abort();
    this.eventListener.emit("abort", undefined);
  }

  // --- Execution ---

  /**
   * Executes the completion request, either streaming or non-streaming.
   * @returns A promise resolving to the completion result.
   */
  public async run(): Promise<VibeAICompletionResult> {
    try {
      const result = await (this.stream
        ? this.runStreaming()
        : this.runNonStreaming());
      this.eventListener.emit("complete", result);
      return result;
    } catch (error) {
      this.eventListener.emit(
        "error",
        error instanceof Error ? error : new Error(String(error)),
      );
      throw error;
    }
  }

  private async runStreaming(): Promise<VibeAICompletionResult> {
    const response = await this.handle.fetchHandle;
    if (!response.ok || !response.body)
      throw new Error(`Stream Error: ${response.status}`);

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let thoughtStartTime: number | null = null;
    let lastNotify = 0;

    // Helper to fire callbacks with throttling
    const notify = (
      type: "thought" | "completion",
      total: string,
      delta: string,
      force = false,
    ) => {
      const now = Date.now();
      if (force || now - lastNotify >= this.options.throttle) {
        this.eventListener.emit(type, { total, delta });
        lastNotify = now;
      }
    };

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || ""; // Keep the incomplete line in buffer

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith("data: ")) continue;

          const data = trimmed.slice(6);
          if (data === "[DONE]") continue;

          try {
            const parsed = JSON.parse(data);
            const delta = parsed.choices?.[0]?.delta;
            if (!delta) continue;

            // 1. Handle Thought
            if (delta.reasoning_content) {
              if (thoughtStartTime === null) thoughtStartTime = Date.now();
              this.result.thought += delta.reasoning_content;
              notify("thought", this.result.thought, delta.reasoning_content);
            }

            // 2. Handle Completion (and transition from thought)
            if (delta.content) {
              if (thoughtStartTime !== null) {
                const duration = Date.now() - thoughtStartTime;
                this.result.stats.duration.thought = duration;
                thoughtStartTime = null; // Reset so it only fires once
              }
              this.result.completion += delta.content;
              notify("completion", this.result.completion, delta.content);
            }

            // 3. Stats
            if (parsed.usage) {
              this.result.stats.tokens.input = parsed.usage.prompt_tokens;
              this.result.stats.tokens.output = parsed.usage.completion_tokens;
            }
          } catch (e) {
            // Silently ignore partial JSON or parse errors in stream
          }
        }
      }
    } finally {
      // Final flush to ensure UI is caught up
      notify("thought", this.result.thought, "", true);
      notify("completion", this.result.completion, "", true);
      reader.releaseLock();
    }

    this.result.stats.duration.total =
      Date.now() - this.result.meta.timeCreated;
    return this.result;
  }

  private async runNonStreaming(): Promise<VibeAICompletionResult> {
    const response = await this.handle.fetchHandle;
    if (!response.ok) throw new Error(`Fetch Error: ${response.status}`);

    const data = await response.json();
    this.result.thought = data.choices?.[0]?.message?.reasoning_content || "";
    this.result.completion = data.choices?.[0]?.message?.content || "";

    // Immediate trigger for non-streaming
    if (this.result.thought) {
      this.eventListener.emit("thought", {
        delta: this.result.thought,
        total: this.result.thought,
      });
    }
    if (this.result.completion) {
      this.eventListener.emit("completion", {
        delta: this.result.completion,
        total: this.result.completion,
      });
    }

    this.result.stats.duration.total =
      Date.now() - this.result.meta.timeCreated;
    return this.result;
  }
}

/**
 * Represents the result of an AI completion, including thought, content, and statistics.
 */
export class VibeAICompletionResult {
  public meta: VibeAICompletionMeta;
  public stats: VibeAICompletionResultStats;
  public thought: string;
  public completion: string;

  constructor(
    init: Partial<VibeAICompletionResult> & { meta: VibeAICompletionMeta },
  ) {
    this.meta = init.meta;
    this.stats = init.stats ?? { duration: {}, tokens: {} };
    this.thought = init.thought ?? "";
    this.completion = init.completion ?? "";
  }
}

/** All in seconds (`s`). */
export interface VibeAICompletionResultStatsDuration {
  firstToken?: number;
  thought?: number;
  completion?: number;
  total?: number;
}

export interface VibeAICompletionResultStatsTokens {
  input?: number;
  output?: number;
}

/**
 * Statistics for the completion result, including timing and token usage.
 */
export interface VibeAICompletionResultStats {
  /** Milliseconds */
  duration: VibeAICompletionResultStatsDuration;
  tokens: VibeAICompletionResultStatsTokens;
}

/**
 * Metadata about the completion request.
 */
export interface VibeAICompletionMeta {
  provider: string;
  model: string;
  /** timestamp */
  timeCreated: number;
}

/**
 * Handle for managing an ongoing completion request, including abort control.
 */
export interface VibeAICompletionHandle {
  abortController: AbortController;
  fetchHandle: Promise<Response>;
}

/**
 * Options for configuring the completion behavior.
 */
export interface VibeAICompletionOptions {
  /** Milliseconds */
  throttle: number;
}

/**
 * Callbacks for receiving updates during streaming completions.
 */
export type VibeAICompletionCallbacks = {
  /**
   * Callback triggered when thought content is received during streaming.
   * Provides both the accumulated thought content and the latest delta.
   */
  thought: (data: { total: string; delta: string }) => any;
  /**
   * Callback triggered when main content is received during streaming.
   * Provides both the accumulated content and the latest delta.
   */
  completion: (data: { total: string; delta: string }) => any;
  /**
   * Callback triggered when the completion finishes successfully.
   * Provides the final completion result.
   */
  complete: (data: VibeAICompletionResult) => any;
  /**
   * Callback triggered when an error occurs during the completion.
   * Provides the error that was thrown.
   */
  error: (data: Error) => any;
  /**
   * Callback triggered when the completion is aborted.
   * Provides no data (undefined).
   */
  abort: (data: undefined) => any;
};
