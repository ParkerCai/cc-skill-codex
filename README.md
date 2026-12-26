# cc-skill-codex

A small Codex skill that lets Codex call Claude Code. It is the reverse of
[openai/codex-plugin-cc](https://github.com/openai/codex-plugin-cc), which lets
Claude Code call Codex.

It is one instruction file and one script with no dependencies:

```
skills/claude-code/
  SKILL.md            what Codex reads: when and how to call Claude
  scripts/claude.mjs  wrapper around `claude -p` (headless Claude Code)
```

## Requirements

- Claude Code CLI, installed and signed in (`claude`, then `/login`)
- Bun or Node.js 18+
- Codex CLI or the Codex app

## Install

Link the skill folder into your Codex skills folder. A link means edits in this
repo take effect right away.

Windows (PowerShell):

```powershell
New-Item -ItemType Junction -Path "$HOME\.codex\skills\claude-code" -Target "$PWD\skills\claude-code"
```

macOS or Linux:

```bash
ln -s "$PWD/skills/claude-code" "$HOME/.codex/skills/claude-code"
```

Start a new Codex session after installing. Skills are loaded at session start.

## Use

Ask Codex in plain words:

- "Ask Claude to review my uncommitted changes."
- "Get a second opinion from Claude on why this test is flaky."
- "Have Claude fix the failing build." (this one lets Claude edit files)
- "Ask Claude to dig deeper on its second finding." (continues the same Claude session)

Codex asks for approval the first time, because the command must run outside
its sandbox. Choose "always allow" to stop the repeat prompts.

You can also run the script yourself:

```bash
bun skills/claude-code/scripts/claude.mjs "Explain what src/index.ts does"
bun skills/claude-code/scripts/claude.mjs --write --prompt-file task.md
bun skills/claude-code/scripts/claude.mjs --session <id> "Now apply the first fix"
```

## Modes

| Mode | Flag | What Claude can do |
| --- | --- | --- |
| Read-only | (default) | Read, search, run read-only shell commands such as `git diff`. No edits. |
| Write | `--write` | Edit files and run commands. Uses Claude's `auto` permission mode, which blocks risky actions. |

Other options: `--session <id>`, `--model <name>`, `--effort <level>`,
`--cwd <dir>`, `--permission-mode <mode>` (with `--write` only). Run the script
with `--help` for the full list.

## How it works

1. Codex writes a prompt to a temp file and runs the script.
2. The script starts `claude -p` with a fixed session id and sends the prompt on
   stdin, so no shell has to quote it.
3. Read-only runs use `--permission-mode dontAsk` and remove the edit tools.
   Anything that would need approval is denied.
4. The script prints Claude's final answer, the session id, and any actions that
   permissions blocked.

The session id is printed before the run starts. If Codex's shell timeout cuts
the run off, Codex can continue it with `--session <id>`.

## What it leaves out

Compared with codex-plugin-cc, there are no background jobs, no status or cancel
commands, and no hooks. A run blocks until Claude finishes.

Read-only mode limits Claude's own tools. It is not an operating system sandbox.
Shell commands that your Claude settings already allow can still run.
