import { createContext } from 'react'
import { DEFAULTS, type Settings } from '../shared/settings.ts'

/** A new object after every save of global or repository settings, so views know to read git again. */
export const SettingsContext = createContext<Settings>(DEFAULTS)
