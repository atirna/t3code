const FILLER =
  /\b(just|really|basically|actually|simply|certainly|sure|of course|happy to|I'd be happy to)\b/gi;

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export function compressTurnOutput(raw: string, capTokens = 600): string {
  let text = raw.trim();
  text = text.replace(/```[\s\S]*?```/g, (block) => {
    if (block.length > 800) return "```…truncated…```";
    return block;
  });
  text = text.replace(FILLER, "");
  text = text.replace(/\s{2,}/g, " ").trim();
  const capChars = capTokens * 4;
  if (text.length > capChars) {
    text = `${text.slice(0, capChars - 1)}…`;
  }
  return text;
}
