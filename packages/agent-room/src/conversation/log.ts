import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { join } from "node:path";

import { agentRoomRoot } from "../artifacts/store.ts";
import { TeamRegistry } from "../team/registry.ts";
import { parseTeamAgentMentions } from "../team/routing.ts";
import type { ConversationAuthorKind, ConversationMessage } from "./types.ts";

function conversationDir(repoRoot: string): string {
  return join(agentRoomRoot(repoRoot), "conversation");
}

function logPath(repoRoot: string, threadId: string): string {
  return join(conversationDir(repoRoot), `${threadId}.jsonl`);
}

function parseLine(line: string): ConversationMessage | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  try {
    const parsed = JSON.parse(trimmed) as ConversationMessage & {
      agentHandle?: string;
      mentions?: ReadonlyArray<string>;
    };
    if (parsed.agentHandle && !parsed.agentId) {
      parsed.agentId = parsed.agentHandle;
    }
    if (parsed.mentions?.length && typeof parsed.mentions[0] === "string") {
      return parsed;
    }
    return parsed;
  } catch {
    return null;
  }
}

export class ConversationLog {
  readonly repoRoot: string;
  readonly team: TeamRegistry;

  constructor(repoRoot: string, team: TeamRegistry) {
    this.repoRoot = repoRoot;
    this.team = team;
  }

  ensureLayout(): void {
    mkdirSync(conversationDir(this.repoRoot), { recursive: true });
  }

  append(input: {
    threadId: string;
    authorKind: ConversationAuthorKind;
    author: string;
    content: string;
    agentId?: string;
    turnId?: string;
    mentions?: ReadonlyArray<string>;
  }): ConversationMessage {
    this.ensureLayout();
    const mentions =
      input.mentions ??
      parseTeamAgentMentions(input.content, this.team).map((agent) => agent.id);
    const message: ConversationMessage = {
      id: randomUUID(),
      threadId: input.threadId,
      authorKind: input.authorKind,
      author: input.author,
      content: input.content.trim(),
      mentions,
      createdAt: new Date().toISOString(),
      ...(input.agentId ? { agentId: input.agentId } : {}),
      ...(input.turnId ? { turnId: input.turnId } : {}),
    };
    appendFileSync(logPath(this.repoRoot, input.threadId), `${JSON.stringify(message)}\n`, "utf8");
    return message;
  }

  readAll(threadId: string): ConversationMessage[] {
    const path = logPath(this.repoRoot, threadId);
    if (!existsSync(path)) return [];
    const lines = readFileSync(path, "utf8").split("\n");
    const messages: ConversationMessage[] = [];
    for (const line of lines) {
      const parsed = parseLine(line);
      if (parsed) messages.push(parsed);
    }
    return messages;
  }

  readSince(threadId: string, afterMessageId: string | null): ConversationMessage[] {
    const all = this.readAll(threadId);
    if (!afterMessageId) return all;
    const index = all.findIndex((message) => message.id === afterMessageId);
    if (index === -1) return all;
    return all.slice(index + 1);
  }

  latestMessageId(threadId: string): string | null {
    const all = this.readAll(threadId);
    return all.length > 0 ? all[all.length - 1]!.id : null;
  }
}
