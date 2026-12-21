/** When a tool call started, in ms since the epoch. */
export type StartedAt = number

declare module 'claude-code' {
  interface PluginState {
    'compact-transcript': {
      /** By tool_use_id. */
      startedAt: StateFamily<StartedAt>
    }
  }
}
