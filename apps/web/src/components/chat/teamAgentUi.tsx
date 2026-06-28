import type { ProviderInstanceId } from "@t3tools/contracts";
import {
  Bot,
  Code2,
  Compass,
  Eye,
  Hammer,
  Sparkles,
  type LucideIcon,
  Users,
} from "lucide-react";

import { normalizeProviderInstanceId } from "@t3tools/shared/agentRouting";
import type { TeamAgentWire } from "@t3tools/shared/teamAgents";
import { getTriggerDisplayModelName } from "./providerIconUtils";
import type { AppModelOption } from "../../modelSelection";
import type { ProviderInstanceEntry } from "../../providerInstances";

export const TEAM_AGENT_AVATAR_PRESETS = [
  "🦉",
  "🧠",
  "🔬",
  "⚡",
  "🎯",
  "🛠️",
  "🤖",
  "👾",
  "🎨",
  "🔭",
  "🧪",
  "🗺️",
] as const;

const ROLE_ICON_BY_KEY: Record<string, LucideIcon> = {
  reviewer: Eye,
  architect: Compass,
  implementer: Hammer,
  teammate: Users,
  cursor: Code2,
  claude: Sparkles,
  codex: Bot,
};

export function defaultAvatarForAgentId(agentId: string): string {
  const hash = [...agentId].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return TEAM_AGENT_AVATAR_PRESETS[hash % TEAM_AGENT_AVATAR_PRESETS.length] ?? "🤖";
}

export function resolveTeamAgentAvatar(agent: Pick<TeamAgentWire, "id" | "avatarUrl">): string {
  const avatar = agent.avatarUrl?.trim();
  if (avatar) return avatar;
  return defaultAvatarForAgentId(agent.id);
}

export function isTeamAgentImageAvatar(value: string): boolean {
  return value.startsWith("data:") || value.startsWith("http://") || value.startsWith("https://");
}

export function roleIconForTeamAgent(role: string): LucideIcon {
  const normalized = role.trim().toLowerCase();
  return ROLE_ICON_BY_KEY[normalized] ?? Users;
}

export function resolveTeamAgentInstanceEntry(
  agent: Pick<TeamAgentWire, "providerInstanceId">,
  instanceEntries: ReadonlyArray<ProviderInstanceEntry>,
): ProviderInstanceEntry | null {
  const instanceId = normalizeProviderInstanceId(String(agent.providerInstanceId));
  return instanceEntries.find((entry) => entry.instanceId === instanceId) ?? null;
}

export function resolveTeamAgentModelLabel(
  agent: Pick<TeamAgentWire, "model" | "providerInstanceId">,
  modelOptionsByInstance: ReadonlyMap<ProviderInstanceId, ReadonlyArray<AppModelOption>>,
): string {
  const instanceId = normalizeProviderInstanceId(String(agent.providerInstanceId));
  const modelOption = modelOptionsByInstance.get(instanceId)?.find((option) => option.slug === agent.model);
  if (modelOption) {
    return getTriggerDisplayModelName(modelOption);
  }
  const slug = agent.model.trim();
  const tail = slug.includes("-") ? slug.split("-").slice(-2).join(" ") : slug;
  return tail.replace(/\b\w/g, (char) => char.toUpperCase());
}

export async function readImageFileAsDataUrl(file: File, maxBytes = 96_000): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Choose an image file.");
  }
  if (file.size > maxBytes) {
    throw new Error("Image must be under 96 KB.");
  }
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
        return;
      }
      reject(new Error("Could not read image."));
    };
    reader.onerror = () => reject(new Error("Could not read image."));
    reader.readAsDataURL(file);
  });
}
