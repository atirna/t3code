import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { agentRoomRoot } from "../artifacts/store.ts";
import type { WakeRequest } from "./types.ts";

function pendingWakesPath(repoRoot: string): string {
  return join(agentRoomRoot(repoRoot), "wakes", "pending.jsonl");
}

function parseWakeLine(line: string): WakeRequest | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed) as WakeRequest;
  } catch {
    return null;
  }
}

export function readPendingWakes(
  repoRoot: string,
  filter?: { threadId?: string; unprocessedOnly?: boolean },
): WakeRequest[] {
  const path = pendingWakesPath(repoRoot);
  if (!existsSync(path)) return [];
  const wakes: WakeRequest[] = [];
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const wake = parseWakeLine(line);
    if (!wake) continue;
    if (filter?.threadId && wake.threadId !== filter.threadId) continue;
    if (filter?.unprocessedOnly !== false && wake.processedAt) continue;
    wakes.push(wake);
  }
  return wakes;
}

export function markWakeProcessed(repoRoot: string, wakeId: string, processedAt?: string): void {
  const path = pendingWakesPath(repoRoot);
  if (!existsSync(path)) return;

  const stamped = processedAt ?? new Date().toISOString();
  const updated: WakeRequest[] = [];
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const wake = parseWakeLine(line);
    if (!wake) continue;
    updated.push(wake.id === wakeId ? { ...wake, processedAt: stamped } : wake);
  }

  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.tmp-${process.pid}`;
  writeFileSync(tmp, updated.map((wake) => JSON.stringify(wake)).join("\n") + "\n", "utf8");
  renameSync(tmp, path);
}
