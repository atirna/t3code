import {
  defaultInstanceIdForDriver,
  type ModelSelection,
  ProviderDriverKind,
  type ProviderInstanceId,
  ProviderInstanceId as ProviderInstanceIdSchema,
} from "@t3tools/contracts";

import { createModelSelection } from "./model.ts";

export const AGENT_HANDLES = ["cursor", "claude", "codex"] as const;

/** Per-turn provider switches (@cursor, @claude, etc.) in the same thread. */
export const MULTI_AGENT_THREAD_ROUTING = true;

export type AgentHandle = (typeof AGENT_HANDLES)[number];

export interface AgentRouteResolutionOptions {
  resolveInstanceId?: (handle: AgentHandle) => ProviderInstanceId | null;
  resolveModel?: (handle: AgentHandle, instanceId: ProviderInstanceId) => string | null;
}

const AGENT_PATTERN = /@(cursor|claude|codex)\b/i;
const AGENT_TOKEN_PATTERN = /(^|\s)@(cursor|claude|codex)(?=\s|$)/gi;

export function isAgentHandle(value: string): value is AgentHandle {
  return AGENT_HANDLES.includes(value.toLowerCase() as AgentHandle);
}

export function matchesAgentTriggerQuery(query: string): boolean {
  const normalized = query.toLowerCase();
  if (!normalized) return false;
  return AGENT_HANDLES.some((handle) => handle.startsWith(normalized));
}

export function isPathLikeTriggerQuery(query: string): boolean {
  return /[/\\.]/.test(query);
}

export function parseAgentFromPrompt(content: string): AgentHandle | null {
  const match = content.match(AGENT_PATTERN);
  const handle = match?.[1]?.toLowerCase();
  return handle && isAgentHandle(handle) ? handle : null;
}

/** All @agent mentions in a message, in order of appearance. */
export function parseAllAgentMentions(content: string): ReadonlyArray<AgentHandle> {
  const seen = new Set<AgentHandle>();
  const handles: AgentHandle[] = [];
  const pattern = new RegExp(AGENT_TOKEN_PATTERN.source, AGENT_TOKEN_PATTERN.flags);
  for (const match of content.matchAll(pattern)) {
    const handle = match[2]?.toLowerCase();
    if (handle && isAgentHandle(handle) && !seen.has(handle)) {
      seen.add(handle);
      handles.push(handle);
    }
  }
  return handles;
}

export function agentHandleForDriverKind(driverKind: ProviderDriverKind): AgentHandle | null {
  switch (driverKind) {
    case "claudeAgent":
      return "claude";
    case "codex":
      return "codex";
    case "cursor":
      return "cursor";
    default:
      return null;
  }
}

export function stripAgentFromPrompt(content: string): string {
  return content.replace(AGENT_TOKEN_PATTERN, " ").replace(/\s+/g, " ").trim();
}

export function agentDisplayLabel(handle: AgentHandle): string {
  switch (handle) {
    case "claude":
      return "Claude";
    case "codex":
      return "Codex";
    case "cursor":
    default:
      return "Cursor";
  }
}

export function agentDescription(handle: AgentHandle): string {
  switch (handle) {
    case "claude":
      return "Route this turn to Claude";
    case "codex":
      return "Route this turn to Codex";
    case "cursor":
    default:
      return "Route this turn to Cursor";
  }
}

export function defaultModelForAgent(handle: AgentHandle): string {
  switch (handle) {
    case "claude":
      return "claude-sonnet-4-20250514";
    case "codex":
      return "gpt-5.4";
    case "cursor":
    default:
      return "default";
  }
}

export function driverKindForAgent(handle: AgentHandle): ProviderDriverKind {
  switch (handle) {
    case "claude":
      return ProviderDriverKind.make("claudeAgent");
    case "codex":
      return ProviderDriverKind.make("codex");
    case "cursor":
    default:
      return ProviderDriverKind.make("cursor");
  }
}

export function instanceIdForAgent(handle: AgentHandle): ProviderInstanceId {
  return defaultInstanceIdForDriver(driverKindForAgent(handle));
}

/** Map @agent handles or raw instance ids to configured provider instance ids. */
export function normalizeProviderInstanceId(value: string): ProviderInstanceId {
  const slug = value.trim();
  const lower = slug.toLowerCase();
  if (isAgentHandle(lower)) {
    return instanceIdForAgent(lower);
  }
  return ProviderInstanceIdSchema.make(slug);
}

export function normalizeModelSelection(selection: ModelSelection): ModelSelection {
  const normalizedInstanceId = normalizeProviderInstanceId(String(selection.instanceId));
  if (normalizedInstanceId === selection.instanceId) {
    return selection;
  }
  return createModelSelection(normalizedInstanceId, selection.model, selection.options);
}

export function resolveModelSelectionForAgentRoute(
  prompt: string,
  current: ModelSelection,
  options: AgentRouteResolutionOptions = {},
): {
  agentHandle: AgentHandle | null;
  strippedPrompt: string;
  modelSelection: ModelSelection;
  providerDisabled: boolean;
} {
  const agentHandle = parseAgentFromPrompt(prompt);
  if (!agentHandle) {
    return {
      agentHandle: null,
      strippedPrompt: prompt,
      modelSelection: current,
      providerDisabled: false,
    };
  }

  const explicitInstanceId = options.resolveInstanceId?.(agentHandle);
  const resolvedInstanceId =
    explicitInstanceId ??
    (options.resolveInstanceId === undefined ? instanceIdForAgent(agentHandle) : null);

  if (resolvedInstanceId === null) {
    return {
      agentHandle,
      strippedPrompt: stripAgentFromPrompt(prompt),
      modelSelection: current,
      providerDisabled: true,
    };
  }

  const sameInstance = current.instanceId === resolvedInstanceId;
  const resolvedModel =
    options.resolveModel?.(agentHandle, resolvedInstanceId) ??
    (sameInstance ? current.model : defaultModelForAgent(agentHandle));

  return {
    agentHandle,
    strippedPrompt: stripAgentFromPrompt(prompt),
    providerDisabled: false,
    modelSelection: createModelSelection(
      resolvedInstanceId,
      resolvedModel,
      sameInstance ? current.options : undefined,
    ),
  };
}
