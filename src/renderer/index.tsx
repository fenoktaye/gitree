import { createRoot } from 'react-dom/client'
import type { GitreeApi } from '../shared/types.ts'
import { App } from './App.tsx'

declare global {
  interface Window {
    gitree: GitreeApi
  }
}

document.documentElement.dataset.platform = window.gitree.platform
createRoot(document.getElementById('root')!).render(<App />)
