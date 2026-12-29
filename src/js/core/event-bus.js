/**
 * Event bus sederhana untuk komunikasi antar-bagian aplikasi
 * (mis. layout ↔ router) tanpa saling import langsung.
 */
export function createEventBus() {
  const listeners = new Map();
  return {
    on(event, handler) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(handler);
      return () => listeners.get(event)?.delete(handler);
    },
    emit(event, payload) {
      listeners.get(event)?.forEach((handler) => handler(payload));
    },
    clear() {
      listeners.clear();
    },
  };
}

export const eventBus = createEventBus();
