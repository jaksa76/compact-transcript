/** When a tool call started or ended, in ms since the epoch. */
export type StartedAt = number

declare module 'claude-code' {
  interface PluginState {
    'compact-transcript': {
      /** By tool_use_id. */
      startedAt: StateFamily<StartedAt>
      /** By tool_use_id: when the call finished. */
      endedAt: StateFamily<number>
      /** Counts up each second, so a running call's row redraws. */
      tick: number
    }
  }
}
