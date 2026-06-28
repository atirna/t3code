import { randomUUID } from "node:crypto";
import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

import { stripTeamAgentMentions } from "../team/routing.ts";
import type { TeamRegistry } from "../team/registry.ts";
import { agentRoomRoot } from "../artifacts/store.ts";
import type { ConversationMessage, WakeRequest } from "./types.ts";

function wakesPath(repoRoot: string): string {
  return join(agentRoomRoot(repoRoot), "wakes", "pending.jsonl");
}

function buildWakeRequestsForMentions(input: {
  message: ConversationMessage;
  sourceAgentId: string | null;
  team: TeamRegistry;
  excludeAgentIds: ReadonlySet<string>;
}): WakeRequest[] {
  const { message, sourceAgentId, team, excludeAgentIds } = input;
  const targets = message.mentions.filter((agentId) => !excludeAgentIds.has(agentId));
  if (targets.length === 0) return [];

  const taskHint = stripTeamAgentMentions(message.content, team) || message.content.trim();
  const createdAt = new Date().toISOString();

  return targets.map((targetAgentId) => ({
    id: randomUUID(),
    threadId: message.threadId,
    targetAgentId,
    sourceMessageId: message.id,
    sourceAgentId,
    taskHint,
    createdAt,
  }));
}

export function computeWakeRequests(input: {
  message: ConversationMessage;
  sourceAgentId: string | null;
  team: TeamRegistry;
}): WakeRequest[] {
  const excludeAgentIds = new Set<string>();
  if (input.sourceAgentId) {
    excludeAgentIds.add(input.sourceAgentId);
  }
  return buildWakeRequestsForMentions({
    message: input.message,
    sourceAgentId: input.sourceAgentId,
    team: input.team,
    excludeAgentIds,
  });
}

export function computeUserMessageWakeRequests(input: {
  message: ConversationMessage;
  executingAgentId: string;
  team: TeamRegistry;
}): WakeRequest[] {
  return buildWakeRequestsForMentions({
    message: input.message,
    sourceAgentId: null,
    team: input.team,
    excludeAgentIds: new Set([input.executingAgentId]),
  });
}

export function appendWakeRequests(repoRoot: string, wakes: ReadonlyArray<WakeRequest>): void {
  if (wakes.length === 0) return;
  const path = wakesPath(repoRoot);
  mkdirSync(join(path, ".."), { recursive: true });
  for (const wake of wakes) {
    appendFileSync(path, `${JSON.stringify(wake)}\n`, "utf8");
  }
}
