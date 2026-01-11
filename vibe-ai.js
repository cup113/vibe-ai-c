/**
 * VibeAI v5.3 - The Surgical Audit Edition
 * 1. Model List View (Name | Usage | Status)
 * 2. Proper Status Lifecycle (Empty -> Pass/Fail)
 * 3. Import/Export Functionality
 */

const PRESETS = [
    { name: "DeepSeek", url: "https://api.deepseek.com/v1" },
    { name: "OpenAI", url: "https://api.openai.com/v1" },
    { name: "Groq", url: "https://api.groq.com/openai/v1" },
    { name: "Gemini", url: "https://generativelanguage.googleapis.com/v1beta/openai" }
];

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
        return raw ? JSON.parse(raw) : { version: "5.3", isEncrypted: false, profiles: [], instanceStates: {}, usage: {} };
    }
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
    async getDecryptedKey(pId) {
        const p = this.#config.profiles.find(x => x.id === pId);
        if (!p || !p.apiKey) return "";
        if (!VibeSecurity.isEnc(p.apiKey)) return p.apiKey;
        if (!this.#sessionKey) throw new Error("STORE_LOCKED");
        return await VibeSecurity.decrypt(p.apiKey.replace("ENC:", ""), this.#sessionKey);
    }
}

class VibeUI {
    #p; #s; #shell = null;
    constructor(parent, store) { this.#p = parent; this.#s = store; this._injectStyle(); }

    open() {
        if (!this.#shell) this._renderShell();
        this.#shell.style.display = "flex";
        if (this.#s.config.isEncrypted && !this.#s.sessionKey) {
            this.showUnlock(() => this.syncList());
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

    renderModels(pId) {
        const p = this.#s.config.profiles.find(x => x.id === pId);
        const list = document.getElementById(`models-${pId}`);
        if (!list || !p) return;

        const usageData = this.#s.config.usage[pId]?.models || {};

        list.innerHTML = p.models.map(m => {
            const u = usageData[m.id] ? ((usageData[m.id].p + usageData[m.id].c) / 1000).toFixed(1) + 'k' : '0k';
            return `
            <div class="__vaic-model-row ${m.selected?'active':''}" data-m="${m.id}">
                <div class="__vaic-model-info">
                    <span class="__vaic-model-name">${m.id}</span>
                    <span class="__vaic-model-usage">${u}</span>
                </div>
                <div class="__vaic-model-status">${m.status==='pass'?'✅':(m.status==='fail'?'❌':'')}</div>
            </div>`;
        }).join("");

        list.querySelectorAll('.__vaic-model-row').forEach(row => {
            row.onclick = () => this.#p.toggleModel(pId, row.dataset.m);
        });
    }

    showUnlock(onDone) {
        const overlay = document.createElement("div"); overlay.className = "__vaic-overlay";
        overlay.innerHTML = `<div class="__vaic-overlay-inner"><div style="font-size:32px">🔐</div><input type="password" id="__vaic-unl-pwd" class="__vaic-input" style="width:100%; text-align:center; margin:15px 0" placeholder="Master Password" autofocus><button class="__vaic-btn __vaic-btn-primary" style="width:100%" id="__vaic-unl-go">解锁</button></div>`;
        this.#shell.querySelector('.__vaic-card').appendChild(overlay);
        const go = async () => { if (await this.#p.unlock(overlay.querySelector('#__vaic-unl-pwd').value)) { overlay.remove(); onDone(); } else alert("密码错误"); };
        overlay.querySelector('#__vaic-unl-go').onclick = go;
        overlay.querySelector('#__vaic-unl-pwd').onkeydown = (e) => e.key === 'Enter' && go();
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
            .__vaic-model-row:last-child { border-bottom: none; }
            .__vaic-model-row:hover { background: #f8fafc; }
            .__vaic-model-row.active { background: #e0f2fe; }
            .__vaic-model-info { display: flex; align-items: baseline; gap: 10px; }
            .__vaic-model-name { font-size: 12px; font-weight: 500; color: #1e293b; }
            .__vaic-model-usage { font-size: 10px; color: #94a3b8; font-family: monospace; }
            .__vaic-model-status { font-size: 12px; width: 20px; text-align: center; }

            .__vaic-overlay { position: absolute; inset: 0; background: #fff; z-index: 100; display: flex; align-items: center; justify-content: center; padding: 40px; }
            .__vaic-footer { padding: 16px 24px; border-top: 1px solid #f1f1f1; display: flex; justify-content: space-between; background: #fff; }
            .__vaic-lock-status { font-size: 11px; cursor: pointer; display: flex; align-items: center; gap: 8px; color: #64748b; }
            .__vaic-status-dot { width: 8px; height: 8px; border-radius: 50%; }
        `;
        document.head.appendChild(s);
    }
}

class VibeInstance {
    #p; #id; #su = { p: 0, c: 0 };
    constructor(p, id) { this.#p = p; this.#id = id; }
    get id() { return this.#id; }
    async* streamChat(pay) {
        const gen = this.#p.streamChat(this.#id, pay);
        for await (const chunk of gen) {
            if (chunk.type === 'usage') { this.#su.p += (chunk.delta.prompt_tokens||0); this.#su.c += (chunk.delta.completion_tokens||0); }
            yield chunk;
        }
    }
    getSessionUsage() { return { ...this.#su }; }
}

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

    getInstance(id) { return new VibeInstance(this, id); }

    async* streamChat(insId, pay) {
        const { p, mId, key } = await this._prep(insId);
        if (this.ctrls.has(insId)) this.ctrls.get(insId).abort();
        const ctrl = new AbortController(); this.ctrls.set(insId, ctrl);

        try {
            const r = await fetch(`${p.baseUrl}/chat/completions`, {
                method: "POST",
                headers: { "Content-Type": "application/json", "Authorization": `Bearer ${key}` },
                body: JSON.stringify({ ...pay, model: mId, stream: true, stream_options: { include_usage: true } }),
                signal: ctrl.signal
            });

            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            const reader = r.body.getReader();
            const decoder = new TextDecoder();
            let buffer = "";

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split("\n"); buffer = lines.pop();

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
        } finally { this.ctrls.delete(insId); }
    }

    async _prep(insId) {
        const target = this.store.config.instanceStates[insId];
        if (!target) throw new Error("Select a model first.");
        const [pId, mId] = target.split("|");
        const p = this.store.config.profiles.find(x => x.id === pId);
        const key = await this.store.getDecryptedKey(pId).catch(() => { this.ui.open(); throw new Error("STORE_LOCKED"); });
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

    async fetchAndSave(pId, btn) {
        const p = this.store.config.profiles.find(x => x.id === pId);
        const node = document.querySelector(`[data-id="${pId}"]`);
        const keyInp = node.querySelector('.__v-key').value;
        const urlInp = node.querySelector('.__v-url').value;
        btn.innerText = "Syncing...";
        try {
            const key = keyInp || await this.store.getDecryptedKey(pId);
            const r = await fetch(`${urlInp}/models`, { headers: { "Authorization": `Bearer ${key}` } });
            if (!r.ok) throw new Error("Auth Failed");
            const d = await r.json();
            p.baseUrl = urlInp;
            if (keyInp) p.apiKey = this.store.config.isEncrypted ? "ENC:" + await VibeSecurity.encrypt(keyInp, this.store.sessionKey) : keyInp;

            const oldSelected = new Set(p.models.filter(m=>m.selected).map(m=>m.id));
            const oldStatus = Object.fromEntries(p.models.map(m => [m.id, m.status]));

            p.models = d.data.map(m => ({
                id: m.id,
                selected: oldSelected.has(m.id),
                status: oldStatus[m.id] || ''
            })).sort((a,b)=>a.id.localeCompare(b.id));

            this.store.save(); this.ui.renderModels(pId);
        } catch(e) { alert(e.message); }
        finally { btn.innerText = "同步资产"; }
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
                sel.forEach(m => { h += `<option value="${p.id}|${m.id}" ${p.id+'|'+m.id===cur?'selected':''}>${m.id}</option>`; });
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
        const inp = document.createElement('input'); inp.type = 'file';
        inp.onchange = (e) => {
            const r = new FileReader();
            r.onload = (ev) => {
                try {
                    this.store.config = JSON.parse(ev.target.result);
                    this.ui.syncList();
                    alert("Import successful");
                } catch(err) { alert("Invalid JSON"); }
            };
            r.readAsText(e.target.files[0]);
        };
        inp.click();
    }
}

export const vibeAI = new VibeAI();
