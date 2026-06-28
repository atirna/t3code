import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it, afterEach } from "vite-plus/test";

import { prepareTurnCoordination } from "./prepare-turn.ts";

describe("prepareTurnCoordination", () => {
  let repoRoot: string;

  afterEach(() => {
    if (repoRoot) rmSync(repoRoot, { recursive: true, force: true });
  });

  it("onboards team agents from @team add commands", () => {
    repoRoot = mkdtempSync(join(tmpdir(), "agent-room-prepare-"));
    const result = prepareTurnCoordination({
      threadId: "thread-1",
      workspaceRoot: repoRoot,
      messageText:
        '@team add archimedes "Archimedes" claude claude-sonnet-4-20250514 reviewer @archimedes review auth',
      agentId: null,
      existingBranch: null,
      existingWorktreePath: null,
      agentsConfigPath: null,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.onboardedAgents.some((agent) => agent.id === "archimedes")).toBe(true);
      expect(result.agent.id).toBe("archimedes");
    }
  });
});
