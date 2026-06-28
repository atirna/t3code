import { ArtifactStore } from "../artifacts/store.ts";
import { loadAgentsConfig } from "../agents-config.ts";
import { compressTurnOutput } from "../context/compressor.ts";
import type { TurnArtifact } from "../types.ts";
import { stripAgentFromPrompt } from "@t3tools/shared/agentRouting";

export function writeTurnArtifactOnComplete(input: {
  workspaceRoot: string;
  threadId: string;
  turnId: string;
  agentId: string;
  messages: ReadonlyArray<{ role: string; text: string; turnId?: string | null }>;
  assistantText: string;
  turnFailed: boolean;
  branch?: string | null;
  worktreePath?: string | null;
}): void {
  if (!input.assistantText.trim()) return;

  const artifacts = new ArtifactStore(input.workspaceRoot);
  artifacts.ensureLayout();
  const agents = loadAgentsConfig(null);
  const session = artifacts.readSession(input.threadId);

  let taskText = "Continue prior task.";
  for (const message of input.messages) {
    if (message.role !== "user") continue;
    if (message.turnId && message.turnId !== input.turnId) continue;
    if (!message.text.trim()) continue;
    taskText = stripAgentFromPrompt(message.text) || message.text.trim();
    if (message.turnId === input.turnId) break;
  }

  const turn: TurnArtifact = {
    turn_id: input.turnId,
    thread_id: input.threadId,
    agent: input.agentId,
    status: input.turnFailed ? "failed" : "done",
    task: taskText.slice(0, 200),
    branch: input.branch ?? session?.branch ?? null,
    worktree: input.worktreePath ?? session?.worktree ?? null,
    commit: null,
    files_changed: [],
    summary_caveman: compressTurnOutput(
      input.assistantText,
      agents.defaults.summaryTokenCap,
    ),
    created_at: new Date().toISOString(),
  };

  artifacts.writeTurn(turn);
  artifacts.writeSession({
    thread_id: input.threadId,
    agent_handle: input.agentId,
    worktree: turn.worktree,
    branch: turn.branch,
    cwd: session?.cwd ?? input.workspaceRoot,
    last_active_at: turn.created_at,
    last_turn_id: input.turnId,
  });
}
