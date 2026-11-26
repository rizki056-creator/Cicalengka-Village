export function isTextInputElement(target: EventTarget | Element | null | undefined): boolean {
  if (!target || typeof (target as HTMLElement).tagName !== 'string') return false;
  const el = target as HTMLElement;
  const tag = el.tagName.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable) return true;
  return false;
}

export function isTypingInTextInput(): boolean {
  if (typeof document === 'undefined') return false;
  return isTextInputElement(document.activeElement);
}

export function clearKeysRecord(keys: Record<string, boolean>): void {
  for (const code of Object.keys(keys)) {
    if (keys[code]) keys[code] = false;
  }
}
