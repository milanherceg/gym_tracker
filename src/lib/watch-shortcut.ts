const WATCH_SHORTCUT_KEY = 'gym_watch_shortcut_v1';
export const DEFAULT_WATCH_SHORTCUT_NAME = 'Odmor';

export function getWatchShortcutName(): string {
  if (typeof window === 'undefined') return DEFAULT_WATCH_SHORTCUT_NAME;
  try {
    const value = window.localStorage.getItem(WATCH_SHORTCUT_KEY)?.trim();
    return value || DEFAULT_WATCH_SHORTCUT_NAME;
  } catch {
    return DEFAULT_WATCH_SHORTCUT_NAME;
  }
}

export function setWatchShortcutName(name: string): void {
  if (typeof window === 'undefined') return;
  try {
    const cleaned = name.trim();
    if (cleaned) {
      window.localStorage.setItem(WATCH_SHORTCUT_KEY, cleaned);
    } else {
      window.localStorage.removeItem(WATCH_SHORTCUT_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function triggerAppleWatchTimer(
  seconds: number,
  shortcutName?: string
): void {
  if (typeof window === 'undefined') return;
  const safeSeconds = Math.max(1, Math.round(seconds));
  const name = (shortcutName ?? getWatchShortcutName()).trim() || DEFAULT_WATCH_SHORTCUT_NAME;
  const url = `shortcuts://run-shortcut?name=${encodeURIComponent(name)}&input=text&text=${encodeURIComponent(String(safeSeconds))}`;
  window.location.href = url;
}
