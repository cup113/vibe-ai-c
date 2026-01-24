import { VibeAIProvider } from "./provider.js";
import type { VibeAIPayloadOptions } from "./payload.js";

/**
 * Main store for VibeAI application state including providers, statistics,
 * conversations, presets, and user preferences.
 * Provides methods for managing state, serialization, import/export, and cloud sync.
 */
export class VibeAIStore {
  public providers: VibeAIProvider[] = [];
  public statistics: VibeAIStatistics;
  public conversations: Record<string, any> = {};
  public presets: VibeAIPreset[] = [];
  public preferences: VibeAIPreferences;

  constructor() {
    this.statistics = this.createEmptyStats();
    this.preferences = this.createDefaultPreferences();
  }

  // --- Core Logic ---

  /**
   * Adds a new AI provider to the store.
   * @param provider - The provider instance to add
   */
  public addProvider(provider: VibeAIProvider) {
    this.providers.push(provider);
    this.touch();
  }

  /**
   * Removes a provider from the store by its ID.
   * @param id - The unique identifier of the provider to remove
   */
  public removeProvider(id: string) {
    this.providers = this.providers.filter((p) => p.meta.id !== id);
    this.touch();
  }

  /**
   * Updates token usage statistics for a specific provider and model.
   * @param providerId - The ID of the provider
   * @param model - The model name
   * @param input - Number of input tokens used
   * @param output - Number of output tokens used
   */
  public updateToken(
    providerId: string,
    model: string,
    input: number,
    output: number,
  ) {
    const s = this.statistics.token;

    // Total
    s.total.input += input;
    s.total.output += output;

    // Provider level
    const p = (s.providers[providerId] ??= {
      total: { input: 0, output: 0 },
      models: {},
    });
    p.total.input += input;
    p.total.output += output;

    // Model level
    const m = (p.models[model] ??= { input: 0, output: 0 });
    m.input += input;
    m.output += output;

    this.touch();
  }

  // --- Serialization & Hydration ---

  /**
   * Serializes the store state to a JSON string.
   * @returns JSON string representation of the store
   */
  public toJSON() {
    return JSON.stringify({
      providers: this.providers, // Classes have toJSON()
      statistics: this.statistics,
      conversations: this.conversations,
      preferences: this.preferences,
      presets: this.presets,
    });
  }

  /**
   * Loads store state from a JSON string and hydrates class instances.
   * @param json - JSON string containing serialized store data
   */
  public loadJSON(json: string) {
    const data = JSON.parse(json);

    // Critical: Hydrate raw objects back into class instances
    this.providers = (data.providers || []).map((p: any) =>
      VibeAIProvider.fromJSON(p),
    );

    this.statistics = data.statistics || this.createEmptyStats();
    this.conversations = data.conversations || {};
    this.preferences = {
      ...this.createDefaultPreferences(),
      ...data.preferences,
    };
    this.presets = data.presets || [];
    this.touch();
  }

  // --- IO Operations ---

  /**
   * Exports the store data as a downloadable Blob.
   * @returns Promise resolving to a Blob containing the store data
   */
  public async export(): Promise<Blob> {
    return new Blob([this.toJSON()], { type: "application/json" });
  }

  /**
   * Imports store data from a Blob.
   * @param blob - Blob containing the store data to import
   */
  public async import(blob: Blob) {
    const text = await blob.text();
    this.loadJSON(text);
  }

  // --- Cloud Sync (WebDAV) ---

  /**
   * Synchronizes store data with a WebDAV server.
   * @param mode - Whether to upload or download data
   * @throws Error if WebDAV is disabled or the operation fails
   */
  public async webDAVSync(mode: "upload" | "download") {
    const { enabled, url, username, path, timeout } = this.preferences.webDAV;
    if (!enabled) throw new Error("WebDAV disabled");

    const password = await this.getWebDAVPassword();
    if (!password) return;

    const fullUrl = new URL(
      path.replace(/^\//, ""),
      url.endsWith("/") ? url : url + "/",
    );
    if (mode === "upload") {
      const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
      fullUrl.pathname += `vibeai-backup-${timestamp}.json`;
    } else {
      fullUrl.pathname += `vibeai-backup-latest.json`;
    }

    const auth = btoa(`${username}:${password}`);

    const response = await fetch(fullUrl.toString(), {
      method: mode === "upload" ? "PUT" : "GET",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json",
      },
      body: mode === "upload" ? this.toJSON() : null,
      signal: AbortSignal.timeout(timeout),
    });

    if (!response.ok)
      throw new Error(`WebDAV \({mode} failed: \){response.status}`);
    if (mode === "download") this.loadJSON(await response.text());
  }

  // --- Helpers ---

  /**
   * Updates the last modified timestamp of the store.
   */
  private touch() {
    this.statistics.updated = Date.now();
  }

  /**
   * Prompts the user for WebDAV password.
   * @returns Promise resolving to the entered password or null if cancelled
   */
  private async getWebDAVPassword() {
    return prompt("Enter WebDAV password:");
  }

  /**
   * Creates an empty statistics object with default values.
   * @returns Empty VibeAIStatistics object
   */
  private createEmptyStats(): VibeAIStatistics {
    return {
      created: Date.now(),
      updated: Date.now(),
      token: { total: { input: 0, output: 0 }, providers: {} },
    };
  }

  /**
   * Creates default user preferences.
   * @returns Default VibeAIPreferences object
   */
  private createDefaultPreferences(): VibeAIPreferences {
    return {
      lang: "en-US",
      searchProvider: {},
      defaultPayloadOptions: {},
      systemPrompts: [],
      theme: "system",
      namingModel: "",
      webDAV: {
        enabled: false,
        url: "",
        username: "",
        path: "",
        timeout: 30000,
      },
    };
  }
}

/**
 * Clean, Promise-based IndexedDB wrapper for persisting VibeAIStore data.
 */
export class IndexedDBHelper {
  private dbName = "VibeAIStore";
  private storeName = "data";

  /**
   * Opens or creates the IndexedDB database.
   * @returns Promise resolving to the IDBDatabase instance
   */
  private async getDB(): Promise<IDBDatabase> {
    return new Promise((res, rej) => {
      const req = indexedDB.open(this.dbName, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(this.storeName);
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
  }

  /**
   * Saves a VibeAIStore instance to IndexedDB.
   * @param store - The store instance to save
   * @returns Promise that resolves when the save operation completes
   */
  public async save(store: VibeAIStore) {
    const db = await this.getDB();
    return new Promise<void>((res, rej) => {
      const tx = db.transaction(this.storeName, "readwrite");
      tx.objectStore(this.storeName).put(store.toJSON(), "current");
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  }

  /**
   * Loads a VibeAIStore instance from IndexedDB.
   * @returns Promise resolving to the loaded store or null if no data exists
   */
  public async load(): Promise<VibeAIStore | null> {
    const db = await this.getDB();
    return new Promise((res, rej) => {
      const req = db
        .transaction(this.storeName)
        .objectStore(this.storeName)
        .get("current");
      req.onsuccess = () => {
        if (!req.result) return res(null);
        const store = new VibeAIStore();
        store.loadJSON(req.result);
        res(store);
      };
      req.onerror = () => rej(req.error);
    });
  }
}

/**
 * User preferences configuration for the VibeAI application.
 */
export interface VibeAIPreferences {
  lang: "zh-CN" | "en-US";
  searchProvider: {};
  defaultPayloadOptions: VibeAIPayloadOptions;
  systemPrompts: Array<string>;
  theme: "light" | "dark" | "system";
  namingModel: string;
  webDAV: {
    enabled: boolean;
    url: string;
    username: string;
    path: string;
    timeout: number;
  };
}

/**
 * Statistics tracking token usage across providers and models.
 */
export type VibeAIStatistics = {
  created: number;
  updated: number;
  token: {
    total: {
      input: number;
      output: number;
    };
    providers: Record<
      string,
      {
        total: {
          input: number;
          output: number;
        };
        models: Record<
          string,
          {
            input: number;
            output: number;
          }
        >;
      }
    >;
  };
};

/**
 * Preset configuration for AI providers.
 */
export type VibeAIPreset = {
  name: string;
  baseUrl: string;
};
