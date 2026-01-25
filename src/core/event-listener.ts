/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
export class EventListener<T extends Record<string, (data: any) => unknown>> {
  private listeners: Map<keyof T, Set<T[keyof T]>> = new Map()

  on<K extends keyof T>(event: K, listener: T[K]): void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set())
    }
    this.listeners.get(event)!.add(listener)
  }

  off<K extends keyof T>(event: K, listener: T[K]): void {
    const eventListeners = this.listeners.get(event)
    if (eventListeners) {
      eventListeners.delete(listener)
      if (eventListeners.size === 0) {
        this.listeners.delete(event)
      }
    }
  }

  emit<K extends keyof T>(event: K, data: Parameters<T[K]>[0]): void {
    const eventListeners = this.listeners.get(event)
    if (eventListeners) {
      eventListeners.forEach((listener) => {
        listener(data)
      })
    }
  }

  clear(event?: keyof T): void {
    if (event !== undefined) {
      this.listeners.delete(event)
    } else {
      this.listeners.clear()
    }
  }
}
