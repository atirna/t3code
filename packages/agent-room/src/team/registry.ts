import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import {
  defaultModelForAgent,
  driverKindForAgent,
  instanceIdForAgent,
  isAgentHandle,
  normalizeProviderInstanceId,
  type AgentHandle,
} from "@t3tools/shared/agentRouting";

import { agentRoomRoot } from "../artifacts/store.ts";
import type { AgentsFile } from "../types.ts";
import { loadAgentsConfig } from "../agents-config.ts";
import type { OnboardTeamAgentInput, TeamAgent, TeamRegistryFile } from "./types.ts";

const TEAM_DIR = "team";
const TEAM_FILE = "agents.json";

function teamFilePath(repoRoot: string): string {
  return join(agentRoomRoot(repoRoot), TEAM_DIR, TEAM_FILE);
}

function writeJsonAtomic(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.tmp-${process.pid}`;
  writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  renameSync(tmp, path);
}

function normalizeSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/^@/, "")
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function defaultSystemAddon(role: string): string {
  return `Role: ${role}. Final reply caveman full mode. Technical terms exact. Max ~400 words. Structure: [what done]. [blocker if any]. [next]. Read repo via tools.`;
}

function seedFromLegacyAgents(legacy: AgentsFile): Record<string, TeamAgent> {
  const now = new Date().toISOString();
  const agents: Record<string, TeamAgent> = {};
  for (const [key, config] of Object.entries(legacy.agents)) {
    if (config.enabled === false) continue;
    const handle = normalizeSlug(config.handle || key);
    const providerHandle = isAgentHandle(handle) ? handle : "cursor";
    agents[handle] = {
      id: handle,
      displayName: handle.charAt(0).toUpperCase() + handle.slice(1),
      providerInstanceId: instanceIdForAgent(providerHandle as AgentHandle),
      model: defaultModelForAgent(providerHandle as AgentHandle),
      role: handle === "cursor" ? "implementer" : handle,
      systemAddon: config.systemAddon,
      enabled: true,
      createdBy: "user",
      createdAt: now,
      dedicatedThreadId: null,
    };
  }
  return agents;
}

export function resolveProviderInstanceId(provider: string): string {
  return String(normalizeProviderInstanceId(provider));
}

export function providerDriverKindForTeamAgent(agent: TeamAgent) {
  const instanceId = String(agent.providerInstanceId);
  if (isAgentHandle(instanceId)) {
    return driverKindForAgent(instanceId);
  }
  return null;
}

export class TeamRegistry {
  readonly repoRoot: string;
  private data: TeamRegistryFile;

  private constructor(repoRoot: string, data: TeamRegistryFile) {
    this.repoRoot = repoRoot;
    this.data = data;
  }

  static load(repoRoot: string, legacyAgentsConfigPath: string | null = null): TeamRegistry {
    const path = teamFilePath(repoRoot);
    if (existsSync(path)) {
      try {
        const parsed = JSON.parse(readFileSync(path, "utf8")) as TeamRegistryFile;
        if (parsed.version === 1 && parsed.agents) {
          const registry = new TeamRegistry(repoRoot, parsed);
          if (registry.normalizeStoredAgents()) {
            registry.save();
          }
          return registry;
        }
      } catch {
        // fall through to seed
      }
    }

    const legacy = loadAgentsConfig(legacyAgentsConfigPath);
    const seeded: TeamRegistryFile = { version: 1, agents: seedFromLegacyAgents(legacy) };
    const registry = new TeamRegistry(repoRoot, seeded);
    registry.save();
    return registry;
  }

  save(): void {
    writeJsonAtomic(teamFilePath(this.repoRoot), this.data);
  }

  normalizeStoredAgents(): boolean {
    let changed = false;
    for (const [key, agent] of Object.entries(this.data.agents)) {
      const normalized = resolveProviderInstanceId(String(agent.providerInstanceId));
      if (normalized !== agent.providerInstanceId) {
        this.data.agents[key] = { ...agent, providerInstanceId: normalized };
        changed = true;
      }
    }
    return changed;
  }

  listEnabled(): TeamAgent[] {
    return Object.values(this.data.agents)
      .filter((agent) => agent.enabled)
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
  }

  mentionHandles(): string[] {
    return this.listEnabled().map((agent) => agent.id);
  }

  resolve(idOrHandle: string | null | undefined): TeamAgent | null {
    if (!idOrHandle) return null;
    const slug = normalizeSlug(idOrHandle);
    const agent = this.data.agents[slug];
    if (!agent || agent.enabled === false) return null;
    return agent;
  }

  onboard(input: OnboardTeamAgentInput): TeamAgent {
    const id = normalizeSlug(input.id);
    if (!id || id.length < 2) {
      throw new Error("Agent id must be at least 2 characters.");
    }
    if (this.data.agents[id] && this.data.agents[id]?.enabled) {
      throw new Error(`Agent @${id} already exists.`);
    }

    const agent: TeamAgent = {
      id,
      displayName: input.displayName.trim() || id,
      providerInstanceId: resolveProviderInstanceId(input.providerInstanceId),
      model: input.model.trim(),
      role: input.role.trim() || "teammate",
      systemAddon: input.systemAddon?.trim() || defaultSystemAddon(input.role),
      enabled: true,
      createdBy: input.createdBy ?? "user",
      createdAt: new Date().toISOString(),
      dedicatedThreadId: input.dedicatedThreadId ?? null,
      ...(input.avatarUrl ? { avatarUrl: input.avatarUrl } : {}),
    };
    this.data.agents[id] = agent;
    this.save();
    return agent;
  }

  setDedicatedThread(agentId: string, threadId: string | null): TeamAgent | null {
    const agent = this.resolve(agentId);
    if (!agent) return null;
    agent.dedicatedThreadId = threadId;
    this.data.agents[agent.id] = agent;
    this.save();
    return agent;
  }
}

export { normalizeSlug };
