import {
  BadgeCheck,
  Image as ImageIcon,
  Images,
  Library,
  Music2,
  Scissors,
  Send,
  Stamp,
  Type,
  Wand2,
  type LucideIcon,
} from "lucide-react";

import type { EditorToolId } from "@/types/editor";

export interface EditorToolDefinition {
  id: EditorToolId;
  label: string;
  description: string;
  icon: LucideIcon;
}

export const EDITOR_TOOLS: readonly EditorToolDefinition[] = [
  { id: "media", label: "Media Library", description: "Browse and add imported media", icon: Library },
  { id: "image", label: "Image Editing", description: "Transform and animate images", icon: ImageIcon },
  { id: "trim", label: "Trim & Duration", description: "Set clip duration and split clips", icon: Scissors },
  { id: "branding", label: "Logo & Branding", description: "Add a logo overlay", icon: BadgeCheck },
  { id: "watermark", label: "Watermark", description: "Image, logo and text watermarks", icon: Stamp },
  { id: "text", label: "Text & Overlays", description: "Titles, captions and shapes", icon: Type },
  { id: "audio", label: "Audio Editing", description: "Volume, fades and trimming", icon: Music2 },
  { id: "background", label: "Background", description: "Canvas background and fit", icon: Images },
  { id: "effects", label: "Animation & Transitions", description: "Motion, easing and transitions", icon: Wand2 },
  { id: "export", label: "Export", description: "Validate and render the project", icon: Send },
];

export function getToolDefinition(id: EditorToolId): EditorToolDefinition {
  return EDITOR_TOOLS.find((tool) => tool.id === id) ?? EDITOR_TOOLS[0]!;
}
