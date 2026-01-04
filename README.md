# # VibeAI v4.0 - Orchestrator SDK

VibeAI is a zero-dependency, browser-based AI management SDK. It handles multiple LLM providers (OpenAI, DeepSeek, Gemini, etc.), secure API key storage (AES-GCM), and complex task orchestration like concurrent batch processing.

### 📦 Installation (Recommended)

For the most stable and optimized experience, always import from **unpkg**:

```javascript
import { vibeAI } from 'https://unpkg.com/vibe-ai-c@4.0.0';
```

---

## 🏗 Core Architecture

VibeAI v4.0 follows a three-tier hierarchy:

1. **`vibeAI` (The Manager)**: Handles global configuration, UI modal rendering, encryption, and provider persistence.
2. **`VibeInstance` (The Context)**: A bound interface to a specific UI element (e.g., a dropdown selector). It manages its own `AbortController` and state.
3. **`VibeBatch` (The Orchestrator)**: Handles high-concurrency tasks, retries, and progress tracking.

---

## 🛠 Quick Start

### 1. Initialization and UI Binding

Bind the SDK to your UI elements. VibeAI will automatically populate selects and handle focus-safe updates.

```html
<!-- HTML -->
<button id="settings-btn">Open AI Settings</button>
<select id="chat-model-selector"></select>

<script type="module">
    import { vibeAI } from 'https://unpkg.com/vibe-ai-c@4.0.0';

    await vibeAI.init({ setupBtnId: 'settings-btn' });
    // Bind a selector to manage model choices
    vibeAI.bindModelSelect('chat-model-selector');
</script>
```

### 2. Single Chat (Simple vs Stream)

Use an **Instance** to perform chat operations.

```javascript
const instance = vibeAI.getInstance('chat-model-selector');

// A. Simple Ask (Returns string)
const response = await instance.ask("What is the capital of France?");
console.log(response);

// B. Streaming Chat
const stream = await instance.chat({ 
    messages: [{ role: 'user', content: 'Write a poem.' }] 
}, { stream: true });

for await (const chunk of stream) {
    process.stdout.write(chunk); // UI: update your text container here
}
```

### 3. Concurrent Batch Processing (Orchestrator)

Process hundreds of tasks with built-in concurrency limits and retries.

```javascript
const batch = vibeAI.createBatch('chat-model-selector', {
    concurrency: 5, // Process 5 tasks at a time
    retry: 2        // Retry failed tasks twice
});

const tasks = ["Summarize A", "Summarize B", "Summarize C"];
tasks.forEach(t => batch.add(t));

const results = await batch.run((done, total, last) => {
    console.log(`Progress: ${done}/${total} | Success: ${last.success}`);
});
```

---

## 🖼 Vision Support (Multimodal)

VibeAI provides a helper to convert `File` objects into LLM-compatible vision payloads.

```javascript
const fileInput = document.querySelector('input[type="file"]');
const imagePart = await VibeAI.fileToVisionPayload(fileInput.files[0]);

const instance = vibeAI.getInstance('chat-model-selector');
await instance.chat({
    messages: [{
        role: 'user',
        content: [
            { type: 'text', text: 'What is in this image?' },
            imagePart
        ]
    }]
});
```

---

## 📖 API Reference for LLMs

### `vibeAI` Methods

- `init({ setupBtnId: string })`: Initializes storage and binds the settings button.
- `bindModelSelect(elementId: string)`: Automatically populates a `<select>` and persists its choice.
- `getInstance(id: string): VibeInstance`: Returns a controlled instance for a specific selector.
- `createBatch(instanceId: string, options: {concurrency, retry}): VibeBatch`: Creates a batch processor.
- `static fileToVisionPayload(file: File): Promise<object>`: Converts File to OpenAI Vision format.

### `VibeInstance` Methods

- `chat(payload: object, options: {stream: boolean})`: Returns `Promise<JSON>` or `AsyncGenerator<string>`.
- `ask(prompt: string)`: Convenience method for quick text prompts.
- `abort()`: Aborts the current active request for this instance.

### `VibeBatch` Methods

- `add(promptOrPayload: string|object)`: Enqueues a task.
- `run(onProgress: function)`: Executes tasks. Callback returns `(done, total, lastResult)`.

---

## 🛡 Security & Privacy

- **Zero External Dependencies**: No tracking, no third-party scripts.
- **Optional Encryption**: Uses **AES-GCM (Web Crypto API)** to encrypt API keys locally. Keys are never sent to any server except the AI provider's endpoint.
- **Local Persistence**: All configurations are stored in `localStorage` under `vibe_ai_v3_config`.

---

## 🧩 Comprehensive Integration Example

```javascript
import { vibeAI } from 'https://unpkg.com/vibe-ai-c@4.0.0';

async function main() {
    // 1. Setup
    await vibeAI.init({ setupBtnId: 'ai-config-btn' });
    vibeAI.bindModelSelect('primary-selector');

    const appInstance = vibeAI.getInstance('primary-selector');

    // 2. High-level usage
    try {
        const result = await appInstance.ask("System check: Online.");
        console.log("AI Status:", result);
    } catch (err) {
        console.error("Initialization failed:", err.message);
        // Tips: Health Check in UI will show specific HTTP error codes
    }

    // 3. Automated Batching
    document.getElementById('batch-process-btn').onclick = async () => {
        const orchestrator = vibeAI.createBatch('primary-selector', { concurrency: 3 });

        ['Task 1', 'Task 2', 'Task 3'].forEach(job => orchestrator.add(job));

        await orchestrator.run((done, total) => {
            document.getElementById('progress-bar').style.width = `${(done/total)*100}%`;
        });
    };
}

main();
```

*Focus on UX. Protect the Input. Master the Stream.*
