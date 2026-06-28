import type { ParsedTeamAddCommand } from "./types.ts";
import type { TeamRegistry } from "./registry.ts";
import type { TeamAgent } from "./types.ts";

/** `@team add archimedes "Archimedes" claude claude-sonnet-4-20250514 reviewer` */
const TEAM_ADD_REGEX =
  /@team\s+add\s+([a-z][a-z0-9-]*)\s+(?:"([^"]+)"|([^\s@]+))\s+([^\s@]+)\s+([^\s@]+)(?:\s+([^\s@]+))?/gi;

export function parseTeamAddCommands(content: string): ParsedTeamAddCommand[] {
  const commands: ParsedTeamAddCommand[] = [];
  for (const match of content.matchAll(TEAM_ADD_REGEX)) {
    commands.push({
      id: match[1]!.toLowerCase(),
      displayName: (match[2] ?? match[3] ?? match[1]!).trim(),
      provider: match[4]!.trim(),
      model: match[5]!.trim(),
      role: (match[6] ?? "teammate").trim(),
    });
  }
  return commands;
}

export function processTeamOnboardCommands(input: {
  content: string;
  registry: TeamRegistry;
  createdBy?: string;
}): { agents: TeamAgent[]; strippedContent: string } {
  const commands = parseTeamAddCommands(input.content);
  if (commands.length === 0) {
    return { agents: [], strippedContent: input.content };
  }

  const onboarded: TeamAgent[] = [];
  for (const command of commands) {
    onboarded.push(
      input.registry.onboard({
        id: command.id,
        displayName: command.displayName,
        providerInstanceId: command.provider,
        model: command.model,
        role: command.role,
        createdBy: input.createdBy ?? "user",
      }),
    );
  }

  const strippedContent = input.content.replace(TEAM_ADD_REGEX, " ").replace(/\s+/g, " ").trim();
  return { agents: onboarded, strippedContent };
}
