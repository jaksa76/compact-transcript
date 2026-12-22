import type { On } from 'claude-code'
import { expect, test } from 'claude-code/testing'

import { clockTime, describeCall } from '../hooks/labels'

const BASH = {
  plugin: 'compact-transcript',
  component: 'ToolUse',
  requestId: 'toolu_1',
  props: {
    tool_use_id: 'toolu_1',
    tool: 'Bash',
    input: {
      command: "grep -A8 '\"microfactory@microfactory\"' ~/.claude/plugins/installed_plugins.json | head",
      description: 'Looking for installed plugins',
    },
    isRunning: false,
    isErrored: false,
    isInterrupted: false,
    isExpanded: false,
  },
} as const

// A hook here stands for the engine's own row.
const engineRow = (on: On) =>
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine row</Text>
  })

test('labels say what a call is for', () => {
  expect(describeCall('Bash', { command: 'ls', description: 'Reading the skill list' })).toBe('reading the skill list')
  expect(describeCall('Bash', { command: 'ls', description: 'PR comments for 13162' })).toBe('PR comments for 13162')
  expect(describeCall('Bash', { command: 'ls -la' })).toBe('running ls -la')
  expect(describeCall('Read', { file_path: 'C:\\x\\skills\\work-next\\SKILL.md' })).toBe('reading work-next/SKILL.md')
  expect(describeCall('Grep', { pattern: 'ToolUse' })).toBe('searching for "ToolUse"')
  expect(describeCall('Skill', { skill: 'review-change' })).toBe('using the review-change skill')
  expect(describeCall('mcp__claude-artifacts__read_artifact', { slug: 'x' })).toBe('claude-artifacts: read artifact')
  expect(describeCall('Unknown', null)).toBe('Unknown')
})

test('the time is local hh:mm:ss, and unknown without a start', () => {
  const at = new Date(2026, 11, 21, 15, 52, 10).getTime()
  expect(clockTime(at)).toBe('15:52:10')
  expect(clockTime(undefined)).toBe('--:--:--')
})

test('a call draws as one timestamped line in the terminal', async ($, on) => {
  engineRow(on)
  const at = new Date(2026, 11, 21, 15, 52, 10).getTime()
  on('state.get', () => ({ value: { value: at, version: 1 } }))

  const ui = await $.ui.mount({ ...BASH, surface: 'terminal' })

  expect(await ui.find({ type: 'Text', text: /engine row/ })).toBeUndefined()
  expect((await ui.find({ type: 'Text', text: /looking for installed plugins/ }))?.text).toBe(
    '● [15:52:10] looking for installed plugins',
  )
  await ui.unmount()
})

test('a failed call ends in a cross', async ($, on) => {
  engineRow(on)
  const ui = await $.ui.mount({ ...BASH, props: { ...BASH.props, isErrored: true }, surface: 'terminal' })

  expect((await ui.find({ type: 'Text', text: /installed plugins/ }))?.text).toBe(
    '● [--:--:--] looking for installed plugins ✗',
  )
  await ui.unmount()
})

test('ctrl+o (expanded) and other surfaces draw the full row', async ($, on) => {
  engineRow(on)

  const expanded = await $.ui.mount({ ...BASH, props: { ...BASH.props, isExpanded: true }, surface: 'terminal' })
  expect(await expanded.find({ type: 'Text', text: /engine row/ })).toBeDefined()
  await expanded.unmount()

  const desktop = await $.ui.mount({ ...BASH, surface: 'desktop' })
  expect(await desktop.find({ type: 'Text', text: /engine row/ })).toBeDefined()
  await desktop.unmount()
})

test('the output is hidden in the compact view and shown expanded', async ($, on) => {
  engineRow(on)
  const RESULT = {
    plugin: 'compact-transcript',
    component: 'ToolResult',
    requestId: 'toolu_1',
    props: { tool_use_id: 'toolu_1', tool: 'Bash', output: { stdout: 'x' }, isErrored: false },
  } as const

  const compact = await $.ui.mount({ ...RESULT, props: { ...RESULT.props, isExpanded: false }, surface: 'terminal' })
  expect(await compact.find({ type: 'Text', text: /engine row/ })).toBeUndefined()
  await compact.unmount()

  const full = await $.ui.mount({ ...RESULT, props: { ...RESULT.props, isExpanded: true }, surface: 'terminal' })
  expect(await full.find({ type: 'Text', text: /engine row/ })).toBeDefined()
  await full.unmount()
})

test('the system prompt asks for plain descriptions', async ($, on) => {
  on('prompt.compose', () => ({ sections: [{ id: 'intro', text: 'intro', scope: 'shared' }] }))

  const { sections } = await $.prompt.compose({
    model: 'claude-opus-5-5',
    promptModel: 'claude-opus-5-5',
    surfaces: ['terminal'],
    tools: ['Bash'],
    outputStyle: null,
    traits: [],
  })

  expect(sections.map(s => s.id)).toEqual(['intro', 'compact-transcript:descriptions'])
})
