import { createApp, type App } from 'vue'
import { createPinia } from 'pinia'
import './index.css'
import SettingsModal from './SettingsModal.vue'
import ModelSelector from './ModelSelector.vue'
import ChatBox from './ChatBox.vue'
import ChatRenderer from './ChatRenderer.vue'

const pinia = createPinia()
const components = {
  modelSelectors: new Map<string, App<Element>>(),
  chatBoxes: new Map<string, App<Element>>(),
  chatRenderers: new Map<string, App<Element>>(),
}

function init(elSettingsModal?: string | Element) {
  const app = createApp(SettingsModal).use(pinia)

  if (!elSettingsModal) {
    const el = document.createElement('div')
    document.body.appendChild(el)
    app.mount(el)
  } else {
    app.mount(elSettingsModal)
  }
}

function bind(target: {
  id: string
  modelSelector?: string | Element
  chatBox?: string | Element
  chatRenderer?: string | Element
}) {
  const { id, modelSelector, chatBox, chatRenderer } = target

  if (modelSelector) {
    const app = createApp(ModelSelector, { id }).use(pinia)
    components.modelSelectors.set(id, app)
    app.mount(modelSelector)
  }

  if (chatBox) {
    const app = createApp(ChatBox, { id }).use(pinia)
    components.chatBoxes.set(id, app)
    app.mount(chatBox)
  }

  if (chatRenderer) {
    const app = createApp(ChatRenderer, { id }).use(pinia)
    components.chatRenderers.set(id, app)
    app.mount(chatRenderer)
  }
}

const VibeAI = {
  init,
  bind,
}

export default VibeAI
