import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { createModelSelection } from "./model.ts";
import {
  AGENT_HANDLES,
  defaultModelForAgent,
  driverKindForAgent,
  instanceIdForAgent,
  matchesAgentTriggerQuery,
  normalizeProviderInstanceId,
  parseAgentFromPrompt,
  parseAllAgentMentions,
  agentHandleForDriverKind,
  resolveModelSelectionForAgentRoute,
  stripAgentFromPrompt,
} from "./agentRouting.ts";

describe("agentRouting", () => {
  it("lists supported agent handles", () => {
    expect(AGENT_HANDLES).toEqual(["cursor", "claude", "codex"]);
  });

  it("matches partial agent trigger queries", () => {
    expect(matchesAgentTriggerQuery("cur")).toBe(true);
    expect(matchesAgentTriggerQuery("cl")).toBe(true);
    expect(matchesAgentTriggerQuery("src")).toBe(false);
  });

  it("parses and strips agent mentions from prompts", () => {
    expect(parseAgentFromPrompt("@cursor fix the auth bug")).toBe("cursor");
    expect(stripAgentFromPrompt("@cursor fix the auth bug")).toBe("fix the auth bug");
    expect(parseAgentFromPrompt("please review @claude changes")).toBe("claude");
  });

  it("parses all agent mentions and maps driver kinds back to handles", () => {
    expect(parseAllAgentMentions("@cursor please ask @claude to review")).toEqual([
      "cursor",
      "claude",
    ]);
    expect(agentHandleForDriverKind(ProviderDriverKind.make("claudeAgent"))).toBe("claude");
    expect(agentHandleForDriverKind(ProviderDriverKind.make("cursor"))).toBe("cursor");
  });

  it("maps agents to default models", () => {
    expect(defaultModelForAgent("cursor")).toBe("default");
    expect(defaultModelForAgent("claude")).toBe("claude-sonnet-4-20250514");
    expect(defaultModelForAgent("codex")).toBe("gpt-5.4");
  });

  it("resolves model selection overrides for agent routes", () => {
    const current = createModelSelection(ProviderInstanceId.make("codex"), "gpt-5.4");
    const resolved = resolveModelSelectionForAgentRoute("@cursor fix auth", current, {
      resolveInstanceId: () => ProviderInstanceId.make("cursor"),
      resolveModel: () => "default",
    });

    expect(resolved.agentHandle).toBe("cursor");
    expect(resolved.strippedPrompt).toBe("fix auth");
    expect(resolved.modelSelection.instanceId).toBe(ProviderInstanceId.make("cursor"));
    expect(resolved.modelSelection.model).toBe("default");
  });

  it("reports disabled providers when no enabled instance exists", () => {
    const current = createModelSelection(ProviderInstanceId.make("codex"), "gpt-5.4");
    const resolved = resolveModelSelectionForAgentRoute("@cursor fix auth", current, {
      resolveInstanceId: () => null,
    });

    expect(resolved.providerDisabled).toBe(true);
    expect(resolved.modelSelection).toEqual(current);
  });

  it("maps agent handles to provider driver kinds", () => {
    expect(driverKindForAgent("claude")).toBe(ProviderDriverKind.make("claudeAgent"));
    expect(driverKindForAgent("cursor")).toBe(ProviderDriverKind.make("cursor"));
  });

  it("maps agent handles to default provider instance ids", () => {
    expect(instanceIdForAgent("claude")).toBe(ProviderInstanceId.make("claudeAgent"));
    expect(instanceIdForAgent("cursor")).toBe(ProviderInstanceId.make("cursor"));
    expect(normalizeProviderInstanceId("claude")).toBe(ProviderInstanceId.make("claudeAgent"));
    expect(normalizeProviderInstanceId("claudeAgent")).toBe(
      ProviderInstanceId.make("claudeAgent"),
    );
  });
});
