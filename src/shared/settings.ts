export interface Settings {
  theme: 'system' | 'light' | 'dark'
  /** Unchanged lines shown around each change. */
  contextLines: number
  tabSize: number
  reopenTabs: boolean
  /** Folder the open dialog starts in; empty for the system's choice. */
  defaultFolder: string
}

export const DEFAULTS: Settings = { theme: 'system', contextLines: 3, tabSize: 4, reopenTabs: true, defaultFolder: '' }

/** The hunk buttons need at least one unchanged line to place a hunk safely. */
export const CONTEXT_LINES = [1, 3, 6, 12, 25]
export const TAB_SIZES = [2, 4, 8]

/** Takes only known, valid values; anything else falls back to the default. */
export function toSettings(data: unknown): Settings {
  const d = (typeof data === 'object' && data !== null ? data : {}) as Record<string, unknown>
  const oneOf = <T>(value: unknown, allowed: readonly T[], fallback: T) => (allowed.includes(value as T) ? (value as T) : fallback)
  return {
    theme: oneOf(d.theme, ['system', 'light', 'dark'] as const, DEFAULTS.theme),
    contextLines: oneOf(d.contextLines, CONTEXT_LINES, DEFAULTS.contextLines),
    tabSize: oneOf(d.tabSize, TAB_SIZES, DEFAULTS.tabSize),
    reopenTabs: typeof d.reopenTabs === 'boolean' ? d.reopenTabs : DEFAULTS.reopenTabs,
    defaultFolder: typeof d.defaultFolder === 'string' ? d.defaultFolder : DEFAULTS.defaultFolder,
  }
}
