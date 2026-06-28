import { memo } from "react";

import { cn } from "~/lib/utils";
import { isTeamAgentImageAvatar, resolveTeamAgentAvatar } from "./teamAgentUi";

export const TeamAgentAvatar = memo(function TeamAgentAvatar(props: {
  agent: { id: string; displayName: string; avatarUrl?: string | null };
  size?: "sm" | "md";
  className?: string;
}) {
  const avatar = resolveTeamAgentAvatar(props.agent);
  const isImage = isTeamAgentImageAvatar(avatar);
  const sizeClass = props.size === "sm" ? "size-7 text-base" : "size-9 text-xl";

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted/70 ring-1 ring-border/60",
        sizeClass,
        props.className,
      )}
      aria-hidden
    >
      {isImage ? (
        <img src={avatar} alt="" className="size-full object-cover" />
      ) : (
        <span className="leading-none select-none">{avatar}</span>
      )}
    </span>
  );
});
