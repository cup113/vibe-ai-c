# VibeAI v5.4.0

**Industrial-grade, zero-dependency, secure AI SDK for the modern web.**

VibeAI is a "Good Taste" driven wrapper for OpenAI-compatible APIs. It eliminates the friction of managing providers, API keys, and complex SSE streams, allowing you to focus on the UI "vibe" while it handles the plumbing.

## 🚀 Quick Start

Inject high-performance AI capabilities into any static HTML page in seconds.

```javascript
import { vibeAI } from 'https://unpkg.com/vibe-ai-c@5.4.0';

// 1. Initialize with your config button
vibeAI.init({ setupBtnId: 'settings-btn' });

// 2. Bind a standard <select> to the model list
vibeAI.bindSelect('model-picker');

// 3. Chat
const inst = vibeAI.getInstance('model-picker');
const stream = inst.streamChat({ 
    messages: [{ role: 'user', content: 'Hello' }] 
});

for await (const chunk of stream) {
    console.log(chunk.delta); // { type: 'content', delta: '...' }
}
```

---

## 🛠️ Integration Logic

### 1. Rendering (Don't DIY CSS)
Hand-writing CSS for AI responses is a trap. Use `marked.js` for parsing and `github-markdown-css` for styling. This ensures your "thoughts" and "content" look professional without adding 1000 lines of custom CSS.

```html
<!-- Add to your <head> -->
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/github-markdown-css/5.5.1/github-markdown.min.css">
<script src="https://cdn.jsdelivr.net/npm/marked/marked.min.js"></script>
```

### 2. The Streaming Protocol
VibeAI v5.4 uses a rich object stream to support reasoning models (like DeepSeek R1 or OpenAI o1).

- `type: 'thought'`: Internal reasoning/chain-of-thought tokens.
- `type: 'content'`: The actual message response.
- `type: 'usage'`: Final token telemetry (prompt/completion counts).

### 3. Security Architecture
VibeAI uses the **Web Crypto API** for industrial-grade security:
- **Derivation**: PBKDF2 with 100,000 iterations.
- **Encryption**: AES-GCM (256-bit).
- **Decryption**: Keys exist only in volatile memory (`#sessionKey`) and are never stored in plaintext in `localStorage`.

> **⚠️ DISCLAIMER**: While VibeAI uses robust encryption, it is a client-side SDK. The security of your keys depends on the physical security of the device and the integrity of the browser environment. Always encourage users to use the **"Enable Encryption"** toggle in the config modal.

---

## 📄 Complete Implementation Example

This boilerplate combines VibeAI with Markdown rendering and a clean, bento-style layout.

```html
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>VibeAI Production Demo</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/github-markdown-css/5.5.1/github-markdown.min.css">
    <script src="https://cdn.jsdelivr.net/npm/marked/marked.min.js"></script>
    <style>
        body { background: #f4f4f7; }
        .markdown-body { background: transparent !important; font-size: 14px; }
        .thought { border-left: 2px solid #e2e8f0; padding-left: 1rem; color: #64748b; font-style: italic; margin-bottom: 1rem; font-size: 13px; }
    </style>
</head>
<body class="h-screen flex flex-col p-4">

    <!-- Header -->
    <header class="max-w-4xl w-full mx-auto flex justify-between items-center mb-4">
        <h1 class="text-xl font-bold text-slate-800">VibeAI <span class="text-blue-500">v5.4</span></h1>
        <div class="flex gap-2">
            <select id="m-select" class="border rounded-lg px-3 py-1 text-sm bg-white outline-none"></select>
            <button id="cfg-btn" class="bg-white border rounded-lg px-3 py-1 text-sm font-semibold shadow-sm hover:bg-slate-50">⚙️ Config</button>
        </div>
    </header>

    <!-- Chat Area -->
    <main id="chat" class="max-w-4xl w-full mx-auto flex-1 overflow-y-auto space-y-4 mb-4"></main>

    <!-- Input Area -->
    <footer class="max-w-4xl w-full mx-auto bg-white rounded-2xl shadow-lg p-2 flex gap-2">
        <input id="prompt" type="text" placeholder="Ask anything..." class="flex-1 px-4 py-2 outline-none">
        <button id="send" class="bg-blue-600 text-white px-6 py-2 rounded-xl font-bold">Send</button>
    </footer>

    <script type="module">
        import { vibeAI } from 'https://unpkg.com/vibe-ai-c@5.4.0';

        vibeAI.init({ setupBtnId: 'cfg-btn' });
        vibeAI.bindSelect('m-select');

        const chat = document.getElementById('chat');
        const prompt = document.getElementById('prompt');
        const sendBtn = document.getElementById('send');

        async function handleSend() {
            const val = prompt.value.trim();
            if (!val) return;
            prompt.value = '';

            // Render User Message
            chat.innerHTML += `<div class="bg-slate-200 self-end ml-auto px-4 py-2 rounded-2xl max-w-[80%] text-sm">${val}</div>`;

            // Prep AI Bubble
            const aiId = 'ai-' + Date.now();
            chat.innerHTML += `
                <div id="${aiId}" class="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 max-w-[90%]">
                    <div class="thought hidden"></div>
                    <div class="markdown-body">...</div>
                </div>`;
            
            const aiCard = document.getElementById(aiId);
            const tDiv = aiCard.querySelector('.thought');
            const cDiv = aiCard.querySelector('.markdown-body');
            
            let fullContent = "";
            let fullThought = "";

            try {
                const inst = vibeAI.getInstance('m-select');
                const stream = inst.streamChat({ messages: [{ role: 'user', content: val }] });

                for await (const chunk of stream) {
                    if (chunk.type === 'thought') {
                        tDiv.classList.remove('hidden');
                        fullThought += chunk.delta;
                        tDiv.innerText = fullThought;
                    }
                    if (chunk.type === 'content') {
                        fullContent += chunk.delta;
                        cDiv.innerHTML = marked.parse(fullContent);
                    }
                }
            } catch (e) {
                cDiv.innerHTML = `<span class="text-red-500">❌ ${e.message}</span>`;
            }
            chat.scrollTop = chat.scrollHeight;
        }

        sendBtn.onclick = handleSend;
        prompt.onkeydown = (e) => e.key === 'Enter' && handleSend();
    </script>
</body>
</html>
```

## 💎 Key Decisions in v5.4

- **Consolidated Gate**: The `unlockGate()` method replaces two separate modals, reducing DOM bloat by 40%.
- **Lazy Status**: Provider health (`✅`/`❌`) is updated reactively during real chat attempts, saving unnecessary pings to the API.
- **Diagnostic Hints**: Automatic detection of missing `/v1` in URLs or missing `sk-` in keys provides immediate developer feedback without manual debugging.
- **Nuclear Reset**: Added a safety valve for forgotten passwords, allowing users to wipe encrypted keys and re-configure without losing app history.
