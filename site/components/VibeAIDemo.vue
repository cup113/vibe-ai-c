<template>
    <div class="vibeai-demo">
        <h1>VibeAI UI Demo</h1>
        <p>
            This demo showcases the VibeAI UI component for managing AI
            providers and models.
        </p>

        <div class="demo-controls">
            <button @click="addExampleProvider" class="demo-button">
                Add Example Provider
            </button>
            <button @click="openSettings" class="demo-button">
                Open Settings
            </button>
            <button @click="refreshModels" class="demo-button">
                Refresh Models
            </button>
        </div>

        <div class="demo-note">
            <p>
                <strong>注意：</strong> UI
                将出现在下方。您可以添加供应商、编辑信息和管理模型。
            </p>
            <p>
                <strong>Note:</strong> The UI will appear below. You can add
                providers, edit them, and manage models.
            </p>
        </div>

        <div id="vibeai-ui-container"></div>
    </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted } from "vue";
// 导入 VibeAI 库 - 需要先构建库
import VibeAI from "../../dist/vibe-ai.es.js";
import type { ProviderMeta } from "../../dist/types/main.d.js";

let vibeAI: any = null;

onMounted(() => {
    try {
        // 创建 VibeAI 实例
        vibeAI = new VibeAI();
        // 初始化 UI
        vibeAI.init(document.querySelector("#vibeai-ui-container"));
        console.log("VibeAI initialized");

        // 可选：添加示例供应商
        addExampleProvider();
    } catch (error) {
        console.error("Failed to initialize VibeAI:", error);
        alert(
            'Failed to load VibeAI library. Please ensure you have built the library by running "npm run build" in the project root.',
        );
    }
});

onUnmounted(() => {
    // 清理：移除 UI 容器（可选）
    const container = document.querySelector(".vibeai-container");
    if (container) {
        container.remove();
    }
});

function addExampleProvider() {
    if (!vibeAI) return;

    const exampleProvider: ProviderMeta = {
        id: "openai-demo-" + Date.now(),
        name: "OpenAI Demo",
        description: "Example OpenAI provider for demonstration",
        baseUrl: "https://api.openai.com/v1",
        apiKey: "sk-demo-key-not-real",
    };

    try {
        vibeAI.addProvider(exampleProvider);
    } catch (error) {
        console.error("Failed to add provider:", error);
    }
}

function openSettings() {
    if (!vibeAI) return;
    // 通过点击设置按钮打开设置界面
    const settingsButton = document.querySelector(".vibeai-button-primary");
    if (settingsButton && settingsButton instanceof HTMLElement) {
        settingsButton.click();
    }
}

function refreshModels() {
    if (!vibeAI) return;
    // 刷新所有供应商的模型列表
    const providers = vibeAI.getProviders();
    providers.forEach((provider: any) => {
        provider.requestModels?.();
    });
}
</script>

<style>
.vibeai-demo {
    padding: 24px;
    max-width: 1200px;
    margin: 0 auto;
}

.demo-controls {
    display: flex;
    gap: 12px;
    margin: 20px 0;
}

.demo-button {
    padding: 10px 16px;
    background-color: #007bff;
    color: white;
    border: none;
    border-radius: 4px;
    cursor: pointer;
    font-size: 14px;
    transition: background-color 0.2s;
}

.demo-button:hover {
    background-color: #0056b3;
}

.demo-note {
    background-color: #f8f9fa;
    border-left: 4px solid #007bff;
    padding: 12px 16px;
    margin-bottom: 20px;
    border-radius: 4px;
    font-size: 14px;
}

#vibeai-ui-container {
    border: 1px solid #e9ecef;
    border-radius: 8px;
    padding: 20px;
    background-color: #fff;
    min-height: 400px;
}
</style>
