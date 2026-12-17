import {
  AudioLines,
  BookOpen,
  Bot,
  Code2,
  Cpu,
  Megaphone,
  Palette,
  Terminal,
  Wand2,
} from "lucide-react";
import { resolveTechIconKind, type TechIconInput, type TechIconKind } from "@/lib/tech-icon-kind";
import { HuggingFaceIcon } from "@/components/ui/hugging-face-icon";
import { OpenRouterIcon } from "@/components/ui/openrouter-icon";

interface TechIconProps extends TechIconInput {
  size?: number;
  boxSize?: number;
}

const KIND_LABELS: Record<TechIconKind, string> = {
  huggingface: "Hugging Face Space",
  openrouter: "OpenRouter model",
  hackernews: "Hacker News",
  paper: "Research paper",
  mcp: "MCP server",
  agent: "AI agent",
  design: "UI/UX & design",
  marketing: "Marketing & growth",
  audio: "Speech & audio",
  media: "Generative media",
  typescript: "TypeScript / JavaScript",
  python: "Python",
  rust: "Rust",
  go: "Go",
  terminal: "CLI / Shell",
  code: "Open-source project",
};

function renderGlyph(kind: TechIconKind, glyphSize: number) {
  switch (kind) {
    case "typescript":
      return (
        <svg width={glyphSize} height={glyphSize} viewBox="0 0 16 16" aria-hidden="true">
          <rect width="16" height="16" rx="3" fill="currentColor" opacity="0.16" />
          <text x="8" y="11.5" textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor" fontFamily='system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif'>
            TS
          </text>
        </svg>
      );
    case "python":
      return (
        <svg width={glyphSize} height={glyphSize} viewBox="0 0 16 16" aria-hidden="true">
          <rect width="16" height="16" rx="3" fill="currentColor" opacity="0.16" />
          <text x="8" y="11.5" textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor" fontFamily='system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif'>
            Py
          </text>
        </svg>
      );
    case "rust":
      return (
        <svg width={glyphSize} height={glyphSize} viewBox="0 0 16 16" aria-hidden="true">
          <rect width="16" height="16" rx="3" fill="currentColor" opacity="0.16" />
          <text x="8" y="11.5" textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor" fontFamily='system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif'>
            Rs
          </text>
        </svg>
      );
    case "go":
      return (
        <svg width={glyphSize} height={glyphSize} viewBox="0 0 16 16" aria-hidden="true">
          <rect width="16" height="16" rx="3" fill="currentColor" opacity="0.16" />
          <text x="8" y="11.5" textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor" fontFamily='system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif'>
            Go
          </text>
        </svg>
      );
    case "hackernews":
      return (
        <svg width={glyphSize} height={glyphSize} viewBox="0 0 16 16" aria-hidden="true">
          <rect width="16" height="16" rx="3" fill="currentColor" opacity="0.16" />
          <text x="8" y="11.5" textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor" fontFamily='system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif'>
            Y
          </text>
        </svg>
      );
    case "huggingface":
      return <HuggingFaceIcon size={glyphSize} />;
    case "openrouter":
      return <OpenRouterIcon size={glyphSize} />;
    case "paper":
      return <BookOpen size={glyphSize - 1} aria-hidden="true" />;
    case "mcp":
      return <Cpu size={glyphSize - 1} aria-hidden="true" />;
    case "agent":
      return <Bot size={glyphSize - 1} aria-hidden="true" />;
    case "design":
      return <Palette size={glyphSize - 1} aria-hidden="true" />;
    case "marketing":
      return <Megaphone size={glyphSize - 1} aria-hidden="true" />;
    case "audio":
      return <AudioLines size={glyphSize - 1} aria-hidden="true" />;
    case "media":
      return <Wand2 size={glyphSize - 1} aria-hidden="true" />;
    case "terminal":
      return <Terminal size={glyphSize - 1} aria-hidden="true" />;
    default:
      return <Code2 size={glyphSize - 1} aria-hidden="true" />;
  }
}

export function TechIcon({ size = 16, boxSize, ...input }: TechIconProps) {
  const kind = resolveTechIconKind(input);
  const label = input.language || KIND_LABELS[kind];
  const boxStyle = typeof boxSize === "number"
    ? { width: boxSize, height: boxSize, borderRadius: boxSize >= 40 ? 12 : 6 }
    : undefined;
  return (
    <span className="tech-icon-badge" data-tech={kind} title={label} aria-hidden="true" style={boxStyle}>
      {renderGlyph(kind, size)}
    </span>
  );
}
