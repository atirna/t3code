import type { ModelSelection } from "@t3tools/contracts";
import { createModelSelection } from "@t3tools/shared/model";
import {
  normalizeProviderInstanceId,
  parseAgentFromPrompt,
  stripAgentFromPrompt,
  type AgentHandle,
} from "@t3tools/shared/agentRouting";

import type { TeamAgent } from "./types.ts";
import type { TeamRegistry } from "./registry.ts";

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function buildTeamMentionPattern(handles: ReadonlyArray<string>): RegExp {
  const sorted = [...handles].sort((a, b) => b.length - a.length);
  if (sorted.length === 0) {
    return /(?!)/g;
  }
  const alternation = sorted.map((handle) => escapeRegex(handle.toLowerCase())).join("|");
  return new RegExp(`(^|\\s)@(${alternation})(?=\\s|$|[.,!?;:])`, "gi");
}

export function parseTeamAgentMentions(
  content: string,
  registry: TeamRegistry,
): ReadonlyArray<TeamAgent> {
  const handles = registry.mentionHandles();
  if (handles.length === 0) return [];

  const seen = new Set<string>();
  const agents: TeamAgent[] = [];
  const pattern = buildTeamMentionPattern(handles);
  for (const match of content.matchAll(pattern)) {
    const slug = match[2]?.toLowerCase();
    if (!slug || seen.has(slug)) continue;
    const agent = registry.resolve(slug);
    if (!agent) continue;
    seen.add(slug);
    agents.push(agent);
  }
  return agents;
}

export function parseFirstTeamAgentMention(
  content: string,
  registry: TeamRegistry,
): TeamAgent | null {
  return parseTeamAgentMentions(content, registry)[0] ?? null;
}

export function stripTeamAgentMentions(content: string, registry: TeamRegistry): string {
  const handles = registry.mentionHandles();
  if (handles.length === 0) return content.trim();
  const pattern = buildTeamMentionPattern(handles);
  return content.replace(pattern, " ").replace(/\s+/g, " ").trim();
}

export function resolveTeamAgentForTurn(input: {
  messageText: string;
  explicitAgentId?: string | null;
  registry: TeamRegistry;
}): TeamAgent | null {
  if (input.explicitAgentId) {
    const explicit = input.registry.resolve(input.explicitAgentId);
    if (explicit) return explicit;
  }

  const fromMention = parseFirstTeamAgentMention(input.messageText, input.registry);
  if (fromMention) return fromMention;

  const legacyHandle = parseAgentFromPrompt(input.messageText);
  if (legacyHandle) {
    return input.registry.resolve(legacyHandle);
  }

  return null;
}

export function modelSelectionForTeamAgent(agent: TeamAgent): ModelSelection {
  return createModelSelection(
    normalizeProviderInstanceId(String(agent.providerInstanceId)),
    agent.model,
  );
}

export function taskTextFromMessage(messageText: string, registry: TeamRegistry): string {
  const stripped = stripTeamAgentMentions(messageText, registry);
  if (stripped) return stripped;
  const legacy = stripAgentFromPrompt(messageText);
  return legacy || messageText.trim();
}

export function teamAgentIdForLegacyHandle(handle: AgentHandle, registry: TeamRegistry): string {
  return registry.resolve(handle)?.id ?? handle;
}
