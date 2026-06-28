import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

import { agentRoomRoot } from "../artifacts/store.ts";

export function resolveCwd(input: {
  repoRoot: string;
  worktree?: string | null;
}): string {
  return input.worktree ?? input.repoRoot;
}

export function createWorktree(
  repoRoot: string,
  threadId: string,
): {
  worktreePath: string;
  branch: string;
} {
  const branch = `agent-room/${threadId.slice(0, 8)}`;
  const worktreesDir = join(agentRoomRoot(repoRoot), "worktrees");
  mkdirSync(worktreesDir, { recursive: true });
  const worktreePath = join(worktreesDir, threadId.slice(0, 12));
  try {
    execFileSync("git", ["worktree", "add", "-b", branch, worktreePath], {
      cwd: repoRoot,
      stdio: "pipe",
    });
  } catch {
    execFileSync("git", ["worktree", "add", worktreePath, branch], {
      cwd: repoRoot,
      stdio: "pipe",
    });
  }
  return { worktreePath, branch };
}
