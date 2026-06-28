import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import type { HandoffArtifact, SessionArtifact, TurnArtifact } from "../types.ts";

export const AGENT_ROOM_DIR = ".agent-room";

export function agentRoomRoot(repoRoot: string): string {
  return join(repoRoot, AGENT_ROOM_DIR);
}

function writeJsonAtomic(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.tmp-${process.pid}`;
  writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  renameSync(tmp, path);
}

function readJson<T>(path: string): T | null {
  try {
    return JSON.parse(readFileSync(path, "utf8")) as T;
  } catch {
    return null;
  }
}

export class ArtifactStore {
  readonly repoRoot: string;

  constructor(repoRoot: string) {
    this.repoRoot = repoRoot;
  }

  root(): string {
    return agentRoomRoot(this.repoRoot);
  }

  ensureLayout(): void {
    const root = this.root();
    for (const sub of ["sessions", "turns", "handoffs"]) {
      mkdirSync(join(root, sub), { recursive: true });
    }
    const workspacePath = join(root, "workspace.json");
    if (!existsSync(workspacePath)) {
      writeJsonAtomic(workspacePath, {
        repo_root: this.repoRoot,
        updated_at: new Date().toISOString(),
      });
    }
  }

  writeSession(session: SessionArtifact): void {
    this.ensureLayout();
    writeJsonAtomic(join(this.root(), "sessions", `${session.thread_id}.json`), session);
  }

  readSession(threadId: string): SessionArtifact | null {
    return readJson<SessionArtifact>(join(this.root(), "sessions", `${threadId}.json`));
  }

  writeTurn(turn: TurnArtifact): void {
    this.ensureLayout();
    writeJsonAtomic(join(this.root(), "turns", `${turn.turn_id}.json`), turn);
  }

  readTurn(turnId: string): TurnArtifact | null {
    return readJson<TurnArtifact>(join(this.root(), "turns", `${turnId}.json`));
  }

  writeHandoff(handoff: HandoffArtifact): void {
    this.ensureLayout();
    writeJsonAtomic(join(this.root(), "handoffs", `${handoff.handoff_id}.json`), handoff);
  }
}
