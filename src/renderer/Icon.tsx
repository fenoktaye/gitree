const PATHS = {
  commit: 'M12 5v14M5 12h14M3 3h18v18H3z',
  pull: 'M12 3v13M6 11l6 6 6-6M4 21h16',
  push: 'M12 21V8M6 13l6-6 6 6M4 3h16',
  fetch: 'M12 3v4M12 10v3M12 16v1M7 13l5 5 5-5M4 21h16',
  branch: 'M7 6v12M7 14c8 0 10-2 10-6M7 3a2 2 0 100 4 2 2 0 000-4M7 17a2 2 0 100 4 2 2 0 000-4M17 4a2 2 0 100 4 2 2 0 000-4',
  merge: 'M7 6v12M7 7c0 6 4 7 8 7M7 3a2 2 0 100 4 2 2 0 000-4M7 17a2 2 0 100 4 2 2 0 000-4M17 12a2 2 0 100 4 2 2 0 000-4',
  stash: 'M3 13h5l2 3h4l2-3h5M3 13l3-8h12l3 8v6H3z',
  tag: 'M3 3h8l10 10-8 8L3 11zM8 7.5a.6.6 0 100 1.200.6.6 0 000-1.200',
  status: 'M5 3h9l5 5v13H5zM14 3v5h5M9 13h6M9 17h6',
  history: 'M12 7v5l4 2M12 3a9 9 0 100 18 9 9 0 000-18',
  search: 'M10 4a6 6 0 100 12 6 6 0 000-12M15 15l6 6',
  terminal: 'M3 4h18v16H3zM7 9l3 3-3 3M12 15h5',
  settings: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 4a3 3 0 100 6 3 3 0 000-6M8 14a3 3 0 100 6 3 3 0 000-6',
  remove: 'M6 6l12 12M18 6L6 18',
  remote: 'M7 18a4 4 0 010-8 6 6 0 0111-1 4.500 4.500 0 010 9z',
} as const

export type IconName = keyof typeof PATHS

export const Icon = ({ name }: { name: IconName }) => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
)
