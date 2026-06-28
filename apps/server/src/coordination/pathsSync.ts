// @effect-diagnostics nodeBuiltinImport:off
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";

export interface AgentRoomConfigPaths {
  readonly channelsPath: string;
  readonly agentsPath: string;
}

export function resolveAgentRoomConfigPathsSync(input: {
  cwd: string;
  baseDir: string;
}): AgentRoomConfigPaths {
  const cwdChannels = NodePath.join(input.cwd, "config", "channels.json");
  if (NodeFS.existsSync(cwdChannels)) {
    return {
      channelsPath: cwdChannels,
      agentsPath: NodePath.join(input.cwd, "config", "agents.json"),
    };
  }
  return {
    channelsPath: NodePath.join(input.baseDir, "config", "channels.json"),
    agentsPath: NodePath.join(input.baseDir, "config", "agents.json"),
  };
}

export function isAgentRoomEnabledSync(paths: AgentRoomConfigPaths): boolean {
  if (process.env.T3_AGENT_ROOM === "1") return true;
  return NodeFS.existsSync(paths.channelsPath) || NodeFS.existsSync(paths.agentsPath);
}
