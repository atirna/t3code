import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it, afterEach } from "vite-plus/test";

import { ArtifactStore } from "../artifacts/store.ts";
import { writeTurnArtifactOnComplete } from "./turn-artifact.ts";

describe("writeTurnArtifactOnComplete", () => {
  let repoRoot: string;

  afterEach(() => {
    if (repoRoot) rmSync(repoRoot, { recursive: true, force: true });
  });

  it("writes turn artifact and updates session last_turn_id", () => {
    repoRoot = mkdtempSync(join(tmpdir(), "agent-room-turn-"));
    writeTurnArtifactOnComplete({
      workspaceRoot: repoRoot,
      threadId: "thread-1",
      turnId: "turn-1",
      agentId: "cursor",
      messages: [{ role: "user", text: "@cursor fix auth", turnId: "turn-1" }],
      assistantText: "Fixed the auth module.",
      turnFailed: false,
    });

    const artifacts = new ArtifactStore(repoRoot);
    const turn = artifacts.readTurn("turn-1");
    const session = artifacts.readSession("thread-1");

    expect(turn?.agent).toBe("cursor");
    expect(turn?.summary_caveman).toContain("Fixed");
    expect(session?.last_turn_id).toBe("turn-1");
  });
});
