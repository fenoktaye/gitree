# Guide

**English** · [Türkçe](guide.tr.md) · [README](../README.md)

## Features

- Each repository in its own tab; the **+** next to the tabs opens the repository list, and tabs come back when you reopen the app
- Commit graph, lists of branches, tags, remote branches and stashes, commit details
- File diffs (working copy, staged and past commits)
- Stage and unstage by file or by hunk
- Commit, and amend the last commit
- Checkout by double click: local branch, remote branch (creating a local one), tag and commit
- Fetch, Pull (merge or rebase) and Push, with a progress line and cancel
- Branch: create, or delete (local only); Merge: a branch or a commit
- Stash: save (with new files if you like), apply by double click, delete
- Context menus on branches, tags, stashes and commits
- Live git output in operation windows; errors show in red and keep the window open, success shows a notice you can dismiss
- Terminal: git commands only, in the selected repository's folder, with a panel of ready-made commands beside it
- Continue or abort a merge or rebase stopped by conflicts
- Clone from an https or ssh address
- Accounts: list and clone GitHub and GitLab repositories, store passwords encrypted, use git sign-ins already saved on the computer
- Settings: git author, theme, diff context lines and tab width, tabs at startup, default folder
- Repository settings: remotes, an author for this repository, an ignore list for this repository
- Light and dark themes

Tag and Search are visible but do not work yet. There is no force push and no deleting of branches on the server.

## Signing in to a server

Choosing **Remote** in a new tab lists two kinds of accounts:

- **Added to gitree:** an access token for GitHub and GitLab, a user name and password for other servers. The password is written to `accounts.json` in gitree's data folder, encrypted with a key kept by the operating system (macOS Keychain, Windows DPAPI, GNOME Keyring or KWallet). On Linux without a keyring it is not saved.
- **Saved on this computer:** read from git's own credential helper (`git credential`) and not copied into gitree. Helpers cannot list what they hold, so gitree asks only about github.com, gitlab.com, bitbucket.org and the servers of the repositories on your list.

**Clone…** also takes a typed address: `https://…`, `ssh://…` or `git@server:team/repo.git`. For an https address the account of that server is found automatically, and you choose if there are several; for an ssh address your ssh keys are used. An address with a password in it is refused, because git would store it unencrypted.

Some tools save a token under a number or another name instead of the user name. For GitHub and GitLab, gitree asks the token's own server who it belongs to, and uses it only if that is the user in the address.

Selecting an account lists its repositories: those on your computer are opened, the others are cloned. Listing works for GitHub and GitLab, including self-hosted ones. On other servers an account is used only to sign in for repositories you have already cloned.

Fetch, Pull, Push, clone and the terminal use the gitree account first, then what git has saved. A password is given only to its own server and only over https. It is never written to the command line, a log or the repository's configuration; but it is in git's environment variables, so hooks running at that moment can read it. For ssh your own keys are used.

Fetch, Pull and Push were tested with a local server repository, and with an HTTP server that does not answer or asks for a password. Adding an account, listing and cloning were tested with a local server that answers like GitLab. Push was also tested with the real GitHub on macOS. The real GitLab, Bitbucket and ssh are **untested**.

## Terminal

Commands do not go through a shell: `cd`, `|`, `>`, `&&` and `$(...)` do not work, and `-C`, `--git-dir` and `--work-tree` are refused. Commands that open an editor or ask questions (`git commit` without a message, `git rebase -i`, `git add -p`) do not work either. This is not a security boundary: it can run anything your own git aliases and hooks define.

## Where settings are stored

- The global author name and email are written with `git config --global`, so other git tools use them too.
- Repository settings are written to the repository's own `.git/config` and `.git/info/exclude`.
- Other settings, tabs and the repository list are kept in gitree's own data folder.

## Known limits

- Files that are not UTF-8 are shown as Windows-1254 (Turkish). This affects only the display; the committed bytes do not change.
- Changes are read when the window comes to the front or on Refresh; files are not watched continuously.
- Only the beginning of diffs longer than 5000 lines is shown.
- Requests made to a server for an account do not use the system's or git's proxy settings.
- History loads 1000 commits at a time; going from the sidebar to a commit that is not loaded yet opens its details, but the list does not scroll to it.
- `npm audit` warns about `plist`, a dependency of the packaging tool. It does not end up in the app.
