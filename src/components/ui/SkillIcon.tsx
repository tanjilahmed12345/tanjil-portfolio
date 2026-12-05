import {
  Accessibility,
  Bot,
  Boxes,
  Braces,
  Camera,
  ChartColumn,
  ChartLine,
  CheckCheck,
  ClipboardList,
  Cloud,
  CodeXml,
  Compass,
  CreditCard,
  Drama,
  Droplets,
  FileText,
  FlaskConical,
  FlaskRound,
  Gavel,
  GitBranch,
  GraduationCap,
  Handshake,
  Languages,
  Layers,
  type LucideIcon,
  MapPin,
  Network,
  Plug,
  Presentation,
  Puzzle,
  SearchCheck,
  Server,
  ShieldCheck,
  Trophy,
  Users,
  Wallet,
  Workflow,
  Zap,
} from "lucide-react";
import type { IconKey } from "@/content/types";

/**
 * IconKey -> lucide icon (spec 5.4). The 24 former Font Awesome skills, the 4 About facts, the 4
 * activities and the 8 stack extras. Notes on lucide 1.88 names: `line-chart` is `ChartLine`,
 * `code-2` is `CodeXml`, `accessibility` is lucide's alias for `PersonWheelchairMobility`.
 */
export const ICON_MAP: Readonly<Record<IconKey, LucideIcon>> = {
  // skills (former Font Awesome)
  boxes: Boxes,
  "check-check": CheckCheck,
  "line-chart": ChartLine,
  "file-text": FileText,
  "shield-check": ShieldCheck,
  plug: Plug,
  cloud: Cloud,
  server: Server,
  "flask-conical": FlaskConical,
  drama: Drama,
  "flask-round": FlaskRound,
  accessibility: Accessibility,
  network: Network,
  "git-branch": GitBranch,
  workflow: Workflow,
  layers: Layers,
  "search-check": SearchCheck,
  languages: Languages,
  bot: Bot,
  puzzle: Puzzle,
  handshake: Handshake,
  presentation: Presentation,
  compass: Compass,
  // about facts
  "map-pin": MapPin,
  "graduation-cap": GraduationCap,
  trophy: Trophy,
  // activities
  "code-2": CodeXml,
  users: Users,
  gavel: Gavel,
  // stack extras (generic glyphs, no brand marks)
  zap: Zap,
  camera: Camera,
  braces: Braces,
  "chart-column": ChartColumn,
  "credit-card": CreditCard,
  wallet: Wallet,
  droplets: Droplets,
  "clipboard-list": ClipboardList,
};

interface SkillIconProps {
  icon: IconKey;
  /** Decorative tint (from skills.ts); only used beside a text label. */
  color?: string;
  size?: number;
  className?: string;
}

/**
 * Decorative lucide glyph for an icon key (`aria-hidden`; the adjacent label names it). Renders
 * nothing for an unknown key; a unit test asserts every content icon key resolves.
 */
export function SkillIcon({ icon, color, size = 20, className }: SkillIconProps) {
  const Icon = ICON_MAP[icon];
  if (!Icon) return null;
  return (
    <Icon
      aria-hidden="true"
      focusable="false"
      width={size}
      height={size}
      color={color}
      className={className}
    />
  );
}
