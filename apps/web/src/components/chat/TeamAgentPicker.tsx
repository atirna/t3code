import type { ProviderInstanceId } from "@t3tools/contracts";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import type { VariantProps } from "class-variance-authority";
import { CheckIcon, ChevronDownIcon, ImagePlusIcon, PlusIcon } from "lucide-react";

import type { TeamAgentWire } from "@t3tools/shared/teamAgents";
import { cn } from "~/lib/utils";
import type { AppModelOption } from "../../modelSelection";
import type { ProviderInstanceEntry } from "../../providerInstances";
import {
  defaultAvatarForAgentId,
  readImageFileAsDataUrl,
  resolveTeamAgentInstanceEntry,
  resolveTeamAgentModelLabel,
  roleIconForTeamAgent,
  TEAM_AGENT_AVATAR_PRESETS,
} from "./teamAgentUi";
import {
  slugifyAgentId,
  type OnboardTeamAgentInput,
} from "../../agentRoomTeamClient";
import { TeamAgentAvatar } from "./TeamAgentAvatar";
import { ProviderInstanceIcon } from "./ProviderInstanceIcon";
import { getTriggerDisplayModelName } from "./providerIconUtils";
import { Button, buttonVariants } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { Separator } from "../ui/separator";

export type { OnboardTeamAgentInput };

const TeamAgentListRow = memo(function TeamAgentListRow(props: {
  agent: TeamAgentWire;
  selected: boolean;
  instanceEntry: ProviderInstanceEntry | null;
  modelLabel: string;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      className={cn(
        "flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left transition-colors",
        "hover:bg-accent/80 data-[selected=true]:bg-accent",
      )}
      data-selected={props.selected ? "true" : "false"}
      onClick={props.onSelect}
    >
      <TeamAgentAvatar agent={props.agent} size="sm" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium leading-snug">{props.agent.displayName}</span>
        <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs leading-snug text-muted-foreground">
          {props.instanceEntry ? (
            <ProviderInstanceIcon
              driverKind={props.instanceEntry.driverKind}
              displayName={props.instanceEntry.displayName}
              accentColor={props.instanceEntry.accentColor}
              className="size-3.5 shrink-0"
              iconClassName="size-3"
              badgeContent="none"
            />
          ) : null}
          <span className="truncate">{props.modelLabel}</span>
        </span>
      </span>
      {props.selected ? (
        <CheckIcon className="size-3.5 shrink-0 text-blue-400" aria-hidden />
      ) : null}
    </button>
  );
});

export const TeamAgentPicker = memo(function TeamAgentPicker(props: {
  teamAgents: ReadonlyArray<TeamAgentWire>;
  selectedAgentId: string | null;
  instanceEntries: ReadonlyArray<ProviderInstanceEntry>;
  modelOptionsByInstance: ReadonlyMap<ProviderInstanceId, ReadonlyArray<AppModelOption>>;
  compact?: boolean;
  disabled?: boolean;
  open?: boolean;
  isAdding?: boolean;
  triggerVariant?: VariantProps<typeof buttonVariants>["variant"];
  onOpenChange?: (open: boolean) => void;
  onSelect: (agentId: string) => void;
  onAdd: (input: OnboardTeamAgentInput) => void | Promise<void>;
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const isOpen = props.open ?? uncontrolledOpen;
  const setOpen = (open: boolean) => {
    props.onOpenChange?.(open);
    if (props.open === undefined) setUncontrolledOpen(open);
  };

  const selectedAgent = useMemo(
    () => props.teamAgents.find((agent) => agent.id === props.selectedAgentId) ?? null,
    [props.selectedAgentId, props.teamAgents],
  );

  const enabledInstances = useMemo(
    () => props.instanceEntries.filter((entry) => entry.enabled),
    [props.instanceEntries],
  );

  const [displayName, setDisplayName] = useState("");
  const [agentId, setAgentId] = useState("");
  const [role, setRole] = useState("teammate");
  const [avatarUrl, setAvatarUrl] = useState<string>(TEAM_AGENT_AVATAR_PRESETS[0]!);
  const [providerInstanceId, setProviderInstanceId] = useState<ProviderInstanceId>(
    enabledInstances[0]?.instanceId ?? ("claudeAgent" as ProviderInstanceId),
  );
  const [model, setModel] = useState("");
  const [idTouched, setIdTouched] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const modelOptions = props.modelOptionsByInstance.get(providerInstanceId) ?? [];
  const selectedInstanceEntry =
    enabledInstances.find((entry) => entry.instanceId === providerInstanceId) ?? null;
  const selectedModelOption =
    modelOptions.find((option) => option.slug === model) ?? modelOptions[0] ?? null;

  useEffect(() => {
    if (!idTouched) {
      const nextId = slugifyAgentId(displayName);
      setAgentId(nextId);
      if (displayName.trim()) {
        setAvatarUrl(defaultAvatarForAgentId(nextId || "agent"));
      }
    }
  }, [displayName, idTouched]);

  useEffect(() => {
    if (modelOptions.length === 0) return;
    if (!modelOptions.some((option) => option.slug === model)) {
      setModel(modelOptions[0]!.slug);
    }
  }, [model, modelOptions, providerInstanceId]);

  useEffect(() => {
    if (enabledInstances.length === 0) return;
    if (!enabledInstances.some((entry) => entry.instanceId === providerInstanceId)) {
      setProviderInstanceId(enabledInstances[0]!.instanceId);
    }
  }, [enabledInstances, providerInstanceId]);

  const handleAdd = async () => {
    if (!displayName.trim() || !agentId.trim() || !model.trim()) return;
    await props.onAdd({
      id: agentId.trim(),
      displayName: displayName.trim(),
      providerInstanceId,
      model: model.trim(),
      role: role.trim() || "teammate",
      avatarUrl,
    });
    setDisplayName("");
    setAgentId("");
    setRole("teammate");
    setAvatarUrl(TEAM_AGENT_AVATAR_PRESETS[0]!);
    setIdTouched(false);
    setAvatarError(null);
  };

  const handleAvatarUpload = async (file: File | undefined) => {
    if (!file) return;
    try {
      setAvatarError(null);
      setAvatarUrl(await readImageFileAsDataUrl(file));
    } catch (error) {
      setAvatarError(error instanceof Error ? error.message : String(error));
    }
  };

  return (
    <Popover open={isOpen} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            size="sm"
            variant={props.triggerVariant ?? "ghost"}
            data-chat-team-agent-picker="true"
            className={cn(
              "min-w-0 justify-between whitespace-nowrap px-2 text-muted-foreground/70 hover:text-foreground/80",
              props.compact ? "max-w-40 shrink-0" : "max-w-48 shrink sm:max-w-56 sm:px-3",
            )}
            disabled={props.disabled}
          />
        }
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">
          {selectedAgent ? (
            <TeamAgentAvatar agent={selectedAgent} size="sm" />
          ) : (
            <span className="inline-flex size-7 items-center justify-center rounded-full bg-muted/60 text-base">
              🤖
            </span>
          )}
          <span className="truncate">{selectedAgent?.displayName ?? "Agent"}</span>
        </span>
        <ChevronDownIcon className="size-3 shrink-0 opacity-60" />
      </PopoverTrigger>
      <PopoverPopup
        align="start"
        side="top"
        className="w-[min(21rem,calc(100vw-2rem))] p-0"
        viewportClassName="py-2 [--viewport-inline-padding:--spacing(2)]"
        data-team-agent-picker-content="true"
      >
        <div className="max-h-64 overflow-y-auto px-1">
          {props.teamAgents.length === 0 ? (
            <p className="px-2 py-3 text-sm text-muted-foreground">No teammates yet.</p>
          ) : (
            props.teamAgents.map((agent) => (
              <TeamAgentListRow
                key={agent.id}
                agent={agent}
                selected={props.selectedAgentId === agent.id}
                instanceEntry={resolveTeamAgentInstanceEntry(agent, props.instanceEntries)}
                modelLabel={resolveTeamAgentModelLabel(agent, props.modelOptionsByInstance)}
                onSelect={() => {
                  props.onSelect(agent.id);
                  setOpen(false);
                }}
              />
            ))
          )}
        </div>

        <Separator className="my-1" />

        <div className="space-y-3 px-2 pb-1">
          <div className="flex items-center gap-2 px-1 text-sm font-medium">
            <PlusIcon className="size-4 opacity-70" />
            Add teammate
          </div>

          <div className="flex items-start gap-3">
            <div className="grid shrink-0 gap-1.5">
              <Label className="text-xs text-muted-foreground">Avatar</Label>
              <TeamAgentAvatar
                agent={{ id: agentId || "new", displayName, avatarUrl }}
                size="md"
              />
              <div className="flex max-w-28 flex-wrap gap-1">
                {TEAM_AGENT_AVATAR_PRESETS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    className={cn(
                      "inline-flex size-7 items-center justify-center rounded-md text-base transition-colors hover:bg-accent",
                      avatarUrl === emoji && "bg-accent ring-1 ring-ring/30",
                    )}
                    onClick={() => {
                      setAvatarError(null);
                      setAvatarUrl(emoji);
                    }}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(event) => void handleAvatarUpload(event.target.files?.[0])}
              />
              <Button
                type="button"
                size="xs"
                variant="outline"
                className="w-full"
                onClick={() => fileInputRef.current?.click()}
              >
                <ImagePlusIcon className="size-3.5" />
                Upload
              </Button>
              {avatarError ? <p className="text-[11px] text-destructive">{avatarError}</p> : null}
            </div>

            <div className="grid min-w-0 flex-1 gap-2">
              <div className="grid gap-1">
                <Label htmlFor="team-agent-name">Name</Label>
                <Input
                  id="team-agent-name"
                  value={displayName}
                  placeholder="Archimedes"
                  onChange={(event) => setDisplayName(event.target.value)}
                />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="team-agent-id">Mention id</Label>
                <Input
                  id="team-agent-id"
                  value={agentId}
                  placeholder="archimedes"
                  onChange={(event) => {
                    setIdTouched(true);
                    setAgentId(slugifyAgentId(event.target.value));
                  }}
                />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="team-agent-role">Role</Label>
                <div className="relative">
                  <Input
                    id="team-agent-role"
                    value={role}
                    placeholder="reviewer"
                    className="pl-9"
                    onChange={(event) => setRole(event.target.value)}
                  />
                  {(() => {
                    const RoleIcon = roleIconForTeamAgent(role);
                    return (
                      <RoleIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                    );
                  })()}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="grid gap-1">
              <Label>Provider</Label>
              <Select
                value={providerInstanceId}
                onValueChange={(value) => setProviderInstanceId(value as ProviderInstanceId)}
              >
                <SelectTrigger size="sm" className="w-full">
                  <SelectValue>
                    {selectedInstanceEntry ? (
                      <span className="inline-flex items-center gap-2">
                        <ProviderInstanceIcon
                          driverKind={selectedInstanceEntry.driverKind}
                          displayName={selectedInstanceEntry.displayName}
                          accentColor={selectedInstanceEntry.accentColor}
                          className="size-4"
                          iconClassName="size-3.5"
                          badgeContent="none"
                        />
                        {selectedInstanceEntry.displayName}
                      </span>
                    ) : (
                      "Provider"
                    )}
                  </SelectValue>
                </SelectTrigger>
                <SelectPopup alignItemWithTrigger={false} matchTriggerWidth>
                  {enabledInstances.map((entry) => (
                    <SelectItem key={entry.instanceId} value={entry.instanceId} className="py-2">
                      <span className="inline-flex items-center gap-2">
                        <ProviderInstanceIcon
                          driverKind={entry.driverKind}
                          displayName={entry.displayName}
                          accentColor={entry.accentColor}
                          className="size-4"
                          iconClassName="size-3.5"
                          badgeContent="none"
                        />
                        {entry.displayName}
                      </span>
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
            </div>

            <div className="grid gap-1">
              <Label>Model</Label>
              <Select value={model} onValueChange={(value) => value && setModel(value)}>
                <SelectTrigger size="sm" className="w-full">
                  <SelectValue>
                    {selectedModelOption
                      ? getTriggerDisplayModelName(selectedModelOption)
                      : "Model"}
                  </SelectValue>
                </SelectTrigger>
                <SelectPopup alignItemWithTrigger={false} matchTriggerWidth>
                  {modelOptions.map((option) => (
                    <SelectItem key={option.slug} value={option.slug} className="py-2">
                      {getTriggerDisplayModelName(option)}
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
            </div>
          </div>

          <Button
            size="sm"
            className="w-full"
            disabled={props.isAdding || !displayName.trim() || !agentId.trim() || !model.trim()}
            onClick={() => void handleAdd()}
          >
            {props.isAdding ? "Adding…" : "Add teammate"}
          </Button>
        </div>
      </PopoverPopup>
    </Popover>
  );
});
