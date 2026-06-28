export type TurnStatus = "done" | "blocked" | "failed" | "running";

export interface FileChangeEntry {
  path: string;
  action: "add" | "modify" | "delete" | "unknown";
}

export interface TurnArtifact {
  turn_id: string;
  agent: string;
  status: TurnStatus;
  task: string;
  branch: string | null;
  worktree: string | null;
  commit: string | null;
  files_changed: FileChangeEntry[];
  summary_caveman: string;
  blockers?: string[];
  next_suggested?: string;
  created_at: string;
  thread_id: string;
}

export interface SessionArtifact {
  thread_id: string;
  agent_handle: string;
  worktree: string | null;
  branch: string | null;
  cwd: string;
  last_active_at: string;
  last_turn_id: string | null;
}

export interface HandoffArtifact {
  handoff_id: string;
  from_agent: string;
  to_agent: string;
  turn_ids: string[];
  task: string;
  created_at: string;
  thread_id: string;
}

export interface AgentConfig {
  handle: string;
  systemAddon: string;
  enabled?: boolean;
}

export interface AgentsFile {
  agents: Record<string, AgentConfig>;
  defaults: {
    leaseTtlMin: number;
    summaryTokenCap: number;
    filesChangedCap: number;
  };
}

export interface AssembledPrompt {
  text: string;
  tokenEstimate: number;
  role: string;
  mode: "implement" | "review" | "support";
  pointers: {
    branch: string | null;
    worktree: string | null;
    priorTurnPaths: string[];
    handoffPath: string | null;
  };
}

export interface ChannelRepoEntry {
  repo: string;
  label?: string;
}

export interface ChannelMapFile {
  defaultRepo?: string;
  channels: Record<string, ChannelRepoEntry | string>;
}
