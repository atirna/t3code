import type { TeamRegistry } from "../team/registry.ts";
import type { ConversationMessage } from "./types.ts";

export function formatConversationDelta(
  messages: ReadonlyArray<ConversationMessage>,
  readerAgentId: string,
  team: TeamRegistry,
): string {
  if (messages.length === 0) {
    return "No new messages since your last read.";
  }

  const reader = team.resolve(readerAgentId);
  const readerLabel = reader?.displayName ?? readerAgentId;

  const lines = [
    `Shared conversation (${messages.length} new message${messages.length === 1 ? "" : "s"}):`,
    ...messages.map((message) => {
      const author =
        message.authorKind === "user"
          ? "user"
          : (team.resolve(message.agentId ?? message.author)?.displayName ??
            `@${message.agentId ?? message.author}`);
      const mentionNote =
        message.mentions.length > 0
          ? ` [mentions: ${message.mentions.map((id) => `@${team.resolve(id)?.displayName ?? id}`).join(", ")}]`
          : "";
      return `- ${author}: ${message.content.trim()}${mentionNote}`;
    }),
    `You are ${readerLabel} (@${readerAgentId}). Respond in thread; @mention teammates to hand off.`,
  ];
  return lines.join("\n");
}
