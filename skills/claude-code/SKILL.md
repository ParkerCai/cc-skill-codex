---
name: claude-code
description: Run the local Claude Code CLI as a second agent for a review, a second opinion, a diagnosis, or a delegated fix. Use when the user asks for Claude or Claude Code by name, such as "ask Claude", "have Claude review this", "let Claude fix it", or "claude rescue".
metadata:
  short-description: Hand work to Claude Code
---

# Claude Code

Hand a task to the local Claude Code CLI and bring back its answer. Always go
through the wrapper script. It sends the prompt on stdin, sets the permission
flags, and prints Claude's final answer.

## Command

```
bun "$HOME/.codex/skills/claude-code/scripts/claude.mjs" [options] --prompt-file <path>
```

`node` works in place of `bun` (on Windows, `node` needs the native
`claude.exe`). `$HOME` works in both PowerShell and bash.

- `--prompt-file <path>`: read the prompt from a file. Write the prompt to a
  UTF-8 temp file outside the repo first. Only a single short line with no
  quotes may be passed as the last argument instead.
- No `--write` (default): read-only. Claude can read, search, and run read-only
  shell commands such as `git diff`. Its edit tools and the user's configured
  MCP servers are removed. This is a best effort and not a hard sandbox: shell commands that
  the user's Claude settings already allow can still run. Use this for reviews,
  questions, diagnosis, and plans.
- `--write`: Claude may edit files and run commands. Use it only when the user
  asked for Claude to change something.
- `--session <id>`: continue an earlier run with its context, for follow-ups
  such as "ask Claude to dig deeper" or "have it apply the top fix". Every run
  prints its session id. Keep the same `--cwd` as the first run. A resumed run
  keeps the conversation but not the flags: it is read-only again unless you
  pass `--write`, so repeat `--write`, `--permission-mode`, `--model`, and
  `--effort` when they should still apply.
- `--cwd <dir>`: the directory Claude works in. Defaults to the current one.
- `--model <name>` and `--effort <level>`: pass only when the user names one.
  Models: `fable`, `opus`, `sonnet`, `haiku`, or a full model id. Effort: `low`, `medium`, `high`,
  `xhigh`, `max`.

`--write` uses Claude's `auto` permission mode, which blocks risky actions. If
it blocks something the task needs, tell the user. Add
`--permission-mode bypassPermissions` only when the user tells you to.

## Sandbox and timeout

- Claude Code needs network access and writes session files under `~/.claude`.
  If your sandbox blocks either one, ask for escalated permissions
  (`sandbox_permissions: "require_escalated"`) on the first try. If you cannot
  ask for approval, run the command as it is. If it then fails on network or
  file access, tell the user it must run outside the sandbox.
- A run takes from a few seconds to many minutes. Use the longest timeout your
  shell tool allows. Aim for 30 minutes.
- If the shell tool returns while the command is still running, keep waiting on
  that same command. Do not start a second run, because it would repeat the
  work.
- Only after the command has ended without a final answer (killed or timed
  out), continue it: run again with the same flags as before (`--write`,
  `--permission-mode`, `--cwd`, `--model`, `--effort`), add `--session <id>`
  (the id is on the first output line), and replace `--prompt-file <path>` with
  the prompt `Continue, then give your final answer.` Without `--write`, a
  resumed fix run is read-only.

## Writing the prompt

Claude starts with none of this conversation. It can read the repo, so name
files and commands instead of pasting large blocks.

Include:

- The goal, in one or two sentences
- Where to look: paths, base commit, the failing command and its output
- What you already tried or ruled out
- Limits: what must not change
- The answer format you want

Review template:

```
Review only. Do not edit files.
Base: <sha>. See the changes with `git diff <sha>` plus untracked files in `git status --short`.
Intent: <what the change is meant to do>
Out of scope: <what to ignore>
Find real bugs, broken callers, and mismatches with the intent. Skip style.
For each finding give: severity (blocker, should, nit), file:line, the problem, a suggested fix.
End with VERDICT: APPROVE or CHANGES.
```

## After the run

- Show Claude's answer to the user and say it came from Claude. Keep findings
  you disagree with, and put your own view next to them.
- Check Claude's claims against the code before you act on them.
- After a `--write` run, read `git status --short` and `git diff`, then run the
  project's checks yourself.
- The output ends with a list of actions that permissions blocked, if any.
  Tell the user about the ones that mattered.
- If the script fails, report the error as it is. Never describe a Claude run
  that did not happen. `claude CLI not found` means Claude Code is not
  installed or not on PATH. A sign-in error means the user must run `claude` and then
  `/login`.
