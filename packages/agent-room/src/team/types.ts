import type { ProviderInstanceId } from "@t3tools/contracts";

/** A member of the cooperative agent team — distinct from the execution provider. */
export interface TeamAgent {
  /** Mention slug, e.g. `archimedes`, `nicola`, `cursor`. */
  id: string;
  displayName: string;
  providerInstanceId: ProviderInstanceId | string;
  model: string;
  /** Short role label shown in prompts, e.g. `reviewer`, `architect`. */
  role: string;
  systemAddon: string;
  enabled: boolean;
  /** `user` or the id of the agent that onboarded this member. */
  createdBy: string;
  createdAt: string;
  /** Optional 1:1 thread for direct work with this agent. */
  dedicatedThreadId?: string | null;
  /** Emoji character or image data URL. */
  avatarUrl?: string | null;
}

export interface TeamRegistryFile {
  version: 1;
  agents: Record<string, TeamAgent>;
}

export interface OnboardTeamAgentInput {
  id: string;
  displayName: string;
  providerInstanceId: string;
  model: string;
  role: string;
  systemAddon?: string;
  createdBy?: string;
  dedicatedThreadId?: string | null;
  avatarUrl?: string | null;
}

export interface ParsedTeamAddCommand {
  id: string;
  displayName: string;
  provider: string;
  model: string;
  role: string;
}
