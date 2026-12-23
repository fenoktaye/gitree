export interface Example {
  command: string
  description: string
  /** Only reads, and is complete as it stands: safe to run with one click. */
  ready?: true
}

/** Parts in <angle brackets> are for the user to fill in. */
export const EXAMPLES: { title: string; items: Example[] }[] = [
  {
    title: 'Look around',
    items: [
      { command: 'git status', description: 'What has changed', ready: true },
      { command: 'git log --oneline --graph --all -30', description: 'The last 30 commits as a graph', ready: true },
      { command: 'git diff --stat', description: 'Unstaged changes, file by file', ready: true },
      { command: 'git show --stat', description: 'What the last commit changed', ready: true },
      { command: 'git branch -vv', description: 'Branches and what they track', ready: true },
      { command: 'git remote -v', description: 'Remotes and their addresses', ready: true },
      { command: 'git reflog -20', description: 'Where HEAD has been; helps to find lost commits', ready: true },
    ],
  },
  {
    title: 'Search',
    items: [
      { command: 'git log --oneline --grep="<text>"', description: 'Commits whose message has a text' },
      { command: 'git log --oneline -S"<code>"', description: 'Commits that added or removed some code' },
      { command: 'git log --oneline --follow -- <file>', description: 'History of one file' },
      { command: 'git blame <file>', description: 'Who last changed each line' },
      { command: 'git grep -n "<text>"', description: 'Search in tracked files' },
    ],
  },
  {
    title: 'Commits',
    items: [
      { command: 'git commit -m "<message>"', description: 'Commit what is staged' },
      { command: 'git revert --no-edit <commit>', description: 'Undo a commit with a new one' },
      { command: 'git cherry-pick <commit>', description: 'Copy a commit onto this branch' },
      { command: 'git reset --soft HEAD~1', description: 'Undo the last commit, keep its changes staged' },
    ],
  },
  {
    title: 'Branches and tags',
    items: [
      { command: 'git switch -c <branch>', description: 'Create a branch and switch to it' },
      { command: 'git branch -m <new-name>', description: 'Rename the current branch' },
      { command: 'git rebase <branch>', description: 'Move this branch on top of another' },
      { command: 'git tag -a <tag> -m "<message>"', description: 'Tag the current commit' },
      { command: 'git push origin <tag>', description: 'Send a tag or branch to the server' },
    ],
  },
  {
    title: 'Housekeeping',
    items: [
      { command: 'git clean -nd', description: 'List untracked files a clean would delete', ready: true },
      { command: 'git config --list --show-origin', description: 'All settings and where they come from', ready: true },
      { command: 'git count-objects -vH', description: 'Size of the repository', ready: true },
      { command: 'git help -a', description: 'All git commands', ready: true },
    ],
  },
]
