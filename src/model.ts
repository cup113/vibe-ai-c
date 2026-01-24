import type { VibeAIPayload } from "./payload.js";
import { EventListener } from "./event-listener.js";
import { VibeAICompletion } from "./completion.js";
import { VibeAIBatch } from "./batch.js";

/**
 * Represents a specific AI model from a provider that can be used for chat completions.
 * Handles communication with the provider's API, manages the lifecycle of completions,
 * and emits events for start and end of operations.
 */
export class VibeAIModel {
  public provider: VibeAIModelProvider;
  public modelCode: string;
  public eventListener: EventListener<VibeAIModelCallbacks>;
  public completion?: VibeAICompletion;

  constructor(provider: VibeAIModelProvider, modelCode: string) {
    this.provider = provider;
    this.modelCode = modelCode;
    this.eventListener = new EventListener();
  }

  setModel(modelCode: string): void {
    this.modelCode = modelCode;
  }

  chat(payload: VibeAIPayload): VibeAICompletion {
    if (this.completion) {
      this.completion.abort();
    }

    const headers = new Headers({
      "Content-Type": "application/json",
      Authorization: `Bearer ${this.provider.apiKey}`,
    });

    const abortController = new AbortController();
    const fetchHandle = fetch(this.provider.baseUrl + "/chat/completion", {
      method: "POST",
      mode: "cors",
      body: JSON.stringify(payload.into()),
      headers,
      signal: abortController.signal,
    });

    const completion = new VibeAICompletion({
      handle: {
        fetchHandle,
        abortController,
      },
      meta: {
        provider: this.provider.id,
        model: this.modelCode,
        timeCreated: Date.now(),
      },
      stream: payload.options.stream,
    });

    this.completion = completion;

    this.eventListener.emit("start", undefined);

    completion.on("abort", () => {
      this.eventListener.emit("end", { reason: "abort" });
    });

    completion.on("error", () => {
      this.eventListener.emit("end", { reason: "error" });
    });

    completion.on("complete", () => {
      this.eventListener.emit("end", { reason: "complete" });
    });

    return completion;
  }

  public on<T extends keyof VibeAIModelCallbacks>(
    event: T,
    callback: VibeAIModelCallbacks[T],
  ): void {
    this.eventListener.on(event, callback);
  }

  public batch(): VibeAIBatch {
    const executor = this.chat.bind(this);
    const batch = new VibeAIBatch({ executor });
    this.eventListener.emit("start", undefined);
    return batch;
  }
}

export type VibeAIModelCallbacks = {
  start: (data: undefined) => any;
  end: (data: { reason: "complete" | "error" | "abort" }) => any;
};

export interface VibeAIModelProvider {
  id: string;
  baseUrl: string;
  apiKey: string;
}
