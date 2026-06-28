import { prepareTurnCoordination } from "@t3tools/agent-room/prepare-turn";
import { isAgentRoomWakeTitleSeed } from "@t3tools/agent-room/conversation";
import { modelSelectionForTeamAgent } from "@t3tools/agent-room/team";
import { type OrchestrationCommand } from "@t3tools/contracts";
import type { OrchestrationProjectShell, OrchestrationThreadShell } from "@t3tools/contracts";
import { resolveTeamAgentForTurn } from "@t3tools/agent-room/team";
import { TeamRegistry } from "@t3tools/agent-room/team";

import {
  queueUserMessageWakes,
  resolveAgentHandleFromTurn,
  syncUserMessageToConversationLog,
} from "./ConversationSync.ts";
import { AgentRoomTurnCoordinationError } from "./paths.ts";

export interface EnrichedThreadTurnStart {
  readonly command: Extract<OrchestrationCommand, { type: "thread.turn.start" }>;
  readonly branch: string | null | undefined;
  readonly worktreePath: string | null | undefined;
  readonly onboardedAgentIds: ReadonlyArray<string>;
}

export const enrichThreadTurnStartCommand = (input: {
  command: Extract<OrchestrationCommand, { type: "thread.turn.start" }>;
  thread: OrchestrationThreadShell;
  project: OrchestrationProjectShell;
  agentsConfigPath: string;
}):
  | { ok: true; value: EnrichedThreadTurnStart }
  | { ok: false; error: AgentRoomTurnCoordinationError } => {
  const userMessage = isAgentRoomWakeTitleSeed(input.command.titleSeed)
    ? null
    : syncUserMessageToConversationLog({
        workspaceRoot: input.project.workspaceRoot,
        threadId: input.command.threadId,
        messageText: input.command.message.text,
        agentsConfigPath: input.agentsConfigPath,
      });

  const registry = TeamRegistry.load(input.project.workspaceRoot, input.agentsConfigPath);
  const legacyHandle = resolveAgentHandleFromTurn({
    messageText: input.command.message.text,
    modelSelection: input.command.modelSelection ?? null,
  });

  const prepared = prepareTurnCoordination({
    threadId: input.command.threadId,
    workspaceRoot: input.project.workspaceRoot,
    messageText: input.command.message.text,
    agentId:
      resolveTeamAgentForTurn({
        messageText: input.command.message.text,
        explicitAgentId: legacyHandle,
        registry,
      })?.id ?? legacyHandle,
    existingBranch: input.thread.branch,
    existingWorktreePath: input.thread.worktreePath,
    agentsConfigPath: input.agentsConfigPath,
    createdBy: "user",
  });

  if (!prepared.ok) {
    return {
      ok: false,
      error: new AgentRoomTurnCoordinationError({
        kind: prepared.kind,
        message: prepared.error,
      }),
    };
  }

  const branchChanged = prepared.branch !== input.thread.branch;
  const worktreeChanged = prepared.worktreePath !== input.thread.worktreePath;

  if (userMessage) {
    queueUserMessageWakes({
      workspaceRoot: input.project.workspaceRoot,
      message: userMessage,
      executingAgentId: prepared.agent.id,
      agentsConfigPath: input.agentsConfigPath,
    });
  }

  return {
    ok: true,
    value: {
      command: {
        ...input.command,
        message: {
          ...input.command.message,
          text: prepared.messageText,
        },
        modelSelection: modelSelectionForTeamAgent(prepared.agent),
      },
      branch: branchChanged ? prepared.branch : undefined,
      worktreePath: worktreeChanged ? prepared.worktreePath : undefined,
      onboardedAgentIds: prepared.onboardedAgents.map((agent) => agent.id),
    },
  };
};
