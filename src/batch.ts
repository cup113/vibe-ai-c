import type {
  VibeAICompletion,
  VibeAICompletionResult,
  VibeAICompletionCallbacks,
} from "./completion.js";
import type { VibeAIPayload } from "./payload.js";

/**
 * A batch processor for multiple AI completions with configurable concurrency and retries.
 *
 * The batch manages execution of multiple `VibeAICompletion` instances, allowing control over
 * how many run concurrently and how many times each may be retried on failure. Listeners can
 * be attached to receive events from individual completions.
 *
 * @example
 * const batch = new VibeAIBatch({ executor: createCompletion })
 *   .maxConcurrent(5)
 *   .retries(1);
 *
 * batch.on('complete', (index, result) => {
 *   console.log(`Completion ${index} finished:`, result);
 * });
 *
 * const results = batch.execute(payloads);
 */
export class VibeAIBatch {
  public completions: Map<number, VibeAICompletion>;
  public options: VibeAIBatchOptions;
  public executor: VibeAIBatchExecutor;
  public listeners: Array<VibeAIBatchListenerItem>;

  constructor(
    options: Partial<VibeAIBatchOptions> & { executor: VibeAIBatchExecutor },
  ) {
    this.completions = new Map();
    this.options = {
      retries: options?.retries ?? 2,
      maxConcurrent: options?.maxConcurrent ?? 3,
    };
    this.executor = options.executor;
    this.listeners = [];
  }

  retries(count: number): this {
    this.options.retries = count;
    return this;
  }

  maxConcurrent(count: number): this {
    this.options.maxConcurrent = count;
    return this;
  }

  /**
   * Registers an event listener for batch completions.
   *
   * This method allows you to attach a listener that will be called when a specific event occurs
   * on any completion within the batch. The listener receives the index of the completion and
   * the event data.
   *
   * @param event - The event name to listen for (e.g., 'complete', 'error').
   * @param listener - A callback function that handles the event.
   * @returns The batch instance for chaining.
   *
   * @example
   * batch.on('complete', (index, result) => {
   *   console.log(`Completion ${index} finished:`, result);
   * });
   */
  on<T extends keyof VibeAICompletionCallbacks>(
    event: T,
    listener: VibeAIBatchListener<T>,
  ): this {
    this.listeners.push(new VibeAIBatchListenerItem(event, listener));
    return this;
  }

  /**
   * Executes a batch of AI completions with the configured concurrency and retry settings.
   *
   * This method processes an array of payloads, creating a completion for each one and managing
   * their execution according to the batch's concurrency limit. Each completion is tracked,
   * and listeners attached via `on()` are bound to the individual completions. If a completion
   * fails, it will be retried up to the configured retry count before the error is recorded.
   *
   * The method returns an array where each index corresponds to the input payload index,
   * containing either the completion result or an error if the completion failed after all retries.
   *
   * @param payloads - An array of `VibeAIPayload` objects to be processed.
   * @returns An array of `VibeAICompletionResult | Error` for each input payload.
   *
   * @example
   * const results = batch.execute(payloads);
   * // results[0] -> result of first payload
   * // results[1] -> error from second payload (if all retries failed)
   */
  execute(payloads: VibeAIPayload[]): Array<VibeAICompletionResult | Error> {
    const results: Array<VibeAICompletionResult | Error> = [];
    const pending = [...payloads];
    const active = new Map<number, VibeAICompletion>();
    const retryCounts = new Map<number, number>();

    const processNext = (): void => {
      while (active.size < this.options.maxConcurrent && pending.length > 0) {
        const index = payloads.length - pending.length;
        const payload = pending.shift()!;
        const completion = this.executor(payload);
        this.completions.set(index, completion);
        active.set(index, completion);

        for (const listenerItem of this.listeners) {
          listenerItem.bind(completion, index);
        }

        completion.on("complete", (result) => {
          results[index] = result;
          active.delete(index);
          this.completions.delete(index);
          processNext();
        });

        completion.on("error", (error) => {
          const currentRetries = retryCounts.get(index) || 0;
          if (currentRetries < this.options.retries) {
            retryCounts.set(index, currentRetries + 1);
            pending.unshift(payload);
          } else {
            results[index] = error;
          }
          active.delete(index);
          this.completions.delete(index);
          processNext();
        });
      }

      if (active.size === 0 && pending.length === 0) {
        // All completions have finished
        return;
      }
    };

    processNext();
    return results;
  }

  abortAll(): void {
    for (const completion of this.completions.values()) {
      completion.abort();
    }
    this.completions.clear();
  }
}

export interface VibeAIBatchOptions {
  /**
   * The number of times a failed completion should be retried before being recorded as an error.
   *
   * @default 2
   */
  retries: number;
  /**
   * The maximum number of completions that can be in progress simultaneously.
   *
   * @default 3
   */
  maxConcurrent: number;
}

export type VibeAIBatchListener<T extends keyof VibeAICompletionCallbacks> = (
  index: number,
  data: Parameters<VibeAICompletionCallbacks[T]>[0],
) => any;

export class VibeAIBatchListenerItem<
  T extends keyof VibeAICompletionCallbacks = keyof VibeAICompletionCallbacks,
> {
  public event: T;
  public listener: VibeAIBatchListener<T>;

  constructor(event: T, listener: VibeAIBatchListener<T>) {
    this.event = event;
    this.listener = listener;
  }

  public bind(completion: VibeAICompletion, index: number): void {
    completion.on(
      this.event,
      (data: Parameters<VibeAICompletionCallbacks[T]>[0]) =>
        this.listener(index, data),
    );
  }
}

export type VibeAIBatchExecutor = (payload: VibeAIPayload) => VibeAICompletion;
