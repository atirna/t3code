import { existsSync, readFileSync } from "node:fs";

import type { AgentConfig, AgentsFile } from "./types.ts";

const DEFAULT_AGENTS: AgentsFile = {
  agents: {
    cursor: {
      handle: "cursor",
      systemAddon:
        "Final reply caveman full mode. Technical terms exact. Max ~400 words. Structure: [what done]. [branch/commit]. [blocker if any]. [next]. No tool logs in reply. Repo has code — read via tools, do not ask for pasted files.",
    },
    claude: {
      handle: "claude",
      systemAddon: "Final reply caveman full mode. Same output contract as cursor agent.",
      enabled: true,
    },
    codex: {
      handle: "codex",
      systemAddon: "Final reply caveman full mode. Same output contract as cursor agent.",
      enabled: true,
    },
  },
  defaults: {
    leaseTtlMin: 90,
    summaryTokenCap: 600,
    filesChangedCap: 20,
  },
};

let cachedPath: string | null = null;
let cachedAgents: AgentsFile = DEFAULT_AGENTS;

export function loadAgentsConfig(path: string | null = null): AgentsFile {
  if (path && path === cachedPath) return cachedAgents;
  if (!path || !existsSync(path)) {
    cachedPath = path;
    cachedAgents = DEFAULT_AGENTS;
    return cachedAgents;
  }
  cachedPath = path;
  cachedAgents = { ...DEFAULT_AGENTS, ...JSON.parse(readFileSync(path, "utf8")) };
  return cachedAgents;
}

export function resolveAgent(handle: string, config = cachedAgents): AgentConfig | null {
  const normalized = handle.toLowerCase().replace(/^@/, "");
  const agent = config.agents[normalized];
  if (!agent || agent.enabled === false) return null;
  return agent;
}
