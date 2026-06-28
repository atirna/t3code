import type { AgentHandle } from "@t3tools/shared/agentRouting";

export type ConversationAuthorKind = "user" | "agent" | "system";

export interface ConversationMessage {
  id: string;
  threadId: string;
  authorKind: ConversationAuthorKind;
  /** Display author: `user` or a team agent id. */
  author: string;
  /** Team agent id when authorKind is agent. */
  agentId?: string;
  content: string;
  /** Team agent ids mentioned in content. */
  mentions: ReadonlyArray<string>;
  turnId?: string;
  createdAt: string;
}

export interface AgentCursorState {
  threadId: string;
  /** Team agent id. */
  agentId: string;
  lastReadMessageId: string | null;
  updatedAt: string;
}

export interface WakeRequest {
  id: string;
  threadId: string;
  targetAgentId: string;
  sourceMessageId: string;
  sourceAgentId: string | null;
  taskHint: string;
  createdAt: string;
  processedAt?: string;
}
