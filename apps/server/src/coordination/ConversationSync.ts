import { processTeamOnboardCommands } from "@t3tools/agent-room/team";
import {
  appendWakeRequests,
  computeUserMessageWakeRequests,
  RoomConversationHub,
  type ConversationMessage,
  type WakeRequest,
} from "@t3tools/agent-room/conversation";
import {
  agentHandleForDriverKind,
  isAgentHandle,
  parseAgentFromPrompt,
  type AgentHandle,
} from "@t3tools/shared/agentRouting";
import { TeamRegistry } from "@t3tools/agent-room/team";
import { resolveTeamAgentForTurn } from "@t3tools/agent-room/team";
import type {
  MessageId,
  ModelSelection,
  OrchestrationMessage,
  ProviderDriverKind,
} from "@t3tools/contracts";

export function resolveAgentHandleFromTurn(input: {
  messageText: string;
  modelSelection?: ModelSelection | null;
  providerDriverKind?: ProviderDriverKind | null;
}): AgentHandle | null {
  const fromPrompt = parseAgentFromPrompt(input.messageText);
  if (fromPrompt) return fromPrompt;

  const instanceId = input.modelSelection?.instanceId;
  if (instanceId && isAgentHandle(String(instanceId))) {
    return String(instanceId) as AgentHandle;
  }

  if (input.providerDriverKind) {
    return agentHandleForDriverKind(input.providerDriverKind);
  }

  return null;
}

export function resolveTeamAgentIdFromTurn(input: {
  workspaceRoot: string;
  agentsConfigPath?: string | null;
  messageText: string;
  modelSelection?: ModelSelection | null;
  providerDriverKind?: ProviderDriverKind | null;
}): string | null {
  const registry = TeamRegistry.load(input.workspaceRoot, input.agentsConfigPath ?? null);
  const legacy = resolveAgentHandleFromTurn(input);
  const agent = resolveTeamAgentForTurn({
    messageText: input.messageText,
    explicitAgentId: legacy,
    registry,
  });
  return agent?.id ?? legacy;
}

export function syncUserMessageToConversationLog(input: {
  workspaceRoot: string;
  threadId: string;
  messageText: string;
  turnId?: string;
  agentsConfigPath?: string | null;
}): ConversationMessage {
  const hub = new RoomConversationHub(input.workspaceRoot, input.agentsConfigPath ?? null);
  processTeamOnboardCommands({
    content: input.messageText,
    registry: hub.team,
    createdBy: "user",
  });
  return hub.appendUserMessage({
    threadId: input.threadId,
    content: input.messageText,
    ...(input.turnId ? { turnId: input.turnId } : {}),
  });
}

export function queueUserMessageWakes(input: {
  workspaceRoot: string;
  message: ConversationMessage;
  executingAgentId: string;
  agentsConfigPath?: string | null;
}): WakeRequest[] {
  const hub = new RoomConversationHub(input.workspaceRoot, input.agentsConfigPath ?? null);
  const wakes = computeUserMessageWakeRequests({
    message: input.message,
    executingAgentId: input.executingAgentId,
    team: hub.team,
  });
  appendWakeRequests(input.workspaceRoot, wakes);
  return wakes;
}

export function syncAgentMessageToConversationLog(input: {
  workspaceRoot: string;
  threadId: string;
  agentId: string;
  content: string;
  turnId?: string;
  agentsConfigPath?: string | null;
}): WakeRequest[] {
  if (!input.content.trim()) return [];
  const hub = new RoomConversationHub(input.workspaceRoot, input.agentsConfigPath ?? null);
  processTeamOnboardCommands({
    content: input.content,
    registry: hub.team,
    createdBy: input.agentId,
  });
  const { wakes } = hub.appendAgentMessage({
    threadId: input.threadId,
    agentId: input.agentId,
    content: input.content,
    ...(input.turnId ? { turnId: input.turnId } : {}),
  });
  return wakes;
}

export function extractAssistantTextForTurn(input: {
  messages: ReadonlyArray<OrchestrationMessage>;
  turnId: string;
  assistantMessageIds: ReadonlySet<MessageId>;
}): string {
  const parts: string[] = [];
  for (const messageId of input.assistantMessageIds) {
    const message = input.messages.find((entry) => entry.id === messageId);
    if (message?.text.trim()) parts.push(message.text.trim());
  }
  if (parts.length === 0) {
    for (const message of input.messages) {
      if (message.role !== "assistant") continue;
      if (message.turnId !== input.turnId) continue;
      if (message.text.trim()) parts.push(message.text.trim());
    }
  }
  return parts.join("\n\n").trim();
}

export function syncAgentTurnCompleteToConversationLog(input: {
  workspaceRoot: string;
  threadId: string;
  providerDriverKind: ProviderDriverKind;
  turnId: string;
  messages: ReadonlyArray<OrchestrationMessage>;
  assistantMessageIds: ReadonlySet<MessageId>;
  agentsConfigPath?: string | null;
  sessionAgentId?: string | null;
}): WakeRequest[] {
  const registry = TeamRegistry.load(input.workspaceRoot, input.agentsConfigPath ?? null);
  const agentId =
    input.sessionAgentId ??
    resolveTeamAgentIdFromTurn({
      workspaceRoot: input.workspaceRoot,
      agentsConfigPath: input.agentsConfigPath ?? null,
      messageText: "",
      providerDriverKind: input.providerDriverKind,
    });
  if (!agentId) return [];

  const content = extractAssistantTextForTurn({
    messages: input.messages,
    turnId: input.turnId,
    assistantMessageIds: input.assistantMessageIds,
  });
  if (!content) return [];

  return syncAgentMessageToConversationLog({
    workspaceRoot: input.workspaceRoot,
    threadId: input.threadId,
    agentId,
    content,
    ...(input.turnId ? { turnId: input.turnId } : {}),
    ...(input.agentsConfigPath !== undefined ? { agentsConfigPath: input.agentsConfigPath } : {}),
  });
}
