import type { ProviderInstanceId } from "@t3tools/contracts";
import type { TeamRegistryWire, TeamAgentWire } from "@t3tools/shared/teamAgents";

export interface OnboardTeamAgentInput {
  id: string;
  displayName: string;
  providerInstanceId: ProviderInstanceId;
  model: string;
  role: string;
  avatarUrl?: string | null;
}

export const TEAM_REGISTRY_RELATIVE_PATH = ".agent-room/team/agents.json";

export function slugifyAgentId(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/^@/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
}

export function defaultSystemAddonForRole(role: string): string {
  const label = role.trim() || "teammate";
  return `Role: ${label}. Final reply caveman full mode. Technical terms exact. Max ~400 words. Structure: [what done]. [blocker if any]. [next]. Read repo via tools.`;
}

export function emptyTeamRegistryWire(): TeamRegistryWire {
  return { version: 1, agents: {} };
}

export function parseTeamRegistryContents(raw: string | null | undefined): TeamRegistryWire {
  if (!raw?.trim()) return emptyTeamRegistryWire();
  try {
    const parsed = JSON.parse(raw) as TeamRegistryWire;
    if (parsed.version === 1 && parsed.agents) return parsed;
  } catch {
    // fall through
  }
  return emptyTeamRegistryWire();
}

export function buildTeamRegistryWithAgent(
  existing: TeamRegistryWire,
  agent: OnboardTeamAgentInput,
  createdBy = "user",
): TeamRegistryWire {
  const id = slugifyAgentId(agent.id || agent.displayName);
  if (!id || id.length < 2) {
    throw new Error("Agent id must be at least 2 characters.");
  }
  if (existing.agents?.[id]) {
    throw new Error(`Agent @${id} already exists.`);
  }

  return {
    version: 1,
    agents: {
      ...(existing.agents ?? {}),
      [id]: {
        id,
        displayName: agent.displayName.trim() || id,
        providerInstanceId: agent.providerInstanceId,
        model: agent.model.trim(),
        role: agent.role.trim() || "teammate",
        systemAddon: defaultSystemAddonForRole(agent.role),
        enabled: true,
        createdBy,
        createdAt: new Date().toISOString(),
        dedicatedThreadId: null,
        ...(agent.avatarUrl ? { avatarUrl: agent.avatarUrl } : {}),
      } as TeamAgentWire & {
        systemAddon: string;
        createdBy: string;
        createdAt: string;
      },
    },
  };
}

export function serializeTeamRegistry(registry: TeamRegistryWire): string {
  return `${JSON.stringify(registry, null, 2)}\n`;
}
