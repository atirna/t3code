import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { agentRoomRoot } from "../artifacts/store.ts";
import type { AgentCursorState } from "./types.ts";

function cursorsDir(repoRoot: string): string {
  return join(agentRoomRoot(repoRoot), "cursors");
}

function cursorPath(repoRoot: string, threadId: string): string {
  return join(cursorsDir(repoRoot), `${threadId}.json`);
}

interface CursorFile {
  threadId: string;
  agents: Record<string, AgentCursorState>;
}

function writeJsonAtomic(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.tmp-${process.pid}`;
  writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  renameSync(tmp, path);
}

function readCursorFile(repoRoot: string, threadId: string): CursorFile {
  const path = cursorPath(repoRoot, threadId);
  if (!existsSync(path)) {
    return { threadId, agents: {} };
  }
  try {
    const raw = JSON.parse(readFileSync(path, "utf8")) as CursorFile & {
      agents: Record<string, AgentCursorState & { agentHandle?: string }>;
    };
    for (const [key, state] of Object.entries(raw.agents)) {
      if (state.agentHandle && !state.agentId) {
        state.agentId = state.agentHandle;
      }
      raw.agents[key] = state;
    }
    return raw;
  } catch {
    return { threadId, agents: {} };
  }
}

export class AgentCursorStore {
  readonly repoRoot: string;

  constructor(repoRoot: string) {
    this.repoRoot = repoRoot;
  }

  ensureLayout(): void {
    mkdirSync(cursorsDir(this.repoRoot), { recursive: true });
  }

  get(threadId: string, agentId: string): AgentCursorState {
    const file = readCursorFile(this.repoRoot, threadId);
    const existing = file.agents[agentId];
    if (existing) return existing;
    return {
      threadId,
      agentId,
      lastReadMessageId: null,
      updatedAt: new Date().toISOString(),
    };
  }

  set(threadId: string, state: AgentCursorState): void {
    this.ensureLayout();
    const file = readCursorFile(this.repoRoot, threadId);
    file.agents[state.agentId] = state;
    writeJsonAtomic(cursorPath(this.repoRoot, threadId), file);
  }

  advance(threadId: string, agentId: string, lastReadMessageId: string | null): void {
    this.set(threadId, {
      threadId,
      agentId,
      lastReadMessageId,
      updatedAt: new Date().toISOString(),
    });
  }
}
