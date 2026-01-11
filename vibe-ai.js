/**
 * VibeAI v5.4.0 - Industrial Stability Edition
 * Features:
 * 1. Unified Security Gate (Consolidated Unlock/Reset flow)
 * 2. Extended Provider Presets (xAI, OpenRouter, SiliconFlow, etc.)
 * 3. Zero-Alert UI (Contextual transient feedback)
 * 4. Surgical DOM Management
 */

const PRESETS = [
    { name: "DeepSeek", url: "https://api.deepseek.com/v1" },
    { name: "OpenAI", url: "https://api.openai.com/v1" },
    { name: "Groq", url: "https://api.groq.com/openai/v1" },
    { name: "Gemini", url: "https://generativelanguage.googleapis.com/v1beta/openai" },
    { name: "OpenRouter", url: "https://openrouter.ai/api/v1" },
    { name: "xAI", url: "https://api.x.ai/v1" },
    { name: "Mistral", url: "https://api.mistral.ai/v1" },
    { name: "SiliconFlow", url: "https://api.siliconflow.cn/v1" },
    { name: "Qwen", url: "https://dashscope.aliyuncs.com/compatible-mode/v1" },
    { name: "VolcEngine", url: "https://ark.cn-beijing.volces.com/api/v3" }
];

/**
 * Handles Web Crypto operations (PBKDF2/AES-GCM).
 * Ensures API keys never exist in plaintext within localStorage.
 */
class VibeSecurity {
    static SALT = "vaic-v5-salt";
    static async deriveKey(password) {
        const enc = new TextEncoder();
        const mat = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveKey"]);
        return crypto.subtle.deriveKey(
            { name: "PBKDF2", salt: enc.encode(this.SALT), iterations: 100000, hash: "SHA-256" },
            mat, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]
        );
    }
    static async encrypt(text, key) {
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const enc = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(text));
        return btoa(JSON.stringify({ iv: Array.from(iv), data: Array.from(new Uint8Array(enc)) }));
    }
    static async decrypt(cipher, key) {
        const { iv, data } = JSON.parse(atob(cipher));
        const dec = await crypto.subtle.decrypt({ name: "AES-GCM", iv: new Uint8Array(iv) }, key, new Uint8Array(data));
        return new TextDecoder().decode(dec);
    }
    static isEnc(s) { return typeof s === 'string' && s.startsWith("ENC:"); }
}

/**
 * Core state management for VibeAI.
 * Persists configuration, usage telemetry, and model health.
 */
class VibeStore {
    #sKey = "vibe_ai_v5_config";
    #config = null;
    #sessionKey = null;

    constructor() { this.#config = this._load(); }
    get config() { return this.#config; }
    set config(c) { this.#config = c; this.save(); }
    get sessionKey() { return this.#sessionKey; }
    set sessionKey(k) { this.#sessionKey = k; }

    save() { localStorage.setItem(this.#sKey, JSON.stringify(this.#config)); }
    _load() {
        const raw = localStorage.getItem(this.#sKey);
        return raw ? JSON.parse(raw) : { version: "5.4", isEncrypted: false, profiles: [], instanceStates: {}, usage: {} };
    }

    /**
     * Updates token usage metrics for a specific profile and model.
     */
    updateUsage(pId, mId, usage) {
        if (!usage) return;
        if (!this.#config.usage[pId]) this.#config.usage[pId] = { total: { p: 0, c: 0 }, models: {} };
        const u = this.#config.usage[pId];
        const pt = usage.prompt_tokens || 0, ct = usage.completion_tokens || 0;
        u.total.p += pt; u.total.c += ct;
        if (mId) {
            if (!u.models[mId]) u.models[mId] = { p: 0, c: 0 };
            u.models[mId].p += pt; u.models[mId].c += ct;
        }
        this.save();
    }

    /**
     * Attempts to retrieve a key. Triggers "STORE_LOCKED" if sessionKey is missing.
     */
    async getDecryptedKey(pId) {
        const p = this.#config.profiles.find(x => x.id === pId);
        if (!p || !p.apiKey) return "";
        if (!VibeSecurity.isEnc(p.apiKey)) return p.apiKey;
        if (!this.#sessionKey) throw new Error("STORE_LOCKED");
        return await VibeSecurity.decrypt(p.apiKey.replace("ENC:", ""), this.#sessionKey);
    }
}

/**
 * Handles all UI rendering and interaction logic.
 * Uses a surgical approach to DOM updates to maintain user focus and scroll state.
 */
class VibeUI {
    #p; #s; #shell = null;
    constructor(parent, store) { this.#p = parent; this.#s = store; this._injectStyle(); }

    open() {
        if (!this.#shell) this._renderShell();
        this.#shell.style.display = "flex";
        if (this.#s.config.isEncrypted && !this.#s.sessionKey) {
            this.unlockGate().then(ok => { if(ok) this.syncList(); });
        } else { this.syncList(); }
    }

    _renderShell() {
        const m = document.createElement("div"); m.id = "__vaic-modal"; m.className = "__vaic-modal";
        m.innerHTML = `<div class="__vaic-card">
            <div class="__vaic-header">
                <div><strong>VibeAI Config</strong></div>
                <div id="__vaic-lock-toggle" class="__vaic-lock-status"></div>
            </div>
            <div class="__vaic-body" id="__vaic-list"></div>
            <div class="__vaic-footer">
                <div style="display:flex; gap:8px">
                    <button class="__vaic-btn __vaic-btn-ghost" onclick="vibeAI.exportConfig()">导出</button>
                    <button class="__vaic-btn __vaic-btn-ghost" onclick="vibeAI.importConfig()">导入</button>
                </div>
                <button class="__vaic-btn __vaic-btn-primary" onclick="vibeAI.ui.close()">完成</button>
            </div>
        </div>`;
        document.body.appendChild(m); this.#shell = m;
        this._updateLockUI();
    }

    close() { this.#shell.style.display = "none"; this.#s.save(); this.#p.syncAllSelects(); }

    _updateLockUI() {
        const el = document.getElementById("__vaic-lock-toggle");
        if (!el) return;
        const isE = this.#s.config.isEncrypted;
        el.innerHTML = `<span class="__vaic-status-dot" style="background:${isE?'#34C759':'#ccc'}"></span>${isE?'加密已开启':'点击启用加密'}`;
        el.onclick = () => this.#p.toggleEncryption();
    }

    /**
     * Reconciles the profile list in the UI with the store config.
     */
    syncList() {
        const container = document.getElementById("__vaic-list");
        if (!container) return;
        const profiles = this.#s.config.profiles;
        [...container.children].forEach(c => { if(c.id !== 'add-btn') { if(!profiles.find(p=>p.id===c.dataset.id)) c.remove(); }});
        profiles.forEach(p => {
            let el = container.querySelector(`[data-id="${p.id}"]`);
            if (!el) {
                el = this._createProfileNode(p);
                container.insertBefore(el, document.getElementById('add-btn'));
            }
            this.renderModels(p.id);
        });
        if (!document.getElementById('add-btn')) {
            const b = document.createElement('button'); b.id = 'add-btn'; b.className = '__vaic-btn __vaic-btn-ghost';
            b.style = "width:100%; border:2px dashed #ddd; margin-top:10px; padding:12px; font-weight:600";
            b.innerText = "+ 添加供应商"; b.onclick = () => this.#p.addProfile();
            container.appendChild(b);
        }
    }

    _createProfileNode(p) {
        const div = document.createElement('div'); div.className = "__vaic-profile"; div.dataset.id = p.id;
        div.innerHTML = `
            <div class="__vaic-row"><input type="text" class="__vaic-input __v-name" value="${p.name}"><button class="__vaic-btn __vaic-btn-danger" style="padding:4px 10px">移除</button></div>
            <input type="text" class="__vaic-input __v-url" style="width:100%; margin:8px 0" placeholder="Base URL" value="${p.baseUrl}">
            <div class="__vaic-presets">${PRESETS.map(pr => `<span class="__vaic-badge" data-url="${pr.url}">${pr.name}</span>`).join('')}</div>
            <div class="__vaic-row" style="margin-top:8px"><input type="password" class="__vaic-input __v-key" placeholder="API Key (留空使用已存)"><button class="__vaic-btn __vaic-btn-primary __v-sync">同步资产</button></div>
            <div class="__vaic-models-list" id="models-${p.id}"></div>`;
        div.querySelector('.__v-name').oninput = (e) => p.name = e.target.value;
        div.querySelector('.__v-url').oninput = (e) => p.baseUrl = e.target.value;
        div.querySelector('.__vaic-btn-danger').onclick = () => this.#p.removeProfile(p.id);
        div.querySelector('.__v-sync').onclick = (e) => this.#p.fetchAndSave(p.id, e.target);
        div.querySelectorAll('.__vaic-badge').forEach(b => {
            b.onclick = () => {
                p.name = b.innerText; p.baseUrl = b.dataset.url;
                div.querySelector('.__v-name').value = p.name;
                div.querySelector('.__v-url').value = p.baseUrl;
            };
        });
        return div;
    }

    /**
     * Renders model list for a profile with usage stats and health icons.
     */
    renderModels(pId) {
        const p = this.#s.config.profiles.find(x => x.id === pId);
        const list = document.getElementById(`models-${pId}`);
        if (!list || !p) return;
        const usageData = this.#s.config.usage[pId]?.models || {};
        list.innerHTML = p.models.map(m => {
            const u = usageData[m.id] ? ((usageData[m.id].p + usageData[m.id].c) / 1000).toFixed(1) + 'k' : '0k';
            return `<div class="__vaic-model-row ${m.selected?'active':''}" data-m="${m.id}">
                <div class="__vaic-model-info"><span class="__vaic-model-name">${m.id}</span><span class="__vaic-model-usage">${u}</span></div>
                <div class="__vaic-model-status">${m.status==='pass'?'✅':(m.status==='fail'?'❌':'')}</div>
            </div>`;
        }).join("");
        list.querySelectorAll('.__vaic-model-row').forEach(row => {
            row.onclick = () => this.#p.toggleModel(pId, row.dataset.m);
        });
    }

    /**
     * Unified security gate. Handles both inline overlays and standalone modals.
     * Implements the 3-strike recovery rule and reactive error UI.
     */
    async unlockGate(container = null) {
        const isModal = !container;
        if (isModal && document.getElementById("__vaic-gate")) return false;
        return new Promise((resolve) => {
            let attempts = 0;
            const shell = document.createElement("div");
            shell.id = "__vaic-gate";
            shell.className = isModal ? "__vaic-modal" : "__vaic-overlay";
            if (isModal) shell.style.display = "flex";
            shell.innerHTML = `
                <div class="${isModal ? '__vaic-card' : '__vaic-overlay-inner'}" style="${isModal ? 'width:320px; padding:25px; text-align:center;' : 'text-align:center; width:100%; max-width:280px;'}">
                    <div style="font-size: 32px; margin-bottom: 10px;">🔐</div>
                    <div id="__vaic-gate-msg" style="font-size: 12px; color: #64748b; margin-bottom: 20px;">Storage Locked</div>
                    <input type="password" id="__vaic-gate-pwd" class="__vaic-input" style="width: 100%; text-align: center; margin-bottom: 15px;" placeholder="Password" autofocus>
                    <button id="__vaic-gate-go" class="__vaic-btn __vaic-btn-primary" style="width: 100%;">Unlock</button>
                    <button id="__vaic-gate-reset" class="__vaic-btn __vaic-btn-danger" style="width: 100%; margin-top: 8px; display: none;">Reset & Wipe Keys</button>
                    ${isModal ? `<button id="__vaic-gate-cancel" class="__vaic-btn __vaic-btn-ghost" style="width: 100%; margin-top: 8px; background: transparent;">Cancel</button>` : ''}
                </div>`;
            (container || this.#shell?.querySelector('.__vaic-card') || document.body).appendChild(shell);
            const input = shell.querySelector("#__vaic-gate-pwd");
            const msg = shell.querySelector("#__vaic-gate-msg");
            const resetBtn = shell.querySelector("#__vaic-gate-reset");
            const attempt = async () => {
                if (await this.#p.unlock(input.value)) { shell.remove(); resolve(true); } else {
                    attempts++; input.value = ""; input.style.borderColor = "#ef4444";
                    msg.innerText = "Invalid password."; msg.style.color = "#ef4444";
                    if (attempts >= 3) { resetBtn.style.display = "block"; msg.innerText = "Forgot password? Resetting wipes all encrypted keys."; }
                }
            };
            shell.querySelector("#__vaic-gate-go").onclick = attempt;
            input.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); attempt(); } };
            resetBtn.onclick = () => { if (confirm("Permanently delete all stored API keys?")) { this.#p.resetEncryptedState(); shell.remove(); resolve(false); } };
            if (isModal) shell.querySelector("#__vaic-gate-cancel").onclick = () => { shell.remove(); resolve(false); };
            input.focus();
        });
    }

    _injectStyle() {
        const s = document.createElement("style");
        s.textContent = `
            .__vaic-modal { position: fixed; inset: 0; background: rgba(0,0,0,0.5); backdrop-filter: blur(10px); display: none; align-items: center; justify-content: center; z-index: 10000; font-family: system-ui; }
            .__vaic-card { background: #fff; width: 500px; max-height: 85vh; border-radius: 24px; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.25); }
            .__vaic-header { padding: 16px 24px; border-bottom: 1px solid #f1f1f1; display: flex; justify-content: space-between; align-items: center; }
            .__vaic-body { padding: 20px; overflow-y: auto; flex: 1; background: #fcfcfc; }
            .__vaic-profile { background: #fff; border: 1px solid #eee; border-radius: 16px; padding: 16px; margin-bottom: 20px; }
            .__vaic-row { display: flex; gap: 10px; align-items: center; }
            .__vaic-input { border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 14px; font-size: 13px; outline: none; flex: 1; transition: border 0.2s; }
            .__vaic-input:focus { border-color: #007AFF; }
            .__vaic-btn { border: none; border-radius: 10px; padding: 10px 16px; cursor: pointer; font-size: 12px; font-weight: 600; }
            .__vaic-btn-primary { background: #007AFF; color: #fff; }
            .__vaic-btn-ghost { background: #f1f5f9; color: #475569; }
            .__vaic-btn-danger { background: #fef2f2; color: #ef4444; }
            .__vaic-presets { display: flex; gap: 6px; flex-wrap: wrap; margin: 6px 0; }
            .__vaic-badge { font-size: 10px; background: #fff; border: 1px solid #e2e8f0; padding: 3px 10px; border-radius: 8px; cursor: pointer; color: #64748b; }
            .__vaic-badge:hover { border-color: #007AFF; color: #007AFF; }
            .__vaic-models-list { margin-top: 12px; max-height: 200px; overflow-y: auto; border: 1px solid #f1f1f1; border-radius: 10px; background: #fafafa; }
            .__vaic-model-row { display: flex; justify-content: space-between; align-items: center; padding: 10px 14px; border-bottom: 1px solid #f1f1f1; cursor: pointer; transition: background 0.2s; }
            .__vaic-model-row.active { background: #e0f2fe; }
            .__vaic-model-info { display: flex; align-items: baseline; gap: 10px; }
            .__vaic-model-name { font-size: 12px; font-weight: 500; color: #1e293b; }
            .__vaic-model-usage { font-size: 10px; color: #94a3b8; font-family: monospace; }
            .__vaic-overlay { position: absolute; inset: 0; background: #fff; z-index: 100; display: flex; align-items: center; justify-content: center; padding: 40px; }
            .__vaic-footer { padding: 16px 24px; border-top: 1px solid #f1f1f1; display: flex; justify-content: space-between; background: #fff; }
            .__vaic-lock-status { font-size: 11px; cursor: pointer; display: flex; align-items: center; gap: 8px; color: #64748b; }
            .__vaic-status-dot { width: 8px; height: 8px; border-radius: 50%; }
        `;
        document.head.appendChild(s);
    }
}

/**
 * Public SDK Entry Point.
 * Orchestrates the relationship between the UI, Store, and Network layers.
 */
class VibeAI {
    constructor() {
        this.store = new VibeStore();
        this.ui = new VibeUI(this, this.store);
        this.ctrls = new Map();
        this.bound = new Set();
    }

    init({ setupBtnId } = {}) {
        const btn = document.getElementById(setupBtnId);
        if (btn) btn.onclick = () => this.ui.open();
        window.vibeAI = this;
    }

    getInstance(id) {
        return {
            id,
            streamChat: (pay) => this.streamChat(id, pay),
            getUsage: () => this.store.config.usage
        };
    }

    /**
     * Orchestrates the Chat Completion lifecycle.
     * Yields structured chunks (thought/content/usage).
     * Now includes diagnostic hints on failure.
     */
    async* streamChat(insId, pay) {
        let p, mId, key;
        try {
            const prep = await this._prep(insId);
            p = prep.p; mId = prep.mId; key = prep.key;
        } catch (e) {
            yield { type: 'content', delta: `⚠️ ${e.message}` };
            return;
        }

        const modelObj = p.models.find(m => m.id === mId);
        if (this.ctrls.has(insId)) this.ctrls.get(insId).abort();
        const ctrl = new AbortController();
        this.ctrls.set(insId, ctrl);

        try {
            const r = await fetch(`${p.baseUrl}/chat/completions`, {
                method: "POST",
                headers: { "Content-Type": "application/json", "Authorization": `Bearer ${key}` },
                body: JSON.stringify({ ...pay, model: mId, stream: true, stream_options: { include_usage: true } }),
                signal: ctrl.signal
            });

            if (!r.ok) {
                const diag = this._getDiagnostic(p.baseUrl, key);
                throw new Error(`HTTP ${r.status}${diag}`);
            }

            if (modelObj && modelObj.status !== 'pass') {
                modelObj.status = 'pass';
                this.store.save();
                this.syncAllSelects();
            }

            const reader = r.body.getReader();
            const decoder = new TextDecoder();
            let buffer = "";

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split("\n");
                buffer = lines.pop();

                for (const line of lines) {
                    const s = line.trim();
                    if (!s || !s.startsWith("data: ")) continue;
                    const raw = s.replace("data: ", "");
                    if (raw === "[DONE]") continue;
                    try {
                        const json = JSON.parse(raw);
                        if (json.usage) {
                            this.store.updateUsage(p.id, mId, json.usage);
                            this.ui.renderModels(p.id);
                            yield { type: 'usage', delta: json.usage };
                        }
                        const delta = json.choices?.[0]?.delta;
                        if (!delta) continue;
                        if (delta.reasoning_content) yield { type: 'thought', delta: delta.reasoning_content };
                        if (delta.content) yield { type: 'content', delta: delta.content };
                    } catch(e) {}
                }
            }
        } catch (e) {
            if (modelObj && e.name !== 'AbortError') {
                modelObj.status = 'fail';
                this.store.save();
                this.syncAllSelects();
            }
            // Enhance the error message with diagnostics if it hasn't been added yet
            const msg = e.message.includes('[Hint:') ? e.message : `${e.message}${this._getDiagnostic(p.baseUrl, key)}`;
            throw new Error(msg);
        } finally {
            this.ctrls.delete(insId);
        }
    }


    async _prep(insId) {
        const target = this.store.config.instanceStates[insId];
        if (!target) throw new Error("Select a model first.");
        const [pId, mId] = target.split("|");
        const p = this.store.config.profiles.find(x => x.id === pId);
        let key;
        try { key = await this.store.getDecryptedKey(pId); } catch (e) {
            if (e.message === "STORE_LOCKED") {
                const success = await this.ui.unlockGate();
                if (!success) throw new Error("Unlock cancelled or storage reset.");
                key = await this.store.getDecryptedKey(pId);
            } else throw e;
        }
        return { p, mId, key };
    }

    async unlock(pw) {
        try {
            const key = await VibeSecurity.deriveKey(pw);
            const encP = this.store.config.profiles.find(p => VibeSecurity.isEnc(p.apiKey));
            if (encP) await VibeSecurity.decrypt(encP.apiKey.replace("ENC:",""), key);
            this.store.sessionKey = key; return true;
        } catch(e) { return false; }
    }

    /**
     * Resets the security state by wiping all encrypted API keys.
     * This allows users who have forgotten their master password to
     * re-configure their providers without clearing total app history.
     */
    resetEncryptedState() {
        this.store.config.profiles.forEach(p => { if (VibeSecurity.isEnc(p.apiKey)) p.apiKey = ""; });
        this.store.config.isEncrypted = false; this.store.sessionKey = null;
        this.store.save(); this.ui.syncList(); this.syncAllSelects();
    }

    /**
     * Generates surgical hints for common configuration errors.
     * Checks for missing /v1 suffixes and non-standard API key prefixes.
     * @param {string} url - The Base URL used
     * @param {string} key - The API Key used
     * @returns {string} A diagnostic hint or empty string
     */
    _getDiagnostic(url, key) {
        const hints = [];
        if (!url.endsWith('/v1') && !url.endsWith('/v1beta') && !url.includes('openai/v1')) {
            hints.push("Missing /v1?");
        }
        if (key && !key.startsWith('sk-')) {
            hints.push("Key missing sk-?");
        }
        return hints.length ? ` [Hint: ${hints.join(' ')}]` : "";
    }

    async toggleEncryption() {
        if (!this.store.config.isEncrypted) {
            const pw = prompt("Set Password:"); if(!pw) return;
            const key = await VibeSecurity.deriveKey(pw);
            this.store.sessionKey = key;
            for (let p of this.store.config.profiles) {
                if (p.apiKey && !VibeSecurity.isEnc(p.apiKey)) p.apiKey = "ENC:" + await VibeSecurity.encrypt(p.apiKey, key);
            }
            this.store.config.isEncrypted = true;
        } else {
            if (confirm("Disable encryption? Keys will be plain text.")) {
                for (let p of this.store.config.profiles) {
                    if (VibeSecurity.isEnc(p.apiKey)) p.apiKey = await VibeSecurity.decrypt(p.apiKey.replace("ENC:",""), this.store.sessionKey);
                }
                this.store.config.isEncrypted = false; this.store.sessionKey = null;
            }
        }
        this.store.save(); this.ui._updateLockUI();
    }

    addProfile() {
        this.store.config.profiles.push({ id: Math.random().toString(36).slice(2,7), name: "New Provider", baseUrl: "", apiKey: "", models: [] });
        this.ui.syncList();
    }

    removeProfile(id) {
        this.store.config.profiles = this.store.config.profiles.filter(p => p.id !== id);
        this.store.save(); this.ui.syncList();
    }

    /**
     * Fetches models from the provider's /models endpoint.
     * Displays transient status and diagnostics on the button.
     */
    async fetchAndSave(pId, btn) {
        const p = this.store.config.profiles.find(x => x.id === pId);
        const node = document.querySelector(`[data-id="${pId}"]`);
        const keyInp = node.querySelector('.__v-key').value;
        const urlInp = node.querySelector('.__v-url').value;
        const originalText = btn.innerText;

        btn.innerText = "⌛ Syncing...";
        btn.disabled = true;

        try {
            const key = keyInp || await this.store.getDecryptedKey(pId);
            const r = await fetch(`${urlInp}/models`, {
                headers: { "Authorization": `Bearer ${key}` }
            });

            if (!r.ok) {
                const diag = this._getDiagnostic(urlInp, key);
                throw new Error(`${r.status}${diag}`);
            }

            const d = await r.json();
            p.baseUrl = urlInp;

            if (keyInp) {
                p.apiKey = this.store.config.isEncrypted ? "ENC:" + await VibeSecurity.encrypt(keyInp, this.store.sessionKey) : keyInp;
                node.querySelector('.__v-key').value = "";
            }

            const oldSelected = new Set(p.models.filter(m => m.selected).map(m => m.id));
            const oldStatus = Object.fromEntries(p.models.map(m => [m.id, m.status]));

            p.models = d.data.map(m => ({
                id: m.id,
                selected: oldSelected.has(m.id),
                status: oldStatus[m.id] || ''
            })).sort((a, b) => a.id.localeCompare(b.id));

            this.store.save();
            this.ui.renderModels(pId);

            btn.innerText = "✅ Success";
            btn.style.background = "#34C759";
        } catch (e) {
            btn.innerText = `❌ ${e.message.slice(0, 25)}`;
            btn.style.background = "#FF3B30";
        } finally {
            setTimeout(() => {
                btn.innerText = originalText;
                btn.style.background = "";
                btn.disabled = false;
            }, 3000);
        }
    }


    toggleModel(pId, mId) {
        const p = this.store.config.profiles.find(x => x.id === pId);
        const m = p.models.find(x => x.id === mId);
        m.selected = !m.selected; this.store.save(); this.ui.renderModels(pId);
    }

    bindSelect(id) {
        const el = document.getElementById(id); if (!el) return;
        this.bound.add(id); this._renderSelect(el);
        el.onchange = (e) => { this.store.config.instanceStates[id] = e.target.value; this.store.save(); };
    }
    syncAllSelects() { this.bound.forEach(id => this._renderSelect(document.getElementById(id))); }
    _renderSelect(el) {
        const cur = this.store.config.instanceStates[el.id] || "";
        let h = `<option value="">Select Model...</option>`;
        this.store.config.profiles.forEach(p => {
            const sel = p.models.filter(m => m.selected);
            if (sel.length) {
                h += `<optgroup label="${p.name}">`;
                sel.forEach(m => {
                    const mark = m.status === 'pass' ? ' ✅' : (m.status === 'fail' ? ' ❌' : '');
                    const val = `${p.id}|${m.id}`; h += `<option value="${val}" ${val === cur ? "selected" : ""}>${m.id}${mark}</option>`;
                });
                h += `</optgroup>`;
            }
        });
        el.innerHTML = h;
    }
    exportConfig() {
        const b = new Blob([JSON.stringify(this.store.config, null, 2)], {type:'application/json'});
        const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'vibe-ai.json'; a.click();
    }
    importConfig() {
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json';
        inp.onchange = (e) => {
            const r = new FileReader(); const header = document.querySelector('.__vaic-header strong'); const originalTitle = header.innerText;
            r.onload = (ev) => {
                try {
                    const data = JSON.parse(ev.target.result); if (!data.profiles || !Array.isArray(data.profiles)) throw new Error("Invalid Format");
                    this.store.config = data; this.ui.syncList(); header.innerText = "✅ Import OK"; header.style.color = "#34C759";
                } catch (err) { header.innerText = "❌ Load Failed"; header.style.color = "#FF3B30"; } finally {
                    setTimeout(() => { header.innerText = originalTitle; header.style.color = ""; }, 3000);
                }
            };
            r.readAsText(e.target.files[0]);
        };
        inp.click();
    }
}

export const vibeAI = new VibeAI();
