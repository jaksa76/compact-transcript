import { atom, memberOf, read } from 'claude-code'
import type { Register } from 'claude-code'

import { clockTime, describeCall } from './labels'

// When each call started, by tool_use_id. Kept with the conversation, so a
// resumed session still shows its times.
const startedAt = atom({ plugin: 'compact-transcript', key: 'startedAt' } as const, 0)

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
  tool: string
  input: unknown
  isRunning: boolean
  isErrored: boolean
  isInterrupted: boolean
}

const outcome = (call: Call): { mark: string; color?: 'error' | 'warning' } => {
  if (call.isInterrupted) {
    return { mark: ' (interrupted)', color: 'warning' }
  }
  if (call.isErrored) {
    return { mark: ' ✗', color: 'error' }
  }
  return { mark: call.isRunning ? '...' : '' }
}

// The bullet in front of a call, as in the default log: dim while it runs,
// green when it finished, red when it failed, yellow when it was interrupted.
const bulletColor = (call: Call): 'error' | 'warning' | 'success' | undefined => {
  if (call.isInterrupted) {
    return 'warning'
  }
  if (call.isErrored) {
    return 'error'
  }
  return call.isRunning ? undefined : 'success'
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

    return next(e)
  }).catch(($, e, next) => next(e))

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
    const time = clockTime(await read($, memberOf(startedAt, e)))
    const { mark, color } = outcome(e.props)

    return (
      <Text>
        <Text color={bulletColor(e.props)} dimColor={e.props.isRunning}>
          ●
        </Text>{' '}
        <Text dimColor>[{time}]</Text> {describeCall(e.props.tool, e.props.input)}
        {color ? <Text color={color}>{mark}</Text> : mark}
      </Text>
    )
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
    const rows = await Promise.all(
      e.props.calls.map(async call => ({
        call,
        time: clockTime(
          call.tool_use_id ? await read($, memberOf(startedAt, { requestId: call.tool_use_id })) : undefined,
        ),
      })),
    )

    return (
      <Box flexDirection="column">
        {rows.map(({ call, time }) => {
          const { mark, color } = outcome(call)
          return (
            <Text>
              <Text color={bulletColor(call)} dimColor={call.isRunning}>
                ●
              </Text>{' '}
              <Text dimColor>[{time}]</Text> {describeCall(call.tool, call.input)}
              {color ? <Text color={color}>{mark}</Text> : mark}
            </Text>
          )
        })}
      </Box>
    )
  })
}
