// What one tool call says in the compact transcript: a few plain words for
// what it is for. Pure functions, so the tests can check them alone.

type Input = Record<string, unknown>

const text = (input: Input, key: string): string | undefined => {
  const value = input[key]
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined
}

/** The last two segments of a path: `skills/work-next/SKILL.md` → `work-next/SKILL.md`. */
export const shortPath = (path: string): string => {
  const parts = path.split(/[\\/]+/).filter(Boolean)
  return parts.slice(-2).join('/')
}

/** One line, at most `max` characters, an ellipsis where it was cut. */
export const oneLine = (value: string, max = 100): string => {
  const line = value.replace(/\s+/g, ' ').trim()
  return line.length > max ? `${line.slice(0, max - 1)}…` : line
}

/** `Read the work items` → `read the work items`; `PR comments` stays. */
const lowerFirst = (value: string): string =>
  /^[A-Z][a-z]/.test(value) ? value[0]!.toLowerCase() + value.slice(1) : value

/** The words a tool call is shown with. */
export const describeCall = (tool: string, raw: unknown): string => {
  const input: Input = raw !== null && typeof raw === 'object' ? (raw as Input) : {}
  const description = text(input, 'description')
  const path = text(input, 'file_path') ?? text(input, 'notebook_path') ?? text(input, 'path')

  switch (tool) {
    case 'Bash':
    case 'PowerShell':
      return lowerFirst(oneLine(description ?? `running ${text(input, 'command') ?? 'a command'}`))
    case 'Read':
      return path ? `reading ${shortPath(path)}` : 'reading a file'
    case 'Edit':
    case 'MultiEdit':
    case 'NotebookEdit':
      return path ? `editing ${shortPath(path)}` : 'editing a file'
    case 'Write':
      return path ? `writing ${shortPath(path)}` : 'writing a file'
    case 'Grep':
      return `searching for "${oneLine(text(input, 'pattern') ?? '', 60)}"`
    case 'Glob':
      return `finding files ${oneLine(text(input, 'pattern') ?? '', 60)}`
    case 'Agent':
    case 'Task':
      return `agent: ${lowerFirst(oneLine(description ?? text(input, 'subagent_type') ?? 'working'))}`
    case 'Skill':
      return `using the ${text(input, 'skill') ?? ''} skill`
    case 'WebFetch': {
      const url = text(input, 'url') ?? ''
      const host = /^[a-z]+:\/\/([^/]+)/i.exec(url)?.[1] ?? url
      return `fetching ${host}`
    }
    case 'WebSearch':
      return `searching the web for "${oneLine(text(input, 'query') ?? '', 60)}"`
    case 'TodoWrite':
      return 'updating the task list'
    case 'ToolSearch':
      return 'loading tools'
    default: {
      const mcp = /^mcp__(.+?)__(.+)$/.exec(tool)
      const name = mcp ? `${mcp[1]}: ${mcp[2]!.replace(/_/g, ' ')}` : tool
      return description ? `${name}: ${lowerFirst(oneLine(description))}` : name
    }
  }
}

/** `15:52:10`, local time; `--:--:--` for a call whose start was not seen. */
export const clockTime = (ms: number | undefined): string => {
  if (ms === undefined || ms <= 0) {
    return '--:--:--'
  }
  const at = new Date(ms)
  const two = (n: number) => String(n).padStart(2, '0')
  return `${two(at.getHours())}:${two(at.getMinutes())}:${two(at.getSeconds())}`
}
