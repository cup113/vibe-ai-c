# VibeAI (v3.3)

VibeAI 是一个极简的、面向浏览器的多供应商 AI SDK 与 UI 管理工具。它专为希望在不引入大型框架（如 React/Vue）的情况下，快速在浏览器环境集成多模型 AI 能力的开发者设计。

## 核心特性

- **零依赖 ESM**：纯 JavaScript 实现，无任何外部库依赖。
- **增强安全性**：可选的 **AES-GCM (Web Crypto API)** 加密，使用主密码保护本地存储的 API Key。
- **多实例绑定**：支持将多个 `<select>` 元素绑定到不同的模型实例，并独立持久化其选择状态。
- **智能模型管理**：
  - **上下文搜索**：针对拥有大量模型（>10个）的供应商提供实时搜索过滤。
  - **批量操作**：支持对搜索结果进行“全选/清空”，不影响隐藏的模型。
  - **自动排序**：模型列表按字母顺序排列。
- **高稳定性 UI**：采用颗粒度 DOM 更新策略，在刷新列表或搜索时保持输入框焦点与滚动位置。
- **智能路径逻辑**：自动处理 Base URL，如果请求失败会智能尝试补全 `/v1` 后缀。

## 快速开始

### 1. 引入与初始化
```javascript
import { vibeAI } from './vibe-ai.js';

// 1. 初始化并绑定管理按钮
await vibeAI.init({
  setupBtnId: 'settings-btn' // 点击此按钮打开管理弹窗
});

// 2. 绑定模型选择下拉框（支持多个）
vibeAI.bindModelSelect('chat-model-selector');
```

### 2. 发起对话请求
```javascript
// 必须指定 instanceId（对应 bindModelSelect 的 ID）
const stream = await vibeAI.chat({
  instanceId: 'chat-model-selector',
  messages: [{ role: 'user', content: '你好！' }],
  stream: true
});

for await (const chunk of stream) {
  process.stdout.write(chunk); // 逐字输出
}
```

## API 参考

### `vibeAI.init({ setupBtnId })`
- 初始化 SDK。自动执行从 `v2` 到 `v3` 的配置迁移。
- `setupBtnId`: (可选) 绑定一个 HTML 按钮用于打开管理界面。

### `vibeAI.bindModelSelect(id)`
- 将一个 `<select>` 元素与 VibeAI 状态同步。
- 自动填充用户在设置中勾选的模型资产。
- 状态（用户的选择）会自动持久化。

### `vibeAI.chat(payload)`
- `payload.instanceId`: (必填) 绑定的 Select 元素 ID，用于获取当前选中的模型和供应商。
- `payload.messages`: 标准 OpenAI 消息格式。
- `payload.stream`: 布尔值。为 `true` 时返回 `AsyncGenerator`。

### `vibeAI.openSettings()`
- 编程方式打开供应商管理弹窗。

## 配置规范

- **存储方案**：使用 `vibe_ai_v3_config` 键名存储于 `localStorage`。
- **加密模式**：开启加密后，API Key 以 `ENC:JSON_STR` 格式存储。主密码仅存在于内存会话中（SessionKey）。
- **智能补全**：如果填写的 Base URL 请求失败，SDK 会检查是否缺少 `/v1`。例如：输入 `https://api.example.com` 失败后，会自动尝试 `https://api.example.com/v1`。

## UI 交互逻辑

1. **获取模型**：点击“获取并校验资产”将连接供应商终端。
2. **智能选择**：模型少于 10 个时默认全选；超过 10 个时需用户手动勾选常用模型。
3. **搜索过滤**：在模型列表搜索框输入时，非匹配项会通过 CSS 隐藏，确保不破坏 DOM 树。
4. **加密切换**：点击顶部“锁定”状态可切换明文/加密模式。
