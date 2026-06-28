import {
  buildWakeTurnMessageText,
  markWakeProcessed,
  readPendingWakes,
  agentRoomWakeTitleSeed,
  type WakeRequest,
} from "@t3tools/agent-room/conversation";
import { modelSelectionForTeamAgent, TeamRegistry } from "@t3tools/agent-room/team";
import {
  CommandId,
  DEFAULT_PROVIDER_INTERACTION_MODE,
  MessageId,
  type ModelSelection,
  type OrchestrationCommand,
  ProviderInstanceId,
  type RuntimeMode,
  ThreadId,
  type OrchestrationProjectShell,
  type OrchestrationThreadShell,
} from "@t3tools/contracts";
import type * as Crypto from "effect/Crypto";
import * as Effect from "effect/Effect";

import { enrichThreadTurnStartCommand } from "./TurnCoordination.ts";
import type { OrchestrationDispatchError } from "../orchestration/Errors.ts";

export function buildWakeTurnStartCommand(input: {
  wake: WakeRequest;
  modelSelection: ModelSelection;
  commandId: CommandId;
  messageId: MessageId;
  createdAt: string;
  runtimeMode: RuntimeMode;
  interactionMode: OrchestrationThreadShell["interactionMode"];
  registry: TeamRegistry;
}): Extract<OrchestrationCommand, { type: "thread.turn.start" }> {
  const targetAgent = input.registry.resolve(input.wake.targetAgentId);
  const sourceAgent = input.wake.sourceAgentId
    ? input.registry.resolve(input.wake.sourceAgentId)
    : null;
  if (!targetAgent) {
    throw new Error(`Unknown wake target @${input.wake.targetAgentId}`);
  }

  return {
    type: "thread.turn.start",
    commandId: input.commandId,
    threadId: ThreadId.make(input.wake.threadId),
    message: {
      messageId: input.messageId,
      role: "user",
      text: buildWakeTurnMessageText({
        wake: input.wake,
        targetAgent,
        sourceAgent,
      }),
      attachments: [],
    },
    modelSelection: input.modelSelection,
    titleSeed: agentRoomWakeTitleSeed(input.wake.id),
    runtimeMode: input.runtimeMode,
    interactionMode: input.interactionMode,
    createdAt: input.createdAt,
  };
}

export const dispatchNextPendingWakeForThread = (input: {
  workspaceRoot: string;
  thread: OrchestrationThreadShell;
  project: OrchestrationProjectShell;
  agentsConfigPath: string;
  createdAt: string;
  crypto: Crypto.Crypto;
  orchestrationDispatch: (
    command: OrchestrationCommand,
  ) => Effect.Effect<{ readonly sequence: number }, OrchestrationDispatchError>;
}) =>
  Effect.gen(function* () {
    if (input.thread.session?.activeTurnId || input.thread.session?.status === "running") {
      return false;
    }

    const registry = TeamRegistry.load(input.workspaceRoot, input.agentsConfigPath);
    const pending = readPendingWakes(input.workspaceRoot, {
      threadId: input.thread.id,
      unprocessedOnly: true,
    });
    const wake = pending[0];
    if (!wake) return false;

    const targetAgent = registry.resolve(wake.targetAgentId);
    if (!targetAgent) {
      markWakeProcessed(input.workspaceRoot, wake.id);
      return false;
    }

    const modelSelection = modelSelectionForTeamAgent(targetAgent);
    const wakeCommandId = CommandId.make(`agent-room-wake:${yield* input.crypto.randomUUIDv4}`);
    const command = buildWakeTurnStartCommand({
      wake,
      modelSelection,
      commandId: wakeCommandId,
      messageId: MessageId.make(yield* input.crypto.randomUUIDv4),
      createdAt: input.createdAt,
      runtimeMode: input.thread.session?.runtimeMode ?? "full-access",
      interactionMode: input.thread.interactionMode ?? DEFAULT_PROVIDER_INTERACTION_MODE,
      registry,
    });

    const enriched = enrichThreadTurnStartCommand({
      command,
      thread: input.thread,
      project: input.project,
      agentsConfigPath: input.agentsConfigPath,
    });

    if (!enriched.ok) {
      markWakeProcessed(input.workspaceRoot, wake.id);
      return false;
    }

    if (enriched.value.branch !== undefined || enriched.value.worktreePath !== undefined) {
      yield* input.orchestrationDispatch({
        type: "thread.meta.update",
        commandId: CommandId.make(`agent-room-wake-meta:${yield* input.crypto.randomUUIDv4}`),
        threadId: command.threadId,
        ...(enriched.value.branch !== undefined ? { branch: enriched.value.branch } : {}),
        ...(enriched.value.worktreePath !== undefined
          ? { worktreePath: enriched.value.worktreePath }
          : {}),
      });
    }

    yield* input.orchestrationDispatch(enriched.value.command);
    markWakeProcessed(input.workspaceRoot, wake.id);
    return true;
  });
