<script setup lang="ts">
import { ref, watchEffect } from 'vue'
import { useStore } from '@/stores/store'
import { VibeAIProvider } from '@/core/provider'

const store = useStore()
const activeTab = ref<'general' | 'providers' | 'sync' | 'stats'>('general')

watchEffect(() => {
  const theme = store.preferences.theme
  const isDark =
    theme === 'dark' ||
    (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.classList.toggle('dark', isDark)
})

// --- Provider 管理逻辑 ---
const editingProvider = ref<any>(null)
const isTesting = ref(false)

const startAddProvider = () => {
  editingProvider.value = {
    meta: { id: crypto.randomUUID(), name: '', baseUrl: '', apiKey: '' },
    models: [],
  }
}

const saveProvider = () => {
  if (!editingProvider.value.meta.name || !editingProvider.value.meta.baseUrl) return
  const index = store.providers.data.value.findIndex(
    (p) => p.meta.id === editingProvider.value.meta.id,
  )
  const newInstance = new VibeAIProvider(editingProvider.value.meta)

  if (index > -1) store.providers.data.value[index] = newInstance
  else store.providers.data.value.push(newInstance)

  editingProvider.value = null
}

const syncModels = async (provider: VibeAIProvider) => {
  isTesting.value = true
  try {
    const models = await provider.requestModels()
    provider.models = models
    // 强制触发持久化更新
    store.providers.data.value = [...store.providers.data.value]
    alert(`成功同步 ${models.length} 个模型`)
  } catch (e) {
    alert('同步失败，请检查 API Key 或 Base URL')
  } finally {
    isTesting.value = false
  }
}

const removeProvider = (id: string) => {
  if (confirm('确定删除此提供者吗？')) {
    store.providers.data.value = store.providers.data.value.filter((p) => p.meta.id !== id)
  }
}

// --- WebDAV 逻辑 (省略部分重复逻辑，保持精简) ---
const isSyncing = ref(false)
const backupList = ref<Record<number, any>>({})
const loadBackups = async () => {
  if (!store.preferences.webDAV.enabled) return
  isSyncing.value = true
  try {
    backupList.value = await store.getBackupList('web')
  } finally {
    isSyncing.value = false
  }
}
</script>

<template>
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/80 backdrop-blur-md p-4 text-zinc-900 dark:text-zinc-100 font-sans"
  >
    <div
      class="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 w-full max-w-5xl h-[85vh] rounded-2xl overflow-hidden flex shadow-2xl"
    >
      <!-- Sidebar: 极简高对比度 -->
      <nav
        class="w-48 bg-zinc-50 dark:bg-zinc-950 border-r border-zinc-200 dark:border-zinc-800 flex flex-col p-6"
      >
        <div class="mb-10 text-xl font-black tracking-tighter">VIBE AI</div>
        <div class="space-y-1 flex-1">
          <button
            v-for="(label, tab) in {
              general: '⚙️ 偏好',
              providers: '🔌 模型',
              sync: '☁️ 同步',
              stats: '📊 统计',
            }"
            :key="tab"
            @click="activeTab = tab"
            :class="[
              'w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-bold transition-all',
              activeTab === tab
                ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900'
                : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white',
            ]"
          >
            {{ label }}
          </button>
        </div>
        <button
          @click="$emit('close')"
          class="mt-auto px-3 py-2 text-sm font-bold text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg transition-colors text-left"
        >
          ✕ 关闭设置
        </button>
      </nav>

      <!-- Main Content -->
      <main class="flex-1 overflow-y-auto p-10 custom-scrollbar bg-white dark:bg-zinc-900">
        <!-- General: 偏好 -->
        <section v-if="activeTab === 'general'" class="max-w-2xl space-y-10">
          <div>
            <h2 class="text-3xl font-black mb-2">基本设置</h2>
            <p class="text-zinc-500">定制你的全局交互逻辑</p>
          </div>

          <div class="grid grid-cols-2 gap-8">
            <div class="space-y-3">
              <label class="text-xs font-black uppercase tracking-widest text-zinc-400"
                >界面语言</label
              >
              <select
                v-model="store.preferences.lang"
                class="w-full bg-zinc-100 dark:bg-zinc-800 border-none rounded-xl p-3 font-bold outline-none ring-2 ring-transparent focus:ring-zinc-500 transition-all"
              >
                <option value="zh-CN">简体中文</option>
                <option value="en-US">English</option>
              </select>
            </div>
            <div class="space-y-3">
              <label class="text-xs font-black uppercase tracking-widest text-zinc-400"
                >外观主题</label
              >
              <div class="flex p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl">
                <button
                  v-for="t in ['light', 'dark', 'system']"
                  :key="t"
                  @click="store.preferences.theme = t"
                  :class="[
                    'flex-1 py-2 rounded-lg text-xs font-bold capitalize transition-all',
                    store.preferences.theme === t
                      ? 'bg-white dark:bg-zinc-700 shadow-sm'
                      : 'text-zinc-500',
                  ]"
                >
                  {{ t }}
                </button>
              </div>
            </div>
          </div>

          <div class="space-y-4">
            <label class="text-xs font-black uppercase tracking-widest text-zinc-400"
              >系统提示词库</label
            >
            <div class="space-y-2">
              <div
                v-for="(prompt, idx) in store.preferences.systemPrompts"
                :key="idx"
                class="flex gap-2"
              >
                <input
                  v-model="store.preferences.systemPrompts[idx]"
                  class="flex-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl p-3 text-sm outline-none"
                />
                <button
                  @click="store.preferences.systemPrompts.splice(idx, 1)"
                  class="p-3 text-zinc-400 hover:text-red-500"
                >
                  🗑️
                </button>
              </div>
              <button
                @click="store.preferences.systemPrompts.push('')"
                class="w-full py-3 border-2 border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl text-zinc-400 font-bold hover:border-zinc-400 hover:text-zinc-600 transition-all"
              >
                + 新增提示词条目
              </button>
            </div>
          </div>
        </section>

        <!-- Providers: 模型绑定 (重点更新) -->
        <section v-if="activeTab === 'providers'" class="space-y-8">
          <div class="flex justify-between items-center">
            <div>
              <h2 class="text-3xl font-black mb-2">模型提供者</h2>
              <p class="text-zinc-500">连接 OpenAI, DeepSeek 或本地 Ollama</p>
            </div>
            <button
              @click="startAddProvider"
              class="px-6 py-3 bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 rounded-xl font-black text-sm hover:scale-105 transition-transform"
            >
              + 添加 Provider
            </button>
          </div>

          <!-- Provider Edit Form (Inline) -->
          <div
            v-if="editingProvider"
            class="p-8 border-2 border-zinc-900 dark:border-white rounded-2xl space-y-6 animate-in slide-in-from-top-4 duration-300"
          >
            <div class="grid grid-cols-2 gap-6">
              <div class="space-y-2">
                <label class="text-xs font-black text-zinc-400 uppercase">名称</label>
                <input
                  v-model="editingProvider.meta.name"
                  placeholder="例如: DeepSeek 官方"
                  class="w-full bg-zinc-100 dark:bg-zinc-800 p-3 rounded-lg outline-none"
                />
              </div>
              <div class="space-y-2">
                <label class="text-xs font-black text-zinc-400 uppercase"
                  >基础地址 (Base URL)</label
                >
                <input
                  v-model="editingProvider.meta.baseUrl"
                  placeholder="https://api..."
                  class="w-full bg-zinc-100 dark:bg-zinc-800 p-3 rounded-lg outline-none"
                />
              </div>
              <div class="col-span-2 space-y-2">
                <label class="text-xs font-black text-zinc-400 uppercase">API Key</label>
                <input
                  v-model="editingProvider.meta.apiKey"
                  type="password"
                  placeholder="sk-..."
                  class="w-full bg-zinc-100 dark:bg-zinc-800 p-3 rounded-lg outline-none"
                />
              </div>
            </div>
            <div class="flex gap-3">
              <button
                @click="saveProvider"
                class="px-8 py-3 bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 rounded-xl font-black text-sm"
              >
                保存配置
              </button>
              <button
                @click="editingProvider = null"
                class="px-8 py-3 bg-zinc-100 dark:bg-zinc-800 rounded-xl font-black text-sm"
              >
                取消
              </button>
            </div>
          </div>

          <!-- Provider List -->
          <div class="grid gap-4">
            <div
              v-for="provider in store.providers.data.value"
              :key="provider.meta.id"
              class="group p-6 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-2xl flex items-center justify-between hover:border-zinc-400 dark:hover:border-zinc-600 transition-all"
            >
              <div class="flex items-center gap-5">
                <div
                  class="w-12 h-12 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-full flex items-center justify-center font-black text-xl shadow-sm"
                >
                  {{ provider.meta.name[0] }}
                </div>
                <div>
                  <h3 class="font-black text-lg">{{ provider.meta.name }}</h3>
                  <div class="flex items-center gap-3 mt-1">
                    <span
                      class="text-[10px] px-2 py-0.5 bg-zinc-200 dark:bg-zinc-800 rounded font-bold uppercase"
                      >{{ provider.models.length }} 模型</span
                    >
                    <span class="text-xs text-zinc-400 truncate max-w-[200px]">{{
                      provider.meta.baseUrl
                    }}</span>
                  </div>
                </div>
              </div>
              <div class="flex gap-2">
                <button
                  @click="syncModels(provider)"
                  :disabled="isTesting"
                  class="p-3 hover:bg-white dark:hover:bg-zinc-800 rounded-xl transition-colors"
                  title="同步模型列表"
                >
                  {{ isTesting ? '⏳' : '🔄' }}
                </button>
                <button
                  @click="editingProvider = JSON.parse(JSON.stringify(provider))"
                  class="p-3 hover:bg-white dark:hover:bg-zinc-800 rounded-xl transition-colors"
                >
                  ✏️
                </button>
                <button
                  @click="removeProvider(provider.meta.id)"
                  class="p-3 hover:bg-red-50 dark:hover:bg-red-500/10 text-red-500 rounded-xl transition-colors"
                >
                  🗑️
                </button>
              </div>
            </div>
          </div>
        </section>

        <!-- Sync & Stats (保持精简) -->
        <section v-if="activeTab === 'sync'" class="max-w-2xl space-y-8">
          <div
            class="flex justify-between items-center bg-zinc-900 dark:bg-white p-8 rounded-3xl text-white dark:text-zinc-900"
          >
            <div>
              <h3 class="text-2xl font-black">云端同步</h3>
              <p class="opacity-60 text-sm">使用 WebDAV 保护你的数据</p>
            </div>
            <button
              @click="store.preferences.webDAV.enabled = !store.preferences.webDAV.enabled"
              :class="[
                'px-6 py-2 rounded-full font-black text-xs transition-all',
                store.preferences.webDAV.enabled
                  ? 'bg-green-500 text-white'
                  : 'bg-zinc-700 text-zinc-400',
              ]"
            >
              {{ store.preferences.webDAV.enabled ? '已开启' : '已禁用' }}
            </button>
          </div>
          <!-- WebDAV Form (略) -->
        </section>
      </main>
    </div>
  </div>
</template>

<style scoped>
.custom-scrollbar::-webkit-scrollbar {
  width: 6px;
}
.custom-scrollbar::-webkit-scrollbar-track {
  background: transparent;
}
.custom-scrollbar::-webkit-scrollbar-thumb {
  background: #d4d4d8;
  border-radius: 10px;
}
.dark .custom-scrollbar::-webkit-scrollbar-thumb {
  background: #3f3f46;
}

@keyframes slide-in-top {
  from {
    transform: translateY(-10px);
    opacity: 0;
  }
  to {
    transform: translateY(0);
    opacity: 1;
  }
}
.animate-in {
  animation: slide-in-top 0.2s ease-out;
}
</style>
