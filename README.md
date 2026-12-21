# compact-transcript

A Claude Code mod that turns the transcript into a readable log. Each tool call is drawn as one line:

```
[15:52:10] looking for installed plugins
[15:52:32] reading microfactory skill list
[15:52:45] reading work-next/SKILL.md
```

- Bash and PowerShell calls show the call's `description`; Read, Edit, Write, Grep, Glob, Agent, Skill,
  WebFetch and MCP tools get a short label of their own.
- The output under each call is hidden. A failed call ends in a red `✗`, an interrupted one in `(interrupted)`.
- **ctrl+o** (and `--verbose`) shows the full transcript as before: every command and its output.
- It adds a section to the system prompt asking Claude to write descriptions as short, plain status lines that say
  what the step is for.
- Only the terminal changes; the desktop app, VS Code and mobile draw as usual.

## Install

```
/plugin marketplace add jaksa76/compact-transcript
/plugin install compact-transcript@jaksa-plugins
```

Or in one step on Claude Code 2.1.275 or later:

```
/plugin install compact-transcript --marketplace jaksa76/compact-transcript
```

## Run from a local checkout

Load it in every session from `~/.claude/settings.json`:

```json
{ "env": { "CLAUDE_CODE_PLUGIN_DIRS": "/path/to/compact-transcript" } }
```

or for one session: `claude --plugin-dir /path/to/compact-transcript`.
An interactive session watches the folder, so a saved edit reloads the mod.

## Develop

- `claude plugin validate .`: checks the manifest and the hooks module.
- `claude plugin test .`: runs `tests/*.test.ts(x)`.
- `npx -p typescript tsc -p .`: type-checks against the types the engine writes to `.claude-plugin/types/`.
