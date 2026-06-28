export type {
  TeamAgent,
  TeamRegistryFile,
  OnboardTeamAgentInput,
  ParsedTeamAddCommand,
} from "./types.ts";
export {
  TeamRegistry,
  normalizeSlug,
  resolveProviderInstanceId,
  providerDriverKindForTeamAgent,
} from "./registry.ts";
export { parseTeamAddCommands, processTeamOnboardCommands } from "./onboard.ts";
export {
  buildTeamMentionPattern,
  parseTeamAgentMentions,
  parseFirstTeamAgentMention,
  stripTeamAgentMentions,
  resolveTeamAgentForTurn,
  modelSelectionForTeamAgent,
  taskTextFromMessage,
  teamAgentIdForLegacyHandle,
} from "./routing.ts";
