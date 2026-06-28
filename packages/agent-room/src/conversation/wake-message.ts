import type { TeamAgent } from "../team/types.ts";

export const AGENT_ROOM_WAKE_TITLE_SEED_PREFIX = "agent-room-wake:";

export function isAgentRoomWakeTitleSeed(titleSeed?: string | null): boolean {
  return titleSeed?.startsWith(AGENT_ROOM_WAKE_TITLE_SEED_PREFIX) ?? false;
}

export function agentRoomWakeTitleSeed(wakeId: string): string {
  return `${AGENT_ROOM_WAKE_TITLE_SEED_PREFIX}${wakeId}`;
}

export function buildWakeTurnMessageText(input: {
  wake: { targetAgentId: string; sourceAgentId: string | null; taskHint: string };
  targetAgent: TeamAgent;
  sourceAgent: TeamAgent | null;
}): string {
  const source = input.sourceAgent
    ? `@${input.sourceAgent.id}`
    : input.wake.sourceAgentId
      ? `@${input.wake.sourceAgentId}`
      : "the user";
  const hint = input.wake.taskHint.trim() || "Please respond in thread.";
  return `@${input.wake.targetAgentId} You were mentioned by ${source}: ${hint}`;
}
