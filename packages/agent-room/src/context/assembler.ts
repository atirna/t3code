import { execFileSync } from "node:child_process";

import type { ArtifactStore } from "../artifacts/store.ts";
import { estimateTokens } from "./compressor.ts";
import type { AssembledPrompt, TurnArtifact } from "../types.ts";

export function gitOneLiner(cwd: string): string {
  try {
    const status = execFileSync("git", ["status", "-sb"], { cwd, encoding: "utf8" }).trim();
    const log = execFileSync("git", ["log", "-1", "--oneline"], { cwd, encoding: "utf8" }).trim();
    return `${status}\n${log}`;
  } catch {
    return "(git unavailable)";
  }
}

export function assemblePrompt(input: {
  agentHandle: string;
  mode: AssembledPrompt["mode"];
  task: string;
  cwd: string;
  systemAddon: string;
  branch?: string | null;
  worktree?: string | null;
  priorTurns?: TurnArtifact[];
  conversationDelta?: string;
  artifacts: ArtifactStore;
}): AssembledPrompt {
  const priorTurnPaths: string[] = [];
  const priorSummaries: string[] = [];

  for (const turn of input.priorTurns ?? []) {
    priorTurnPaths.push(`.agent-room/turns/${turn.turn_id}.json`);
    priorSummaries.push(`- ${turn.agent} ${turn.status}: ${turn.summary_caveman.slice(0, 200)}`);
  }

  const lines = [
    `Role: @${input.agentHandle} (${input.mode})`,
    `Task: ${input.task.trim()}`,
    ...(input.conversationDelta
      ? ["Conversation since your last turn:", input.conversationDelta.trim()]
      : []),
    `Cwd: ${input.cwd}`,
    ...(input.branch ? [`Branch: ${input.branch}`] : []),
    ...(input.worktree ? [`Worktree: ${input.worktree}`] : []),
    ...(priorTurnPaths.length
      ? [`Prior artifacts: ${priorTurnPaths.join(", ")}`, "Prior summaries:", ...priorSummaries]
      : []),
    "Git:",
    gitOneLiner(input.cwd),
    "Output contract:",
    input.systemAddon,
    "Read repo via tools. Do not ask for pasted files.",
  ];

  const text = lines.join("\n");
  return {
    text,
    tokenEstimate: estimateTokens(text),
    role: input.agentHandle,
    mode: input.mode,
    pointers: {
      branch: input.branch ?? null,
      worktree: input.worktree ?? null,
      priorTurnPaths,
      handoffPath: null,
    },
  };
}
