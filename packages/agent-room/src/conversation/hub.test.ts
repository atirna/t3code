import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it, afterEach } from "vite-plus/test";

import { RoomConversationHub } from "./hub.ts";

describe("RoomConversationHub", () => {
  let repoRoot: string;

  afterEach(() => {
    if (repoRoot) rmSync(repoRoot, { recursive: true, force: true });
  });

  it("appends user and agent messages and tracks cursors", () => {
    repoRoot = mkdtempSync(join(tmpdir(), "agent-room-hub-"));
    const hub = new RoomConversationHub(repoRoot);

    hub.team.onboard({
      id: "archimedes",
      displayName: "Archimedes",
      providerInstanceId: "claude",
      model: "claude-sonnet-4-20250514",
      role: "reviewer",
    });

    hub.appendUserMessage({ threadId: "t1", content: "@archimedes fix auth" });
    expect(hub.unreadMessages("t1", "archimedes")).toHaveLength(1);

    const delta = hub.formatDeltaForAgent("t1", "archimedes");
    expect(delta).toContain("Archimedes");
    expect(delta).toContain("fix auth");

    hub.markReadThroughLatest("t1", "archimedes");
    expect(hub.unreadMessages("t1", "archimedes")).toHaveLength(0);

    hub.team.onboard({
      id: "nicola",
      displayName: "Nicola",
      providerInstanceId: "claude",
      model: "claude-opus-4-20250514",
      role: "architect",
    });

    const { wakes } = hub.appendAgentMessage({
      threadId: "t1",
      agentId: "archimedes",
      content: "Done. @nicola please review.",
    });
    expect(wakes).toHaveLength(1);
    expect(wakes[0]?.targetAgentId).toBe("nicola");
  });
});
