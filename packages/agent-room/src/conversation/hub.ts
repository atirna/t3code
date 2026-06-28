import { TeamRegistry } from "../team/registry.ts";
import { AgentCursorStore } from "./cursors.ts";
import { formatConversationDelta } from "./format.ts";
import { ConversationLog } from "./log.ts";
import { appendWakeRequests, computeWakeRequests } from "./orchestrator.ts";
import type { ConversationMessage, WakeRequest } from "./types.ts";

export class RoomConversationHub {
  readonly repoRoot: string;
  readonly team: TeamRegistry;
  readonly log: ConversationLog;
  readonly cursors: AgentCursorStore;

  constructor(repoRoot: string, legacyAgentsConfigPath: string | null = null) {
    this.repoRoot = repoRoot;
    this.team = TeamRegistry.load(repoRoot, legacyAgentsConfigPath);
    this.log = new ConversationLog(repoRoot, this.team);
    this.cursors = new AgentCursorStore(repoRoot);
  }

  appendUserMessage(input: {
    threadId: string;
    content: string;
    turnId?: string;
  }): ConversationMessage {
    return this.log.append({
      threadId: input.threadId,
      authorKind: "user",
      author: "user",
      content: input.content,
      ...(input.turnId ? { turnId: input.turnId } : {}),
    });
  }

  appendAgentMessage(input: {
    threadId: string;
    agentId: string;
    content: string;
    turnId?: string;
  }): { message: ConversationMessage; wakes: WakeRequest[] } {
    const agent = this.team.resolve(input.agentId);
    const message = this.log.append({
      threadId: input.threadId,
      authorKind: "agent",
      author: input.agentId,
      agentId: input.agentId,
      content: input.content,
      ...(input.turnId ? { turnId: input.turnId } : {}),
    });
    const wakes = computeWakeRequests({
      message,
      sourceAgentId: input.agentId,
      team: this.team,
    });
    appendWakeRequests(this.repoRoot, wakes);
    return { message, wakes };
  }

  unreadMessages(threadId: string, agentId: string): ConversationMessage[] {
    const cursor = this.cursors.get(threadId, agentId);
    return this.log.readSince(threadId, cursor.lastReadMessageId);
  }

  formatDeltaForAgent(threadId: string, agentId: string): string {
    return formatConversationDelta(this.unreadMessages(threadId, agentId), agentId, this.team);
  }

  markReadThroughLatest(threadId: string, agentId: string): void {
    const latestId = this.log.latestMessageId(threadId);
    this.cursors.advance(threadId, agentId, latestId);
  }

  markReadThrough(threadId: string, agentId: string, messageId: string | null): void {
    this.cursors.advance(threadId, agentId, messageId);
  }
}
