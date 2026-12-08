import { useEffect } from 'react';

export type KeyboardShortcutMap = Record<string, (event: KeyboardEvent) => void>;

function isTypingTarget(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) return false;
  const tagName = target.tagName;
  if (tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT') {
    return true;
  }
  return target.isContentEditable;
}

/**
 * Registers case-insensitive keyboard shortcuts while ignoring events fired
 * inside editable form controls.
 */
export function useKeyboardShortcuts(shortcuts: KeyboardShortcutMap, enabled = true): void {
  useEffect(() => {
    if (!enabled) return undefined;

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || document.querySelector('[role="dialog"][aria-modal="true"]'))
        return;
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      if (isTypingTarget(event.target) && event.key !== 'Escape') {
        return;
      }

      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      const handler = shortcuts[key] ?? shortcuts[event.key];
      if (handler) {
        handler(event);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [shortcuts, enabled]);
}
