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

- Claude Code CLI, installed and signed in (`claude`, then `/login`). On
  Windows use the native installer (`claude.exe`). An npm install that only
  gives a `claude.cmd` file works with `bun` but not with `node`.
- Bun or Node.js 18+
- Codex CLI or the Codex app

## Install

1. Clone the repo somewhere you will keep it:

   ```bash
   git clone https://github.com/ParkerCai/cc-skill-codex.git
   cd cc-skill-codex
   ```

2. Link the skill folder into your Codex skills folder. Run this from the repo
   folder.

   Windows (PowerShell):

   ```powershell
   New-Item -ItemType Directory -Force "$HOME\.codex\skills" | Out-Null
   New-Item -ItemType Junction -Path "$HOME\.codex\skills\claude-code" -Target "$PWD\skills\claude-code"
   ```

   macOS or Linux:

   ```bash
   mkdir -p "$HOME/.codex/skills"
   ln -s "$PWD/skills/claude-code" "$HOME/.codex/skills/claude-code"
   ```

   The link must be named `claude-code` and sit in `~/.codex/skills`, because
   `SKILL.md` points Codex at that path. If you would rather not link, copy the
   `skills/claude-code` folder there instead.

3. Check that the script can reach Claude:

   ```bash
   bun "$HOME/.codex/skills/claude-code/scripts/claude.mjs" "Reply with exactly: pong"
   ```

   It should print `pong` and a session line. Use `node` in place of `bun` if
   you do not have Bun.

4. Start a new Codex session. Skills are loaded at session start. If Codex does
   not pick the skill up from plain words, type `$claude-code` or say "use the
   claude-code skill".

### Update

```bash
git pull
```

With a link, the new version is used by the next Codex session. If you copied
the folder, copy it again.

### Uninstall

Remove the link. This does not delete the repo.

Windows (PowerShell):

```powershell
(Get-Item "$HOME\.codex\skills\claude-code").Delete()
```

macOS or Linux:

```bash
rm "$HOME/.codex/skills/claude-code"
```

## Use

Ask Codex in plain words:

- "Ask Claude to review my uncommitted changes."
- "Get a second opinion from Claude on why this test is flaky."
- "Have Claude fix the failing build." (this one lets Claude edit files)
- "Ask Claude to dig deeper on its second finding." (continues the same Claude session)

Claude Code needs network access and writes to `~/.claude`. If your Codex
sandbox blocks that, Codex asks for approval to run the command outside it.
Choose "always allow" to stop the repeat prompts. Note that Codex may save
that approval for the whole script, which then also covers `--write` runs. If
you do not want that, approve each run.

You can also run the script yourself:

```bash
bun skills/claude-code/scripts/claude.mjs "Explain what src/index.ts does"
bun skills/claude-code/scripts/claude.mjs --write --prompt-file task.md
bun skills/claude-code/scripts/claude.mjs --write --session SESSION_ID "Now apply the first fix"
```

Replace `SESSION_ID` with the id that an earlier run printed.

## Modes

| Mode | Flag | What Claude can do |
| --- | --- | --- |
| Read-only | (default) | Read, search, run read-only shell commands such as `git diff`. Edit tools and your configured MCP servers are removed. Best effort, see the note below. |
| Write | `--write` | Edit files and run commands. Uses Claude's `auto` permission mode, which blocks risky actions. |

Other options: `--session <id>`, `--model <name>`, `--effort <level>`,
`--cwd <dir>`, `--permission-mode <mode>` (with `--write` only). Run the script
with `--help` for the full list.

## How it works

1. Codex writes a prompt to a temp file and runs the script.
2. The script starts `claude -p` with a fixed session id and sends the prompt on
   stdin, so no shell has to quote it.
3. Read-only runs use `--permission-mode dontAsk`, remove the edit tools, and
   skip your configured MCP servers and Claude in Chrome. Anything that would
   need approval is denied.
4. The script prints Claude's final answer, the session id, and any actions that
   permissions blocked.

The session id is printed before the run starts. If Codex's shell timeout cuts
the run off, Codex can continue it with `--session <id>`.

## What it leaves out

Compared with codex-plugin-cc, there are no background jobs, no status or cancel
commands, and no hooks. A run blocks until Claude finishes.

Read-only mode is a best effort. It limits Claude's own tools and is not an
operating system sandbox. Shell commands that your Claude settings already
allow (for example an allow rule for `python -c`) can still run and could
change files.

## License

MIT. See [LICENSE](LICENSE).
