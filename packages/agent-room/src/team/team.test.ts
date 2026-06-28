import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it, afterEach } from "vite-plus/test";

import { parseTeamAddCommands, processTeamOnboardCommands } from "./onboard.ts";
import { TeamRegistry } from "./registry.ts";
import { parseTeamAgentMentions, resolveTeamAgentForTurn } from "./routing.ts";

describe("TeamRegistry", () => {
  let repoRoot: string;

  afterEach(() => {
    if (repoRoot) rmSync(repoRoot, { recursive: true, force: true });
  });

  it("seeds legacy provider agents and onboards custom teammates", () => {
    repoRoot = mkdtempSync(join(tmpdir(), "agent-room-team-"));
    const registry = TeamRegistry.load(repoRoot, null);

    expect(registry.resolve("cursor")).not.toBeNull();
    expect(registry.resolve("claude")?.providerInstanceId).toBe("claudeAgent");

    registry.onboard({
      id: "archimedes",
      displayName: "Archimedes",
      providerInstanceId: "claude",
      model: "claude-sonnet-4-20250514",
      role: "reviewer",
      createdBy: "user",
    });
    registry.onboard({
      id: "nicola",
      displayName: "Nicola",
      providerInstanceId: "claude",
      model: "claude-opus-4-20250514",
      role: "architect",
      createdBy: "user",
    });

    const mentions = parseTeamAgentMentions("@archimedes review @nicola design", registry);
    expect(mentions.map((agent) => agent.id)).toEqual(["archimedes", "nicola"]);

    const routed = resolveTeamAgentForTurn({
      messageText: "@nicola sketch the module boundaries",
      registry,
    });
    expect(routed?.model).toBe("claude-opus-4-20250514");
  });

  it("parses @team add onboarding commands", () => {
    repoRoot = mkdtempSync(join(tmpdir(), "agent-room-team-"));
    const registry = TeamRegistry.load(repoRoot, null);

    const text =
      '@team add archimedes "Archimedes" claude claude-sonnet-4-20250514 reviewer please help';
    expect(parseTeamAddCommands(text)).toHaveLength(1);

    const { agents, strippedContent } = processTeamOnboardCommands({
      content: text,
      registry,
      createdBy: "cursor",
    });
    expect(agents[0]?.displayName).toBe("Archimedes");
    expect(strippedContent).toBe("please help");
    expect(registry.resolve("archimedes")?.providerInstanceId).toBe("claudeAgent");
    expect(registry.resolve("archimedes")?.role).toBe("reviewer");
  });
});
