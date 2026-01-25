# VibeAI - Agent Guidelines

## Project Overview

VibeAI v6.0.0 (WIP) 是一个基于 Vue 3 + TypeScript + Vite 构建的浏览器端 AI SDK，包含 UI 管理工具。它支持 OpenAI 兼容协议，采用零运行时依赖设计，提供完整的 AI 对话界面和模型管理功能。

## Build Commands

### Development
```bash
pnpm dev          # 启动开发服务器，端口 5175，自动打开浏览器
```

### Build
```bash
pnpm build        # 构建所有分发文件（ES、UMD、IIFE 格式）
pnpm build-only   # 仅执行构建（不进行类型检查）
pnpm type-check   # 仅执行 TypeScript 类型检查
```

### Preview
```bash
pnpm preview      # 预览生产构建
```

### Testing
```bash
pnpm test:unit    # 运行 Vitest 单元测试
```

### Code Quality
```bash
pnpm lint         # 运行 ESLint 并自动修复
pnpm format       # 使用 Prettier 格式化代码
```

## Project Structure
```
src/
├── main.ts              # 库主入口点，导出 Vue 组件绑定函数
├── index.css           # 全局 Tailwind CSS 样式
├── core/               # 核心 AI 功能模块
│   ├── main.ts         # VibeAI 核心编排器
│   ├── model.ts        # AI 模型类，处理聊天补全
│   ├── payload.ts      # 负载构造和管理
│   ├── provider.ts     # 提供商 API 交互
│   ├── completion.ts   # 流式/非流式补全处理
│   ├── batch.ts        # 批处理工具
│   └── event-listener.ts # 事件处理系统
├── stores/             # 状态管理
│   └── store.ts        # Pinia store，管理提供商、偏好设置、统计等
├── components/         # Vue 组件
│   ├── SettingsModal.vue   # 设置模态框
│   ├── ModelSelector.vue   # 模型选择器
│   ├── ChatBox.vue         # 聊天输入框
│   └── ChatRenderer.vue    # 聊天渲染器
└── __tests__/          # 单元测试目录
```

## Code Style Guidelines

### TypeScript Configuration

- 目标：ES2020
- 严格模式启用
- 禁止未使用的局部变量和参数
- 使用 ES 模块和打包器解析
- Vue 组合式 API 风格

### Imports

- 使用 ES 模块导入
- 导入分组：外部库 → 内部模块 → 类型导入
- 类型导入使用 `import type`
- 路径别名 `@/` 指向 `src/`
- 示例：
```typescript
import { defineStore } from 'pinia'
import { VibeAIProvider } from '@/core/provider.js'
import type { VibeAIPayloadOptions } from '@/core/payload.js'
```

### Vue 组件规范

- 使用 Vue 3 组合式 API (`<script setup>`)
- 组件名称使用 PascalCase
- Props 使用 TypeScript 类型定义
- 使用 `defineStore` 创建 Pinia store
- 响应式数据使用 `ref`、`computed`、`reactive`
- 示例：

```vue
<script setup lang="ts">
import { ref } from 'vue'

const props = defineProps<{
  id: string
}>()

const count = ref(0)
</script>

<template>
  <div>{{ props.id }}: {{ count }}</div>
</template>
```

### Naming Conventions

- **类**: PascalCase 带 `VibeAI` 前缀（如 `VibeAIModel`、`VibeAIProvider`）
- **接口/类型**: PascalCase（如 `ModelDefinition`、`ProviderMeta`）
- **Vue 组件**: PascalCase（如 `SettingsModal`、`ChatBox`）
- **方法/函数**: camelCase
- **变量/属性**: camelCase
- **常量**: UPPER_SNAKE_CASE
- **Pinia store**: 使用 `use` 前缀（如 `useStore`）

### Formatting

- 2 空格缩进
- 必须使用分号
- 字符串使用单引号
- 多行对象/数组使用尾随逗号
- 最大行长度：约 100 字符
- 控制结构的大括号在同一行

### Error Handling

- 异步操作使用 `try/catch`
- 抛出描述性错误信息
- 处理 fetch 错误和状态码
- 使用 AbortController 设置请求超时
- 示例：

```typescript
try {
  const response = await fetch(url, options)
  if (!response.ok) throw new Error(`API_ERROR: ${response.status}`)
  return await response.json()
} catch (err) {
  // 更新本地状态并重新抛出或处理
  throw err
}
```

### Type Definitions

- 公共 API 使用 TypeScript 接口
- 类型与实现分开导出
- 公共方法使用描述性 JSDoc 注释
- 示例：
```typescript
/**
 * 表示模型可能支持的能力
 * - "reasoning": 模型可以执行推理任务
 * - "image-input": 模型可以接受图像输入
 */
export type ModelCapability = "reasoning" | "image-input"
```

### Event System

- 使用 `EventListener` 类进行事件处理
- 为每个事件定义回调类型
- 支持事件注册的链式 API
- 示例：
```typescript
public on<K extends keyof VibeAICompletionCallbacks>(
  event: K,
  fn: VibeAICompletionCallbacks[K],
): this {
  this.eventListener.on(event, fn)
  return this
}
```

### State Management (Pinia)

- 使用 Pinia 进行状态管理
- Store 定义在 `src/stores/` 目录
- 使用 `useIDBKeyval` 进行 IndexedDB 持久化
- 示例：
```typescript
export const useStore = defineStore('store', () => {
  const { data: providers } = useIDBKeyval('vibe-ai-c-providers', [])
  
  return { providers }
})
```

### Styling (Tailwind CSS)

- 使用 Tailwind CSS v4 进行样式设计
- 通过 `@tailwindcss/vite` 插件集成
- 全局样式在 `src/index.css` 中定义
- 使用实用类优先的方法

### Security Practices

- 实现请求超时（默认：15秒）
- 验证输入参数
- 清理用户提供的数据

### Browser Compatibility

- 目标现代浏览器（ES2020+）
- 使用所有主流浏览器可用的 Web API
- 避免 Node.js 特定 API
- 在 Chrome、Firefox、Safari 中测试

## Testing

项目使用 Vitest 进行单元测试：

```bash
pnpm test:unit    # 运行所有测试
```

测试配置：
1. 使用 `@vue/test-utils` 测试 Vue 组件
2. 使用 `jsdom` 模拟浏览器环境
3. 使用 `@vitest/eslint-plugin` 集成 ESLint
4. 测试文件位于 `src/__tests__/` 目录

## Distribution Builds
项目构建三种格式：
1. **ES Module** (`vibeai.es.js`) - 用于现代打包器
2. **IIFE** (`vibeai.iife.js`) - 用于直接浏览器使用
3. **UMD** (`vibeai.umd.js`) - 用于兼容性

所有构建都包含 sourcemap，并在适当时进行压缩。

## Development Workflow
1. 运行 `pnpm dev` 进行开发
2. 编辑 `src/` 中的文件
3. 实时检查 TypeScript 错误
4. 使用 `index.html` 进行测试（自动打开）
5. 提交前运行 `pnpm build`
6. 运行 `pnpm lint` 和 `pnpm format` 确保代码质量
7. 运行 `pnpm test:unit` 确保测试通过

## Commit Guidelines

- 使用描述性提交信息
- 适用时引用问题编号
- 保持提交专注于单一变更
- 提交前测试构建
- 发布时更新 `package.json` 中的版本

## Dependencies

- **运行时依赖**:
  - `vue` ^3.5.26
  - `pinia` ^3.0.4
  - `@vueuse/integrations` ^14.1.0
  - `idb-keyval` 6
  - `tailwindcss` ^4.1.18

- **开发依赖**:
  - `typescript` ~5.9.3
  - `vite` ^7.3.1
  - `@vitejs/plugin-vue` ^6.0.3
  - `@tailwindcss/vite` ^4.1.18
  - `vue-tsc` ^3.2.2
  - `vitest` ^4.0.17
  - `@vue/test-utils` ^2.4.6
  - `eslint` ^9.39.2
  - `prettier` 3.8.1

## Package Management

- 主要使用 **pnpm**（`pnpm-lock.yaml`）
- 无 peer 依赖

## File Organization
- 源代码在 `src/`
- 构建输出在 `dist/`
- 配置文件在根目录
- 测试文件在 `src/__tests__/`
- 公共资源在 `public/`

## Notes for AI Agents

- 这是浏览器专用库 - 避免 Node.js API
- 专注于最小化、高性能代码
- 保持与 OpenAI API 的向后兼容性
- 保持包体积小
- 使用现代 JavaScript 功能（ES2020+）
- 彻底记录公共 API
- 遵循代码库中的现有模式
- 当前为 WIP 状态，API 可能发生变化
- 使用 Vue 3 组合式 API 和 TypeScript 最佳实践
