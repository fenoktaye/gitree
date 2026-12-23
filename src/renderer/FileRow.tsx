import type { FileChange, FileStatus } from '../shared/types.ts'

const LETTER: Record<FileStatus, string> = {
  modified: 'M',
  added: 'A',
  deleted: 'D',
  renamed: 'R',
  copied: 'C',
  typechange: 'T',
  untracked: '?',
  conflict: '!',
}

export const FileLabel = ({ file }: { file: FileChange }) => (
  <>
    <span className={`file-status ${file.status}`} title={file.status}>
      {LETTER[file.status]}
    </span>
    <span className="name" title={file.path}>
      {file.origPath ? `${file.origPath} → ${file.path}` : file.path}
    </span>
  </>
)
