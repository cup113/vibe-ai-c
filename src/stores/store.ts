import { defineStore } from 'pinia'
import { VibeAIProvider } from '@/core/provider.js'
import type { VibeAIPayloadOptions } from '@/core/payload.js'
import { useIDBKeyval } from '@vueuse/integrations/useIDBKeyval'

export const useStore = defineStore('store', () => {
  const { data: providers } = useIDBKeyval('vibe-ai-c-providers', new Array<VibeAIProvider>(), {
    serializer: {
      read: (raw: unknown) =>
        Array.isArray(raw) ? raw.map((p) => VibeAIProvider.fromJSON(p)) : [],
      write: (val: VibeAIProvider[]) => JSON.stringify(val.map((p) => p.toJSON())),
    },
  })
  const { preferences } = usePreferences()

  const { data: conversations } = useIDBKeyval('vibe-ai-c-conversations', new Array<object>())
  const { statistics, updateTokenUsage } = useStatistics()

  const presets: VibeAIPreset[] = [
    { name: 'VibeAI Router Free', baseUrl: 'https://vibeai-router.cup11.top/api/v1' },
    { name: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1' },
    { name: 'DashScope', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1' },
    { name: 'SiliconFlow', baseUrl: 'https://api.siliconflow.cn/v1' },
    { name: 'Ollama', baseUrl: 'http://localhost:11434/v1' },
    { name: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1' },
    { name: 'OpenAI', baseUrl: 'https://api.openai.com/v1' },
    { name: 'Groq', baseUrl: 'https://api.groq.com/openai/v1' },
  ]

  /**
   * Exports platform-independent configuration (providers, preferences) as a Blob.
   */
  function exportPlatformIndependentConfig(): Blob {
    const config = {
      providers: providers.value.map((p) => p.toJSON()),
      preferences: preferences.value,
    }
    return new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' })
  }

  /**
   * Exports platform-dependent configuration (conversations, statistics) as a Blob.
   */
  function exportPlatformDependentConfig(): Blob {
    const config = {
      conversations: conversations.value,
      statistics: statistics.value,
    }
    return new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' })
  }

  /**
   * Imports configuration from a JSON file blob.
   * Integrates providers, preferences, conversations, and statistics.
   * If a key is empty or missing, it is skipped.
   * @param blob - The JSON blob containing configuration data
   */
  async function importConfig(blob: Blob): Promise<void> {
    const text = await blob.text()
    const config = JSON.parse(text)

    if (config.providers && Array.isArray(config.providers) && config.providers.length > 0) {
      providers.value = config.providers.map((p: any) => VibeAIProvider.fromJSON(p))
    }

    if (config.preferences && Object.keys(config.preferences).length > 0) {
      preferences.value = config.preferences
    }

    if (
      config.conversations &&
      Array.isArray(config.conversations) &&
      config.conversations.length > 0
    ) {
      conversations.value = config.conversations
    }

    if (config.statistics && Object.keys(config.statistics).length > 0) {
      statistics.value = config.statistics
    }
  }

  /**
   * Retrieves the list of available backups for a given platform.
   * @param platform - The platform (project) identifier
   * @returns A record mapping timestamps to backup objects containing independent and dependent configs
   */
  async function getBackupList(
    platform: string,
  ): Promise<Record<number, { independent?: any; dependent?: any }>> {
    const { webDAV } = preferences.value
    if (!webDAV.enabled) {
      throw new Error('WebDAV is not enabled')
    }

    const client = createWebDAVClient(webDAV)
    const files = await client.getDirectoryContents(webDAV.path)

    const backupList: Record<number, { independent?: any; dependent?: any }> = {}

    for (const file of files) {
      if (file.type === 'file' && file.basename.startsWith('vibeai-')) {
        const match = file.basename.match(/^vibeai-(?:(\d+)|(.+)-(\d+))\.json$/)
        if (match) {
          const timestamp = parseInt((match[1] as string) || (match[3] as string), 10)
          const isIndependent = !!match[1]
          const filePlatform = match[2]

          if (!backupList[timestamp]) {
            backupList[timestamp] = { independent: null }
          }

          try {
            const response = await client.getFileContents(`${webDAV.path}/${file.basename}`)
            const data = JSON.parse(response as string)

            if (isIndependent) {
              backupList[timestamp].independent = data
            } else if (filePlatform === platform) {
              backupList[timestamp].dependent = data
            }
          } catch (error) {
            console.error(`Failed to parse backup file ${file.basename}:`, error)
          }
        }
      }
    }

    // Filter out entries that don't have independent config
    return backupList
  }

  /**
   * Restores configuration from a specific backup timestamp.
   * @param platform - The platform identifier
   * @param timestamp - The timestamp of the backup to restore
   */
  async function restoreFrom(platform: string, timestamp: number): Promise<void> {
    const { webDAV } = preferences.value
    if (!webDAV.enabled) {
      throw new Error('WebDAV is not enabled')
    }

    const client = createWebDAVClient(webDAV)

    // Load independent config
    const independentFile = `vibeai-${timestamp}.json`
    try {
      const independentResponse = await client.getFileContents(`${webDAV.path}/${independentFile}`)
      const independentConfig = JSON.parse(independentResponse as string)
      await importConfig(
        new Blob([JSON.stringify(independentConfig)], { type: 'application/json' }),
      )
    } catch (error) {
      throw new Error(`Failed to load independent config from ${independentFile}: ${error}`)
    }

    // Load dependent config if available
    const dependentFile = `vibeai-${platform}-${timestamp}.json`
    try {
      const dependentResponse = await client.getFileContents(`${webDAV.path}/${dependentFile}`)
      const dependentConfig = JSON.parse(dependentResponse as string)
      await importConfig(new Blob([JSON.stringify(dependentConfig)], { type: 'application/json' }))
    } catch (error) {
      console.warn(`Dependent config not found or failed to load ${dependentFile}: ${error}`)
    }
  }

  /**
   * Creates a backup of current configuration and uploads to WebDAV.
   * @param platform - The platform identifier
   */
  async function backup(platform: string): Promise<void> {
    const { webDAV } = preferences.value
    if (!webDAV.enabled) {
      throw new Error('WebDAV is not enabled')
    }

    const timestamp = Date.now()
    const client = createWebDAVClient(webDAV)

    // Upload independent config
    const independentBlob = exportPlatformIndependentConfig()
    const independentFile = `vibeai-${timestamp}.json`
    await client.putFileContents(`${webDAV.path}/${independentFile}`, await independentBlob.text())

    // Upload dependent config
    const dependentBlob = exportPlatformDependentConfig()
    const dependentFile = `vibeai-${platform}-${timestamp}.json`
    await client.putFileContents(`${webDAV.path}/${dependentFile}`, await dependentBlob.text())
  }

  /**
   * Creates a WebDAV client instance from preferences.
   */
  function createWebDAVClient(webDAV: VibeAIPreferences['webDAV']) {
    return createClient(webDAV.url, {
      username: webDAV.username,
      password: webDAV.password,
    })
  }

  return {
    providers,
    statistics,
    preferences,
    presets,
    conversations,

    updateTokenUsage,
    exportPlatformIndependentConfig,
    exportPlatformDependentConfig,
    importConfig,
    getBackupList,
    restoreFrom,
    backup,
  }
})

/**
 * VibeArchitect Minimal WebDAV Client
 */
const createClient = (url: string, config: { username: string; password: string }) => {
  const { username, password } = config
  // 预计算 Auth Header，避免重复计算
  const auth = btoa(`${username}:${password}`)
  const authHeader = `Basic ${auth}`

  const request = async (
    path: string,
    options: { headers?: object; method?: string; body?: string } = {},
  ) => {
    // 确保 URL 拼接正确，处理结尾斜杠
    const fullUrl = `${url.replace(/\//, '')}/${path.replace(/^\//, '')}`
    const response = await fetch(fullUrl, {
      ...options,
      headers: {
        Authorization: authHeader,
        ...options.headers,
      },
    })
    if (!response.ok && response.status !== 207) {
      throw new Error(`WebDAV Error: ${response.status} ${response.statusText}`)
    }
    return response
  }

  return {
    async getDirectoryContents(path: string) {
      const res = await request(path, {
        method: 'PROPFIND',
        headers: { Depth: '1' },
      })
      const text = await res.text()
      const parser = new DOMParser()
      const xml = parser.parseFromString(text, 'text/xml')
      const responses = Array.from(xml.querySelectorAll('D\\:response, response'))

      return responses.slice(1).map((node) => {
        const href = node.querySelector('D\\:href, href')!.textContent
        const basename = decodeURIComponent(href.split('/').filter(Boolean).pop() ?? '')
        const isDir = node.querySelector('D\\:collection, collection') !== null
        return { basename, type: isDir ? 'directory' : 'file' }
      })
    },

    async getFileContents(path: string) {
      const res = await request(path, { method: 'GET' })
      return await res.text()
    },

    async putFileContents(path: string, content: string) {
      await request(path, {
        method: 'PUT',
        body: content,
        headers: { 'Content-Type': 'application/json' },
      })
    },
  }
}

function useStatistics() {
  const statistics = useIDBKeyval<VibeAIStatistics>('vibe-ai-c-statistics', {
    created: Date.now(),
    updated: Date.now(),
    token: {
      usage: {
        input: 0,
        output: 0,
      },
      providers: {},
    },
  })

  /**
   * Updates token usage statistics for a specific provider and model.
   * @param providerId - The ID of the provider
   * @param model - The model name
   * @param input - Number of input tokens used
   * @param output - Number of output tokens used
   */
  function updateTokenUsage(providerId: string, model: string, input: number, output: number) {
    statistics.data.value.token.usage.input += input
    statistics.data.value.token.usage.output += output
    statistics.data.value.token.providers[providerId] = statistics.data.value.token.providers[
      providerId
    ] || {
      usage: {
        input: 0,
        output: 0,
      },
      models: {},
    }
    statistics.data.value.token.providers[providerId].models[model] = statistics.data.value.token
      .providers[providerId].models[model] || {
      input: 0,
      output: 0,
    }
    statistics.data.value.token.providers[providerId].models[model]!.input += input
    statistics.data.value.token.providers[providerId].models[model]!.output += output
  }

  return {
    statistics: statistics.data,
    isFinished: statistics.isFinished,
    set: statistics.set,
    updateTokenUsage,
  }
}

function usePreferences() {
  const preferences = useIDBKeyval<VibeAIPreferences>('vibe-ai-c-preferences', {
    lang: 'zh-CN',
    defaultPayloadOptions: {
      temperature: 0.7,
      top_p: 0.95,
      presence_penalty: 0,
      frequency_penalty: 0,
    },
    systemPrompts: [],
    theme: 'system',
    namingModel: undefined,
    webDAV: {
      enabled: false,
      url: '',
      username: '',
      password: '',
      path: '',
      timeout: 10000,
    },
  })

  return {
    preferences: preferences.data,
    isFinished: preferences.isFinished,
    set: preferences.set,
  }
}

/**
 * User preferences configuration for the VibeAI application.
 */
export interface VibeAIPreferences {
  lang: 'zh-CN' | 'en-US'
  defaultPayloadOptions: VibeAIPayloadOptions
  systemPrompts: Array<string>
  theme: 'light' | 'dark' | 'system'
  namingModel?: string
  webDAV: {
    enabled: boolean
    url: string
    username: string
    password: string
    path: string
    timeout: number
  }
}

/**
 * Statistics tracking token usage across providers and models.
 */
export type VibeAIStatistics = {
  created: number
  updated: number
  token: {
    usage: {
      input: number
      output: number
    }
    providers: Record<
      string,
      {
        usage: {
          input: number
          output: number
        }
        models: Record<
          string,
          {
            input: number
            output: number
          }
        >
      }
    >
  }
}

/**
 * Preset configuration for AI providers.
 */
export type VibeAIPreset = {
  name: string
  baseUrl: string
}
