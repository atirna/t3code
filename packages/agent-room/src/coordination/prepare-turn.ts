import { assemblePrompt } from "../context/assembler.ts";
import { ArtifactStore } from "../artifacts/store.ts";
import { RoomConversationHub } from "../conversation/hub.ts";
import { createWorktree, resolveCwd } from "../git/worktree.ts";
import { leaseAcquireIfFree, leasePathForRepo, leaseRelease } from "../lease/repo-lease.ts";
import { loadAgentsConfig } from "../agents-config.ts";
import { processTeamOnboardCommands } from "../team/onboard.ts";
import { TeamRegistry } from "../team/registry.ts";
import type { TeamAgent } from "../team/types.ts";
import {
  resolveTeamAgentForTurn,
  taskTextFromMessage,
} from "../team/routing.ts";

export interface PrepareTurnInput {
  threadId: string;
  workspaceRoot: string;
  messageText: string;
  agentId: string | null;
  existingBranch: string | null;
  existingWorktreePath: string | null;
  agentsConfigPath?: string | null;
  createdBy?: string;
}

export type PrepareTurnResult =
  | {
      ok: true;
      messageText: string;
      branch: string | null;
      worktreePath: string | null;
      tokenEstimate: number;
      agent: TeamAgent;
      onboardedAgents: ReadonlyArray<TeamAgent>;
    }
  | {
      ok: false;
      error: string;
      kind: "agent_disabled" | "lease_busy" | "worktree";
    };

export function parseTaskFromMessage(
  messageText: string,
  registry: TeamRegistry,
): {
  agent: TeamAgent | null;
  taskText: string;
  isReview: boolean;
} {
  const agent = resolveTeamAgentForTurn({ messageText, registry });
  const taskText = taskTextFromMessage(messageText, registry) || messageText.trim();
  const isReview = /\breview\b/i.test(taskText);
  return { agent, taskText, isReview };
}

export function prepareTurnCoordination(input: PrepareTurnInput): PrepareTurnResult {
  const registry = TeamRegistry.load(input.workspaceRoot, input.agentsConfigPath ?? null);
  const hub = new RoomConversationHub(input.workspaceRoot, input.agentsConfigPath ?? null);

  const onboard = processTeamOnboardCommands({
    content: input.messageText,
    registry,
    createdBy: input.createdBy ?? "user",
  });
  const workingMessage = onboard.strippedContent || input.messageText;

  const parsed = parseTaskFromMessage(workingMessage, registry);
  const agent =
    (input.agentId ? registry.resolve(input.agentId) : null) ??
    parsed.agent ??
    registry.resolve("cursor");
  if (!agent) {
    return {
      ok: false,
      error: "No agent available for this turn.",
      kind: "agent_disabled",
    };
  }

  const mode = parsed.isReview ? "review" : "implement";
  const task = parsed.taskText || "Continue prior task.";
  const artifacts = new ArtifactStore(input.workspaceRoot);
  artifacts.ensureLayout();

  const session = artifacts.readSession(input.threadId);
  const useIsolatedWorktree = mode === "implement" && !session?.worktree && !input.existingWorktreePath;

  let cwd = resolveCwd({
    repoRoot: input.workspaceRoot,
    worktree: session?.worktree ?? input.existingWorktreePath,
  });
  let branch = session?.branch ?? input.existingBranch;
  let worktree = session?.worktree ?? input.existingWorktreePath;

  const leaseOwner = `t3-agent-room:${input.threadId}:${agent.id}`;
  const leasePath = leasePathForRepo(input.workspaceRoot);
  const agents = loadAgentsConfig(input.agentsConfigPath ?? null);
  const ttlSec = agents.defaults.leaseTtlMin * 60;

  if (mode === "implement" && !useIsolatedWorktree && !worktree) {
    const lease = leaseAcquireIfFree(leasePath, leaseOwner, ttlSec);
    if (!lease.acquired) {
      return {
        ok: false,
        error: `Repo busy (held by ${lease.active_owner ?? "unknown"}).`,
        kind: "lease_busy",
      };
    }
  }

  if (useIsolatedWorktree) {
    try {
      const wt = createWorktree(input.workspaceRoot, input.threadId);
      worktree = wt.worktreePath;
      branch = wt.branch;
      cwd = wt.worktreePath;
    } catch (err) {
      return { ok: false, error: `Worktree create failed: ${String(err)}`, kind: "worktree" };
    }
  }

  const priorTurn = session?.last_turn_id ? artifacts.readTurn(session.last_turn_id) : null;
  const conversationDelta = hub.formatDeltaForAgent(input.threadId, agent.id);

  const assembled = assemblePrompt({
    agentHandle: agent.id,
    mode,
    task,
    cwd,
    systemAddon: `${agent.systemAddon}\nPersona: ${agent.displayName} (${agent.role}). Provider model: ${agent.model}.`,
    branch,
    worktree,
    priorTurns: priorTurn ? [priorTurn] : [],
    conversationDelta,
    artifacts,
  });

  hub.markReadThroughLatest(input.threadId, agent.id);

  artifacts.writeSession({
    thread_id: input.threadId,
    agent_handle: agent.id,
    worktree,
    branch,
    cwd,
    last_active_at: new Date().toISOString(),
    last_turn_id: session?.last_turn_id ?? null,
  });

  if (mode === "implement" && !useIsolatedWorktree && !worktree) {
    leaseRelease(leasePath, leaseOwner);
  }

  return {
    ok: true,
    messageText: assembled.text,
    branch,
    worktreePath: worktree,
    tokenEstimate: assembled.tokenEstimate,
    agent,
    onboardedAgents: onboard.agents,
  };
}
