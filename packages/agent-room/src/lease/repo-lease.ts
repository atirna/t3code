import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { hostname } from "node:os";

export interface Lease {
  owner: string;
  host: string;
  pid: number;
  acquired_at: string;
  heartbeat_at: string;
  superseded_from?: { owner: string; at: string } | null;
}

function readLease(path: string): Lease | null {
  try {
    return JSON.parse(readFileSync(path, "utf8")) as Lease;
  } catch {
    return null;
  }
}

function writeLease(path: string, lease: Lease): void {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.tmp-${process.pid}`;
  writeFileSync(tmp, `${JSON.stringify(lease, null, 2)}\n`);
  renameSync(tmp, path);
}

const ageSec = (iso: string | undefined, nowMs: number): number =>
  iso ? (nowMs - Date.parse(iso)) / 1000 : Infinity;

export function leasePathForRepo(repoRoot: string): string {
  return `${repoRoot}/.agent-room/loop-lock.json`;
}

export function leaseAcquire(path: string, owner: string, ttlSec: number, nowMs = Date.now()) {
  const cur = readLease(path);
  const iso = new Date(nowMs).toISOString();
  const live = cur != null && ageSec(cur.heartbeat_at, nowMs) <= ttlSec;
  const sameOwner = cur?.owner === owner;
  const takeover = Boolean(live && !sameOwner);
  const reclaimed = Boolean(cur && !live && !sameOwner);
  const next: Lease = {
    owner,
    host: hostname(),
    pid: process.pid,
    acquired_at: sameOwner && cur ? cur.acquired_at : iso,
    heartbeat_at: iso,
    superseded_from:
      (takeover || reclaimed) && cur ? { owner: cur.owner, at: iso } : (cur?.superseded_from ?? null),
  };
  writeLease(path, next);
  return { acquired: true as const, owner };
}

export function leaseAcquireIfFree(path: string, owner: string, ttlSec: number, nowMs = Date.now()) {
  const cur = readLease(path);
  const live = cur != null && ageSec(cur.heartbeat_at, nowMs) <= ttlSec;
  const sameOwner = cur?.owner === owner;
  if (live && !sameOwner) {
    return {
      acquired: false as const,
      active_owner: cur.owner,
    };
  }
  return leaseAcquire(path, owner, ttlSec, nowMs);
}

export function leaseRelease(path: string, owner: string) {
  const cur = readLease(path);
  if (cur && cur.owner === owner && existsSync(path)) {
    try {
      unlinkSync(path);
    } catch {
      /* race */
    }
    return { released: true as const };
  }
  return { released: false as const };
}
