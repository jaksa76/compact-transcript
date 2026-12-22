import { atom, memberOf, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import { clockTime, describeCall, duration, editStats, isDenied } from './labels'

// When each call started, by tool_use_id. Kept with the conversation, so a
// resumed session still shows its times.
const startedAt = atom({ plugin: 'compact-transcript', key: 'startedAt' } as const, 0)

// When each call ended, and a counter that moves every second while the
// session runs, which a running call's row reads to blink and count up.
const endedAt = atom({ plugin: 'compact-transcript', key: 'endedAt' } as const, 0)
const tick = atom({ plugin: 'compact-transcript', key: 'tick' } as const, 0)

const DESCRIPTIONS = {
  id: 'compact-transcript:descriptions',
  scope: 'session',
  text: [
    '# Tool call descriptions',
    'The person sees your tool calls as a log: one line per call, `[time] <description>`, and reads the',
    'commands themselves only when they expand the transcript. So the `description` of every Bash,',
    'PowerShell and Agent call is the whole of what they see of it. Write it as a short status line in',
    'plain words, lowercase, that says what the step is for, not how the command does it:',
    '"looking for installed plugins", "reading how work-next detects review feedback",',
    '"checking which account az is logged in as". No command names, flags, pipes or long paths; at most',
    'about ten words.',
  ].join('\n'),
} as const

type Call = {
  tool_use_id?: string
  output?: unknown
  tool: string
  input: unknown
  isRunning: boolean
  isErrored: boolean
  isInterrupted: boolean
}

// One call, one line: `● [time] what it does (+3/-1) 12s`. The bullet is dim
// and blinking while the call runs, green when it finished, red when it
// failed, yellow when interrupted; a call the person refused gets 🚫.
const row = async ($: any, Text: any, call: Call) => {
  const ref = { requestId: call.tool_use_id ?? '' }
  const started = call.tool_use_id ? await read($, memberOf(startedAt, ref)) : undefined
  const ended = call.tool_use_id ? await read($, memberOf(endedAt, ref)) : 0
  // Only a running row reads the tick, so only it redraws each second.
  const beat = call.isRunning ? await read($, tick) : 0
  const now = call.isRunning ? await $.clock.now() : 0

  const denied = call.isErrored && isDenied(call.output)
  const color = call.isInterrupted ? 'warning' : call.isErrored ? 'error' : call.isRunning ? undefined : 'success'
  const took = call.isRunning
    ? started
      ? duration(now - started)
      : ''
    : started && ended > started
      ? duration(ended - started)
      : ''
  const stats = editStats(call.tool, call.input)
  const mark = call.isInterrupted ? ' (interrupted)' : denied ? ' denied' : call.isErrored ? ' ✗' : ''

  return (
    <Text>
      {denied ? (
        '🚫'
      ) : (
        <Text color={color} dimColor={call.isRunning && beat % 2 === 0}>
          ●
        </Text>
      )}{' '}
      <Text dimColor>[{clockTime(started)}]</Text> {describeCall(call.tool, call.input)}
      {stats ? ` ${stats}` : ''}
      {took ? <Text dimColor>{` ${took}`}</Text> : ''}
      {color === 'error' || color === 'warning' ? <Text color={color}>{mark}</Text> : mark}
    </Text>
  )
}

export const register: Register = on => {
  // Note the time each call starts.
  on('tool.call', async ($, e, next) => {
    const now = await $.clock.now()
    await $.state
      .set({ plugin: 'compact-transcript', key: 'startedAt', id: e.tool_use_id }, now, {
        lasts: 'transcript',
      })
      .catch(() => undefined)

    const result = await next(e)

    const done = await $.clock.now()
    await $.state
      .set({ plugin: 'compact-transcript', key: 'endedAt', id: e.tool_use_id }, done, { lasts: 'transcript' })
      .catch(() => undefined)

    return result
  }).catch(($, e, next) => next(e))

  // A beat each second for the rows of running calls.
  on('session.start', async ($, e, next) => {
    $.clock.every(1000, () => void update($, tick, n => n + 1))
    return next(e)
  })

  // Ask the model for descriptions that read well as that log.
  on('prompt.compose', async ($, e, next) => {
    const composed = await next(e)

    return { sections: [...composed.sections, DESCRIPTIONS] }
  })

  // One tool call: one line. The full row in the ctrl+o transcript and under --verbose.
  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    if (e.surface !== 'terminal' || e.props.isExpanded === true) {
      return next(e)
    }

    const { Text } = $.ui.resolve(e)

    return row($, Text, e.props)
  })

  // The result under a call: hidden in the compact view; ctrl+o shows it.
  on('ui.render', { component: 'ToolResult' }, ($, e, next) => {
    if (e.surface !== 'terminal' || e.props.isExpanded === true) {
      return next(e)
    }

    const { Box } = $.ui.resolve(e)

    return <Box />
  })

  // A folded run of reads and searches ("Read 3 files"): one line per call too.
  on('ui.render', { component: 'ToolGroup' }, async ($, e, next) => {
    if (e.surface !== 'terminal' || e.props.isExpanded || e.props.isCallsOnly !== true) {
      return next(e)
    }

    const { Box, Text } = $.ui.resolve(e)
    const rows = await Promise.all(e.props.calls.map(call => row($, Text, call)))

    return <Box flexDirection="column">{rows}</Box>
  })
}
