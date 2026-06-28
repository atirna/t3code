import {
  listChannelProjects,
  loadChannelMapFile,
} from "@t3tools/agent-room/channel-map";
import {
  CommandId,
  DEFAULT_MODEL,
  type ModelSelection,
  ProjectId,
  ProviderInstanceId,
} from "@t3tools/contracts";
import { createModelSelection } from "@t3tools/shared/model";
import * as Crypto from "effect/Crypto";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";

import * as OrchestrationEngine from "../orchestration/Services/OrchestrationEngine.ts";
import * as ProjectionSnapshotQuery from "../orchestration/Services/ProjectionSnapshotQuery.ts";
import { resolveAgentRoomConfigPaths } from "./paths.ts";

const defaultModelSelection = (): ModelSelection =>
  createModelSelection(ProviderInstanceId.make("cursor"), DEFAULT_MODEL);

export const bootstrapAgentRoomChannelProjects = Effect.gen(function* () {
  const path = yield* Path.Path;
  const fs = yield* FileSystem.FileSystem;
  const crypto = yield* Crypto.Crypto;
  const projectionReadModelQuery = yield* ProjectionSnapshotQuery.ProjectionSnapshotQuery;
  const orchestrationEngine = yield* OrchestrationEngine.OrchestrationEngineService;

  const configPaths = yield* resolveAgentRoomConfigPaths;
  const channelsPath = configPaths.channelsPath;
  const channelsExists = yield* fs.exists(channelsPath);
  if (!channelsExists) {
    return;
  }

  const channelFile = yield* Effect.sync(() => loadChannelMapFile(channelsPath));
  const channelProjects = listChannelProjects(channelFile);

  for (const entry of channelProjects) {
    const workspaceRoot = entry.repo;
    if (!workspaceRoot) continue;

    const existingProject =
      yield* projectionReadModelQuery.getActiveProjectByWorkspaceRoot(workspaceRoot);
    if (Option.isSome(existingProject)) {
      continue;
    }

    const createdAt = DateTime.formatIso(yield* DateTime.now);
    const projectId = ProjectId.make(yield* crypto.randomUUIDv4);
    const title = entry.label?.trim() || path.basename(workspaceRoot) || "channel";

    yield* orchestrationEngine.dispatch({
      type: "project.create",
      commandId: CommandId.make(yield* crypto.randomUUIDv4),
      projectId,
      title,
      workspaceRoot,
      defaultModelSelection: defaultModelSelection(),
      createdAt,
    });

    yield* Effect.logInfo("agent-room channel project bootstrapped", {
      projectId,
      title,
      workspaceRoot,
    });
  }
}).pipe(
  Effect.catch((cause) =>
    Effect.logWarning("agent-room channel bootstrap failed", { cause }),
  ),
);
