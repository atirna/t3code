import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import * as ServerConfig from "../config.ts";

export class AgentRoomTurnCoordinationError extends Schema.TaggedErrorClass<AgentRoomTurnCoordinationError>()(
  "AgentRoomTurnCoordinationError",
  {
    kind: Schema.Literals(["agent_disabled", "lease_busy", "worktree", "internal"]),
    message: Schema.String,
  },
) {}

export interface AgentRoomConfigPaths {
  readonly channelsPath: string;
  readonly agentsPath: string;
}

export const resolveAgentRoomConfigPaths = Effect.gen(function* () {
  const path = yield* Path.Path;
  const fs = yield* FileSystem.FileSystem;
  const serverConfig = yield* ServerConfig.ServerConfig;

  const candidates: ReadonlyArray<AgentRoomConfigPaths> = [
    {
      channelsPath: path.join(serverConfig.cwd, "config", "channels.json"),
      agentsPath: path.join(serverConfig.cwd, "config", "agents.json"),
    },
    {
      channelsPath: path.join(serverConfig.baseDir, "config", "channels.json"),
      agentsPath: path.join(serverConfig.baseDir, "config", "agents.json"),
    },
  ];

  for (const candidate of candidates) {
    if (yield* fs.exists(candidate.channelsPath)) {
      return candidate;
    }
  }

  return candidates[0]!;
});

export const isAgentRoomEnabled = Effect.gen(function* () {
  if (process.env.T3_AGENT_ROOM === "1") {
    return true;
  }
  const fs = yield* FileSystem.FileSystem;
  const paths = yield* resolveAgentRoomConfigPaths;
  return (
    (yield* fs.exists(paths.channelsPath)) ||
    (yield* fs.exists(paths.agentsPath))
  );
});
