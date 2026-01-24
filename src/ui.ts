import type {
  VibeAIProvider,
  ProviderMeta,
  ModelDefinition,
} from "./provider.js";
import type { VibeAIPreferences, VibeAIPreset } from "./store.js";
import { EventListener } from "./event-listener.js";

const UI_THEME = {
  bg: "#ffffff",
  surface: "#f8fafc",
  border: "#e2e8f0",
  text: "#0f172a",
  muted: "#64748b",
  accent: "#007aff",
  danger: "#ef4444",
  radius: "14px",
  font: "ui-sans-serif, system-ui, -apple-system, sans-serif",
};

const PRESETS: VibeAIPreset[] = [
  { name: "DeepSeek", baseUrl: "https://api.deepseek.com/v1" },
  { name: "OpenAI", baseUrl: "https://api.openai.com/v1" },
  { name: "Groq", baseUrl: "https://api.groq.com/openai/v1" },
  { name: "SiliconFlow", baseUrl: "https://api.siliconflow.cn/v1" },
];

const injectStyles = () => {
  if (document.getElementById("vibe-ui-styles")) return;
  const style = document.createElement("style");
  style.id = "vibe-ui-styles";
  style.textContent = `
    .vibe-root {
      font-family: \({UI_THEME.font}; color: \){UI_THEME.text};
      position: fixed; inset: 0; background: rgba(0,0,0,0.3);
      display: flex; align-items: center; justify-content: center; z-index: 9999;
      backdrop-filter: blur(8px);
    }
    .vibe-modal {
      background: ${UI_THEME.bg}; width: 560px; height: 680px;
      border-radius: ${UI_THEME.radius}; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.15);
      display: flex; flex-direction: column; overflow: hidden; border: 1px solid ${UI_THEME.border};
    }
    /* Tab Navigation */
    .vibe-nav { display: flex; padding: 12px 12px 0; gap: 4px; border-bottom: 1px solid ${UI_THEME.border}; background: #fdfdfd; }
    .vibe-tab-btn {
      padding: 8px 16px; border-radius: 8px 8px 0 0; border: none; background: none;
      font-size: 14px; font-weight: 500; color: ${UI_THEME.muted}; cursor: pointer;
      transition: all 0.2s; position: relative;
    }
    .vibe-tab-btn.active { color: \({UI_THEME.accent}; background: #fff; box-shadow: 0 -1px 0 \){UI_THEME.accent} inset; }
    .vibe-tab-btn.active::after { content: ''; position: absolute; bottom: 0; left: 0; right: 0; height: 2px; background: ${UI_THEME.accent}; }

    /* Layout */
    .vibe-body { flex: 1; overflow-y: auto; padding: 20px; display: none; flex-direction: column; gap: 20px; }
    .vibe-body.active { display: flex; }

    /* Bento Elements */
    .vibe-section { display: flex; flex-direction: column; gap: 12px; }
    .vibe-label { font-size: 13px; font-weight: 600; color: ${UI_THEME.muted}; text-transform: uppercase; letter-spacing: 0.05em; }
    .vibe-card { border: 1px solid ${UI_THEME.border}; border-radius: 12px; padding: 16px; transition: border 0.2s; background: #fff; }
    .vibe-input, .vibe-select, .vibe-textarea {
      width: 100%; padding: 10px 12px; border: 1px solid ${UI_THEME.border};
      border-radius: 8px; font-size: 14px; outline: none; box-sizing: border-box;
    }
    .vibe-input:focus { border-color: ${UI_THEME.accent}; }
    .vibe-textarea { height: 80px; resize: vertical; }

    /* Utils */
    .vibe-row { display: flex; gap: 10px; align-items: center; }
    .vibe-btn {
      padding: 10px 16px; border-radius: 8px; font-weight: 600; cursor: pointer; border: 1px solid transparent; transition: opacity 0.2s;
    }
    .vibe-btn-primary { background: ${UI_THEME.accent}; color: white; }
    .vibe-btn-outline { background: white; border: 1px solid \({UI_THEME.border}; color: \){UI_THEME.text}; }
    .vibe-btn-danger { color: ${UI_THEME.danger}; border-color: #fee2e2; background: #fef2f2; font-size: 12px; }

    .vibe-tag { padding: 4px 10px; border: 1px solid ${UI_THEME.border}; border-radius: 6px; font-size: 12px; cursor: pointer; }
    .vibe-tag:hover { border-color: \({UI_THEME.accent}; color: \){UI_THEME.accent}; }
    .vibe-ai-c-hidden { display: none !important; }
  `;
  document.head.appendChild(style);
};

export class VibeAIMainUI implements VibeAIUI {
  private eventListener: EventListener<VibeAIUICallbacks>;
  private root: HTMLElement | null = null;
  private tabs: Map<string, HTMLElement> = new Map();
  private activeTab: string = "providers";

  constructor() {
    this.eventListener = new EventListener();
    injectStyles();
  }

  private h<T extends keyof HTMLElementTagNameMap>(
    tag: T,
    props: any = {},
    children: any[] = [],
  ): HTMLElementTagNameMap[T] {
    const el = document.createElement(tag);
    Object.entries(props).forEach(([k, v]) => {
      if (k === "className") el.className = v as string;
      else if (k.startsWith("on") && typeof v === "function") {
        el.addEventListener(k.substring(2).toLowerCase(), v as any);
      } else if (k === "value" || k === "checked") {
        (el as any)[k] = v;
      } else {
        el.setAttribute(k, v as string);
      }
    });
    children.forEach((c) => {
      if (!c) return;
      if (typeof c === "string" || typeof c === "number")
        el.appendChild(document.createTextNode(String(c)));
      else if (c instanceof HTMLElement) el.appendChild(c);
    });
    return el;
  }

  public initialize(elModal?: HTMLElement): void {
    if (this.root) return;

    this.root =
      elModal ?? this.h("div", { className: "vibe-root vibe-ai-c-hidden" });
    const modal = this.h("div", { className: "vibe-modal" }, [
      // Navigation
      this.h("div", { className: "vibe-nav" }, [
        this.createTabBtn("providers", "供应商配置"),
        this.createTabBtn("prefs", "偏好设置"),
        this.createTabBtn("io", "导入导出"),
        this.h("div", { style: "flex:1" }),
        this.h(
          "button",
          { className: "vibe-tab-btn", onClick: () => this.closeSettings() },
          ["✕"],
        ),
      ]),
      // Tab Contents
      this.tabs
        .set("providers", this.h("div", { className: "vibe-body active" }))
        .get("providers")!,
      this.tabs
        .set("prefs", this.h("div", { className: "vibe-body" }))
        .get("prefs")!,
      this.tabs.set("io", this.h("div", { className: "vibe-body" })).get("io")!,
    ]);

    this.root.appendChild(modal);
    if (!elModal) document.body.appendChild(this.root);
    this.switchTab("providers");
  }

  private createTabBtn(id: string, label: string) {
    return this.h(
      "button",
      {
        className: `vibe-tab-btn ${id === this.activeTab ? "active" : ""}`,
        id: `btn-${id}`,
        onClick: () => this.switchTab(id),
      },
      [label],
    );
  }

  private switchTab(id: string) {
    this.activeTab = id;
    this.tabs.forEach((el, key) => el.classList.toggle("active", key === id));
    this.root
      ?.querySelectorAll(".vibe-tab-btn")
      .forEach((btn) => btn.classList.toggle("active", btn.id === `btn-${id}`));
  }

  // --- Providers Tab ---
  public renderProviders(providers: VibeAIProvider[]): void {
    const container = this.tabs.get("providers")!;
    container.innerHTML = "";

    providers.forEach((p) => {
      const card = this.h("div", { className: "vibe-card vibe-section" }, [
        this.h("div", { className: "vibe-row" }, [
          this.h("input", {
            className: "vibe-input",
            value: p.meta.name,
            onBlur: (e: any) =>
              this.updateP(p.meta.id, { name: e.target.value }),
          }),
          this.h(
            "button",
            {
              className: "vibe-btn-danger",
              onClick: () =>
                this.eventListener.emit("deleteProvider", p.meta.id),
            },
            ["移除"],
          ),
        ]),
        this.h("input", {
          className: "vibe-input",
          value: p.meta.baseUrl,
          onBlur: (e: any) =>
            this.updateP(p.meta.id, { baseUrl: e.target.value }),
        }),
        this.h(
          "div",
          { className: "vibe-row", style: "flex-wrap:wrap" },
          PRESETS.map((pre) =>
            this.h(
              "span",
              {
                className: "vibe-tag",
                onClick: () =>
                  this.updateP(p.meta.id, {
                    name: pre.name,
                    baseUrl: pre.baseUrl,
                  }),
              },
              [pre.name],
            ),
          ),
        ),
        this.h("div", { className: "vibe-row" }, [
          this.h("input", {
            className: "vibe-input",
            type: "password",
            placeholder: "API Key",
            onBlur: (e: any) =>
              this.updateP(p.meta.id, { apiKey: e.target.value }),
          }),
          this.h(
            "button",
            {
              className: "vibe-btn-primary",
              onClick: () =>
                this.eventListener.emit("loadModels", {
                  providerId: p.meta.id,
                }),
            },
            ["同步"],
          ),
        ]),
        this.h(
          "div",
          {
            className: "vibe-section",
            style: "background:#f1f5f9; padding:10px; border-radius:8px",
          },
          p.models.map((m) =>
            this.h(
              "div",
              {
                className: "vibe-row",
                style: "justify-content:space-between; font-size:13px",
              },
              [
                this.h("span", {}, [m.code]),
                this.h("input", {
                  type: "checkbox",
                  checked: m.selected,
                  onChange: (e: any) =>
                    this.eventListener.emit("updateProvider", {
                      meta: { id: p.meta.id },
                      models: [{ code: m.code, selected: e.target.checked }],
                    }),
                }),
              ],
            ),
          ),
        ),
      ]);
      container.appendChild(card);
    });

    container.appendChild(
      this.h(
        "button",
        {
          className: "vibe-btn-outline",
          style: "width:100%",
          onClick: () => this.eventListener.emit("addProvider", undefined),
        },
        ["+ 新增供应商"],
      ),
    );
  }

  private updateP(id: string, meta: Partial<ProviderMeta>) {
    this.eventListener.emit("updateProvider", { meta: { id, ...meta } });
  }

  // --- Preferences Tab ---
  public renderPreferences(prefs: VibeAIPreferences): void {
    const container = this.tabs.get("prefs")!;
    container.innerHTML = "";

    const section = (title: string, children: HTMLElement[]) =>
      this.h("div", { className: "vibe-section" }, [
        this.h("label", { className: "vibe-label" }, [title]),
        ...children,
      ]);

    container.append(
      section("通用", [
        this.h("div", { className: "vibe-row" }, [
          this.h("span", { style: "font-size:14px; flex:1" }, ["语言"]),
          this.h(
            "select",
            {
              className: "vibe-select",
              style: "width:120px",
              value: prefs.lang,
              onChange: (e: any) => this.setPref({ lang: e.target.value }),
            },
            [
              this.h("option", { value: "zh-CN" }, ["中文"]),
              this.h("option", { value: "en-US" }, ["English"]),
            ],
          ),
        ]),
        this.h("div", { className: "vibe-row" }, [
          this.h("span", { style: "font-size:14px; flex:1" }, ["主题"]),
          this.h(
            "select",
            {
              className: "vibe-select",
              style: "width:120px",
              value: prefs.theme,
              onChange: (e: any) => this.setPref({ theme: e.target.value }),
            },
            [
              this.h("option", { value: "light" }, ["明亮"]),
              this.h("option", { value: "dark" }, ["黑暗"]),
              this.h("option", { value: "system" }, ["跟随系统"]),
            ],
          ),
        ]),
      ]),
      section("系统提示词", [
        this.h("textarea", {
          className: "vibe-textarea",
          value: prefs.systemPrompts.join("\n"),
          onBlur: (e: any) =>
            this.setPref({
              systemPrompts: e.target.value
                .split("\n")
                .filter((s: string) => s.trim()),
            }),
        }),
      ]),
      section("WebDAV 同步", [
        this.h("div", { className: "vibe-card vibe-section" }, [
          this.h("div", { className: "vibe-row" }, [
            this.h("span", { style: "flex:1; font-size:14px" }, ["开启同步"]),
            this.h("input", {
              type: "checkbox",
              checked: prefs.webDAV.enabled,
              onChange: (e: any) =>
                this.setWebDAV({ enabled: e.target.checked }),
            }),
          ]),
          this.h("input", {
            className: "vibe-input",
            placeholder: "Server URL",
            value: prefs.webDAV.url,
            onBlur: (e: any) => this.setWebDAV({ url: e.target.value }),
          }),
          this.h("div", { className: "vibe-row" }, [
            this.h("input", {
              className: "vibe-input",
              placeholder: "Username",
              value: prefs.webDAV.username,
              onBlur: (e: any) => this.setWebDAV({ username: e.target.value }),
            }),
            this.h(
              "button",
              {
                className: "vibe-btn-primary",
                onClick: () =>
                  this.eventListener.emit("backupWebDAV", undefined),
              },
              ["立即备份"],
            ),
          ]),
        ]),
      ]),
    );
  }

  private setPref(delta: Partial<VibeAIPreferences>) {
    this.eventListener.emit("setPreferences", delta);
  }
  private setWebDAV(delta: Partial<VibeAIPreferences["webDAV"]>) {
    // Note: In real logic, this merges into preferences.webDAV
    this.eventListener.emit("setPreferences", { webDAV: delta as any });
  }

  // --- Import/Export Tab ---
  public renderIO(): void {
    const container = this.tabs.get("io")!;
    container.innerHTML = "";
    container.append(
      this.h(
        "div",
        {
          className: "vibe-card vibe-section",
          style: "text-align:center; padding:40px 20px",
        },
        [
          this.h("div", { style: "font-size:40px; margin-bottom:10px" }, [
            "📦",
          ]),
          this.h("h3", { style: "margin:0" }, ["数据管理"]),
          this.h("p", { style: `color:${UI_THEME.muted}; font-size:14px` }, [
            "导出您的所有配置为 JSON 文件，或从备份中导入。",
          ]),
          this.h(
            "div",
            {
              className: "vibe-row",
              style: "justify-content:center; margin-top:20px",
            },
            [
              this.h(
                "button",
                {
                  className: "vibe-btn-primary",
                  onClick: () => this.eventListener.emit("export", undefined),
                },
                ["导出数据"],
              ),
              this.h(
                "button",
                {
                  className: "vibe-btn-outline",
                  onClick: () => this.eventListener.emit("import", undefined),
                },
                ["导入数据"],
              ),
            ],
          ),
        ],
      ),
    );
  }

  public openSettings(): void {
    this.root?.classList.remove("vibe-ai-c-hidden");
    this.renderIO(); // Initialize IO static content
  }

  private closeSettings(): void {
    this.root?.classList.add("vibe-ai-c-hidden");
  }

  // Interface Satisfactions
  public addProvider(provider: VibeAIProvider): void {
    /* Re-render full list for simplicity */
  }
  public deleteProvider(id: string): void {
    /* Re-render full list */
  }
  public updateProvider(delta: any): void {
    /* Re-render relevant tab */
  }
  public createModelSelector(p: string, c?: string) {
    return this.h("select");
  }
  public updateModelSelector(
    s: HTMLSelectElement,
    m: ModelDefinition[],
    c?: string,
  ) {}
  public on<T extends keyof VibeAIUICallbacks>(
    e: T,
    cb: VibeAIUICallbacks[T],
  ): void {
    this.eventListener.on(e, cb);
  }
}

export interface VibeAIUI {
  initialize(elModal?: HTMLElement): void;

  // Settings
  openSettings(): void;

  // Providers
  renderProviders(providers: VibeAIProvider[]): void;
  addProvider(provider: VibeAIProvider): void;
  deleteProvider(id: string): void;
  updateProvider(delta: {
    meta?: Partial<ProviderMeta>;
    models?: Array<Partial<ModelDefinition>>;
    modelsRemoved?: Array<string>;
  }): void;

  // Model selector
  createModelSelector(
    providerId: string,
    currentModel?: string,
  ): HTMLSelectElement;
  updateModelSelector(
    select: HTMLSelectElement,
    models: ModelDefinition[],
    currentModel?: string,
  ): void;

  // Event listener
  on<T extends keyof VibeAIUICallbacks>(
    event: T,
    callback: VibeAIUICallbacks[T],
  ): void;
}

export type VibeAIUICallbacks = {
  addProvider(data?: VibeAIPreset): any;
  deleteProvider(data: string): any;
  updateProvider(data: {
    meta?: Partial<ProviderMeta>;
    models?: Array<Partial<ModelDefinition>>;
    modelsRemoved?: Array<string>;
  }): any;
  loadModels(data: { providerId: string }): any;
  checkModel(data: { providerId: string; modelId: string }): any;

  setPreferences(data: Partial<VibeAIPreferences>): any;
  backupWebDAV(data: undefined): any;

  export(data: undefined): any;
  import(data: undefined): any;
};
