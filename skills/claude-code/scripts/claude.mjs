#!/usr/bin/env node
// Runs Claude Code headless on behalf of another agent and prints its final answer.
// No dependencies. Works with `bun` or `node`.
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";

const USAGE = `Usage: claude.mjs [options] [prompt words...]

  --prompt-file <path>     Read the prompt from a file (use for long or quoted prompts)
  --write                  Let Claude edit files and run commands (default: read-only)
  --session <id>           Continue an earlier run (same --cwd as that run)
  --model <name>           fable | opus | sonnet | haiku | full model id
  --effort <level>         low | medium | high | xhigh | max
  --cwd <dir>              Directory Claude works in (default: current directory)
  --permission-mode <m>    With --write only. Default: auto. Also: acceptEdits, bypassPermissions`;

const VALUE_FLAGS = {
  "--prompt-file": "promptFile",
  "--session": "session",
  "--model": "model",
  "--effort": "effort",
  "--cwd": "cwd",
  "--permission-mode": "permissionMode",
};

function fail(message) {
  console.error(`[claude-code] ${message}`);
  process.exit(2);
}

const opts = { write: false };
const words = [];
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  const arg = argv[i];
  if (arg === "-h" || arg === "--help") {
    console.log(USAGE);
    process.exit(0);
  } else if (arg === "--write") {
    opts.write = true;
  } else if (arg in VALUE_FLAGS) {
    const value = argv[++i];
    if (value === undefined) fail(`${arg} needs a value`);
    opts[VALUE_FLAGS[arg]] = value;
  } else if (arg === "--") {
    words.push(...argv.slice(i + 1));
    break;
  } else if (arg.startsWith("--")) {
    fail(`unknown option ${arg}\n\n${USAGE}`);
  } else {
    words.push(arg);
  }
}

if (opts.permissionMode && !opts.write) fail("--permission-mode only applies with --write");
if (opts.promptFile && words.length) fail("give --prompt-file or prompt words, not both");

const cwd = resolve(opts.cwd || process.cwd());
if (!existsSync(cwd)) fail(`--cwd does not exist: ${cwd}`);

let prompt;
try {
  prompt = opts.promptFile ? readFileSync(resolve(opts.promptFile), "utf8") : words.join(" ");
} catch (error) {
  fail(`cannot read --prompt-file: ${error.message}`);
}
if (!prompt.trim()) fail(`no prompt given\n\n${USAGE}`);

const briefing = [
  "Another coding agent (Codex) started this run without a terminal.",
  "Nobody can answer questions while you work: make reasonable assumptions and state them.",
  "End with a complete answer that makes sense on its own.",
  opts.write
    ? "Keep changes as small as the task allows. Do not commit, push, or open pull requests unless the prompt says to."
    : "This run is read-only: you cannot edit files. Report findings and proposed changes instead of making them.",
].join(" ");

const args = ["-p", "--output-format", "json", "--append-system-prompt", briefing];
if (opts.write) {
  args.push("--permission-mode", opts.permissionMode || "auto");
} else {
  // dontAsk denies anything that would need approval; read-only shell commands still run.
  args.push("--permission-mode", "dontAsk", "--disallowedTools", "Edit,Write,NotebookEdit");
}
const startId = opts.session || randomUUID();
args.push(opts.session ? "--resume" : "--session-id", startId);
if (opts.model) args.push("--model", opts.model);
if (opts.effort) args.push("--effort", opts.effort);

// When Codex itself was started by Claude Code, these describe the outer session.
// Drop them so the new run does not attach to it.
const env = { ...process.env };
for (const name of [
  "CLAUDECODE",
  "CLAUDE_CODE_ENTRYPOINT",
  "CLAUDE_CODE_SESSION_ID",
  "CLAUDE_CODE_CHILD_SESSION",
  "CLAUDE_CODE_CHILD_NOTES_DIR",
  "CLAUDE_CODE_MESSAGING_SOCKET",
  "CLAUDE_CODE_MESSAGING_TOKEN",
  "CLAUDE_CODE_TASK_LIST_ID",
  "CLAUDE_CODE_SESSION_ATTENDED",
  "CLAUDE_AGENT_SDK_VERSION",
  "CLAUDE_PLUGIN_DATA",
  "CLAUDE_EFFORT",
  "CLAUDE_PID",
]) {
  delete env[name];
}

const mode = opts.write ? `write (${opts.permissionMode || "auto"})` : "read-only";
console.error(`[claude-code] session ${startId} | ${mode} | ${cwd}`);

const child = spawn(process.env.CLAUDE_BIN || "claude", args, {
  cwd,
  env,
  stdio: ["pipe", "pipe", "inherit"],
  windowsHide: true,
});
child.on("error", (error) => {
  fail(
    error.code === "ENOENT"
      ? "claude CLI not found on PATH. Install Claude Code or set CLAUDE_BIN to its full path."
      : `could not start claude: ${error.message}`,
  );
});
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, () => {
    child.kill();
    process.exit(130);
  });
}

// The prompt goes in on stdin, so no shell ever has to quote it.
child.stdin.on("error", () => {});
child.stdin.end(prompt);

let stdout = "";
child.stdout.setEncoding("utf8");
child.stdout.on("data", (chunk) => (stdout += chunk));

child.on("close", (code) => {
  let result;
  try {
    result = JSON.parse(stdout);
  } catch {
    if (stdout.trim()) console.log(stdout.trim());
    fail(`claude exited with code ${code} and no readable result (is it signed in? run \`claude\` then /login)`);
  }

  const answer = typeof result.result === "string" ? result.result.trim() : "";
  console.log(answer || `(Claude gave no final message: ${result.subtype || "unknown reason"})`);

  const footer = [`session ${result.session_id || startId}`, `${result.num_turns ?? "?"} turns`];
  if (result.duration_ms) footer.push(`${Math.round(result.duration_ms / 1000)}s`);
  if (result.is_error) footer.push(`error: ${result.subtype || "failed"}`);
  console.log(`\n[claude-code] ${footer.join(" | ")}`);

  const denials = result.permission_denials || [];
  if (denials.length) {
    console.log(`[claude-code] ${denials.length} action(s) were blocked by permissions:`);
    for (const denial of denials.slice(0, 8)) {
      const detail = denial.tool_input?.command || denial.tool_input?.file_path || "";
      console.log(`  - ${denial.tool_name}${detail ? `: ${String(detail).slice(0, 120)}` : ""}`);
    }
  }
  process.exit(result.is_error ? 1 : 0);
});
