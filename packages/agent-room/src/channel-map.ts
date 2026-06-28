import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

import type { ChannelMapFile, ChannelRepoEntry } from "./types.ts";

const cache = new Map<string, ChannelMapFile>();

export function loadChannelMapFile(path: string): ChannelMapFile {
  const cached = cache.get(path);
  if (cached) return cached;
  if (!existsSync(path)) {
    const empty: ChannelMapFile = { channels: {} };
    cache.set(path, empty);
    return empty;
  }
  const file = JSON.parse(readFileSync(path, "utf8")) as ChannelMapFile;
  cache.set(path, file);
  return file;
}

export function invalidateChannelMapCache(path?: string): void {
  if (path) {
    cache.delete(path);
    return;
  }
  cache.clear();
}

export function saveChannelMapping(
  path: string,
  channelId: string,
  entry: ChannelRepoEntry,
): ChannelMapFile {
  const file = loadChannelMapFile(path);
  file.channels[channelId] = entry;
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.tmp-${process.pid}`;
  writeFileSync(tmp, `${JSON.stringify(file, null, 2)}\n`, "utf8");
  renameSync(tmp, path);
  cache.set(path, file);
  return file;
}

export function buildChannelMapFromFile(file: ChannelMapFile): Map<string, ChannelRepoEntry> {
  const map = new Map<string, ChannelRepoEntry>();
  for (const [channelId, entry] of Object.entries(file.channels ?? {})) {
    if (typeof entry === "string") {
      map.set(channelId, { repo: entry });
    } else {
      map.set(channelId, entry);
    }
  }
  return map;
}

export function listChannelProjects(file: ChannelMapFile): ChannelRepoEntry[] {
  const seen = new Set<string>();
  const projects: ChannelRepoEntry[] = [];
  for (const entry of buildChannelMapFromFile(file).values()) {
    if (!entry.repo || seen.has(entry.repo)) continue;
    seen.add(entry.repo);
    projects.push(entry);
  }
  if (file.defaultRepo && !seen.has(file.defaultRepo)) {
    projects.push({ repo: file.defaultRepo, label: "default" });
  }
  return projects;
}

export function resolveRepoForChannel(input: {
  channelId: string;
  channelMap: Map<string, ChannelRepoEntry>;
  envDefaultRepo: string;
  fileDefaultRepo?: string;
}): { repo: string; label: string | null } | null {
  const mapped = input.channelMap.get(input.channelId);
  if (mapped?.repo) {
    return { repo: mapped.repo, label: mapped.label ?? null };
  }
  const fallback = input.fileDefaultRepo || input.envDefaultRepo;
  if (fallback) {
    return { repo: fallback, label: "default" };
  }
  return null;
}
