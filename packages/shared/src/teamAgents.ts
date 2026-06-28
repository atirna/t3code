import { ProviderInstanceId } from "@t3tools/contracts";
import type { ModelSelection } from "@t3tools/contracts";
import { createModelSelection } from "./model.ts";
import {
  isAgentHandle,
  normalizeProviderInstanceId,
  parseAgentFromPrompt,
} from "./agentRouting.ts";

export interface TeamAgentWire {
  id: string;
  displayName: string;
  providerInstanceId: string;
  model: string;
  role: string;
  enabled?: boolean;
  dedicatedThreadId?: string | null;
  avatarUrl?: string | null;
}

export interface TeamRegistryWire {
  version?: number;
  agents?: Record<string, TeamAgentWire>;
}

export function parseTeamRegistryWire(raw: unknown): TeamAgentWire[] {
  if (!raw || typeof raw !== "object") return [];
  const file = raw as TeamRegistryWire;
  if (!file.agents) return [];
  return Object.values(file.agents).filter((agent) => agent.enabled !== false);
}

function normalizeSlug(value: string): string {
  return value.trim().toLowerCase().replace(/^@/, "");
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function buildTeamAgentMentionRegex(handles: ReadonlyArray<string>): RegExp | null {
  const sorted = [...handles].sort((a, b) => b.length - a.length);
  if (sorted.length === 0) return null;
  return new RegExp(
    `(^|\\s)@(${sorted.map((handle) => escapeRegex(normalizeSlug(handle))).join("|")})(?=\\s|$|[.,!?;:])`,
    "gi",
  );
}

export function resolveTeamAgentFromPrompt(
  content: string,
  agents: ReadonlyArray<TeamAgentWire>,
): TeamAgentWire | null {
  const handles = agents.map((agent) => agent.id);
  const pattern = buildTeamAgentMentionRegex(handles);
  if (!pattern) return null;
  const match = content.match(pattern);
  const slug = match?.[2]?.toLowerCase();
  if (!slug) return null;
  return agents.find((agent) => agent.id === slug) ?? null;
}

export function matchesTeamAgentTriggerQuery(
  query: string,
  agents: ReadonlyArray<TeamAgentWire>,
): boolean {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return false;
  return agents.some(
    (agent) =>
      agent.id.startsWith(normalized) ||
      agent.displayName.toLowerCase().startsWith(normalized),
  );
}

export function modelSelectionForTeamAgentWire(agent: TeamAgentWire): ModelSelection {
  return createModelSelection(
    normalizeProviderInstanceId(String(agent.providerInstanceId)),
    agent.model,
  );
}

export function resolveRoutedTeamOrLegacyAgent(
  prompt: string,
  agents: ReadonlyArray<TeamAgentWire>,
): TeamAgentWire | null {
  return resolveTeamAgentFromPrompt(prompt, agents) ??
    (() => {
      const legacy = parseAgentFromPrompt(prompt);
      if (!legacy) return null;
      return agents.find((agent) => agent.id === legacy) ?? null;
    })();
}

export function stripTeamAgentFromPrompt(
  content: string,
  agents: ReadonlyArray<TeamAgentWire>,
): string {
  const pattern = buildTeamAgentMentionRegex(agents.map((agent) => agent.id));
  if (!pattern) return content.trim();
  return content.replace(pattern, " ").replace(/\s+/g, " ").trim();
}
