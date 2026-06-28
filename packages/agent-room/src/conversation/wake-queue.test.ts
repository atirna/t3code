import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it, afterEach } from "vite-plus/test";

import { appendWakeRequests, computeUserMessageWakeRequests, computeWakeRequests } from "./orchestrator.ts";
import { ConversationLog } from "./log.ts";
import { agentRoomWakeTitleSeed, buildWakeTurnMessageText } from "./wake-message.ts";
import { markWakeProcessed, readPendingWakes } from "./wake-queue.ts";
import { TeamRegistry } from "../team/registry.ts";

describe("wake queue", () => {
  let repoRoot: string;

  afterEach(() => {
    if (repoRoot) rmSync(repoRoot, { recursive: true, force: true });
  });

  it("queues, reads, and marks wakes processed", () => {
    repoRoot = mkdtempSync(join(tmpdir(), "agent-room-wake-"));
    const team = TeamRegistry.load(repoRoot, null);
    team.onboard({
      id: "nicola",
      displayName: "Nicola",
      providerInstanceId: "claude",
      model: "claude-opus-4-20250514",
      role: "architect",
    });
    const log = new ConversationLog(repoRoot, team);
    const message = log.append({
      threadId: "t1",
      authorKind: "agent",
      author: "cursor",
      agentId: "cursor",
      content: "Please @nicola review this.",
    });
    const wakes = computeWakeRequests({ message, sourceAgentId: "cursor", team });
    appendWakeRequests(repoRoot, wakes);

    expect(readPendingWakes(repoRoot)).toHaveLength(1);
    const wake = readPendingWakes(repoRoot)[0]!;
    const target = team.resolve(wake.targetAgentId)!;
    expect(
      buildWakeTurnMessageText({ wake, targetAgent: target, sourceAgent: team.resolve("cursor") }),
    ).toContain("@nicola");
    expect(agentRoomWakeTitleSeed(wake.id)).toContain("agent-room-wake:");

    markWakeProcessed(repoRoot, wake.id);
    expect(readPendingWakes(repoRoot)).toHaveLength(0);
  });

  it("queues wakes for other agents mentioned in a user message", () => {
    repoRoot = mkdtempSync(join(tmpdir(), "agent-room-wake-user-"));
    const team = TeamRegistry.load(repoRoot, null);
    const log = new ConversationLog(repoRoot, team);
    const message = log.append({
      threadId: "t1",
      authorKind: "user",
      author: "user",
      content: "@cursor say hi @codex",
    });
    const wakes = computeUserMessageWakeRequests({
      message,
      executingAgentId: "cursor",
      team,
    });
    appendWakeRequests(repoRoot, wakes);

    expect(wakes).toHaveLength(1);
    expect(wakes[0]?.targetAgentId).toBe("codex");
    expect(
      buildWakeTurnMessageText({
        wake: wakes[0]!,
        targetAgent: team.resolve("codex")!,
        sourceAgent: null,
      }),
    ).toContain("the user");
  });
});
