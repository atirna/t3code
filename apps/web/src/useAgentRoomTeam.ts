import { useMemo } from "react";

import type { EnvironmentId } from "@t3tools/contracts";
import { parseTeamRegistryWire, type TeamAgentWire } from "@t3tools/shared/teamAgents";

import { useProjectFileQuery } from "./components/files/projectFilesQueryState.ts";
import { TEAM_REGISTRY_RELATIVE_PATH } from "./agentRoomTeamClient.ts";

export function useAgentRoomTeam(
  environmentId: EnvironmentId | undefined,
  workspaceRoot: string | null | undefined,
): {
  teamAgents: TeamAgentWire[];
  registryContents: string | null;
  refresh: () => void;
  isLoading: boolean;
} {
  const enabled = Boolean(environmentId && workspaceRoot);
  const { data, refresh, isPending } = useProjectFileQuery(
    environmentId ?? ("missing" as EnvironmentId),
    workspaceRoot ?? "",
    enabled ? TEAM_REGISTRY_RELATIVE_PATH : null,
  );

  const teamAgents = useMemo(() => {
    if (!enabled || !data?.contents) return [];
    try {
      return parseTeamRegistryWire(JSON.parse(data.contents));
    } catch {
      return [];
    }
  }, [data?.contents, enabled]);

  return {
    teamAgents,
    registryContents: enabled ? (data?.contents ?? null) : null,
    refresh,
    isLoading: enabled && isPending,
  };
}
