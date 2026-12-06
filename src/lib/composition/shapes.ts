import type { ShapeKind } from "@/types/composition";

/** All addable shape kinds, in dropdown order. */
export const SHAPE_KIND_OPTIONS: readonly { value: ShapeKind; label: string }[] = [
  { value: "rectangle", label: "Rectangle" },
  { value: "rounded-rectangle", label: "Rounded rectangle" },
  { value: "circle", label: "Circle" },
  { value: "ellipse", label: "Ellipse" },
  { value: "triangle", label: "Triangle" },
  { value: "diamond", label: "Diamond" },
  { value: "line", label: "Line" },
  { value: "arrow", label: "Arrow" },
] as const;

export const SHAPE_KINDS: readonly ShapeKind[] = SHAPE_KIND_OPTIONS.map((item) => item.value);

export function shapeDisplayName(kind: ShapeKind): string {
  return SHAPE_KIND_OPTIONS.find((item) => item.value === kind)?.label ?? "Shape";
}

/** CSS `aspect-ratio` for the shape bounding box on the preview canvas. */
export function shapeAspectRatio(kind: ShapeKind): string {
  switch (kind) {
    case "circle":
    case "diamond":
      return "1 / 1";
    case "line":
      return "1 / 0.12";
    case "arrow":
      return "1 / 0.45";
    case "ellipse":
      return "1 / 0.55";
    case "triangle":
      return "1 / 0.9";
    case "rounded-rectangle":
    case "rectangle":
    default:
      return "1 / 0.62";
  }
}

/** Height / width used when sizing the export overlay plate. */
export function shapeExportHeightRatio(kind: ShapeKind): number {
  switch (kind) {
    case "circle":
    case "diamond":
      return 1;
    case "line":
      return 0.12;
    case "arrow":
      return 0.45;
    case "ellipse":
      return 0.55;
    case "triangle":
      return 0.9;
    case "rounded-rectangle":
    case "rectangle":
    default:
      return 0.62;
  }
}

/**
 * SVG geometry in a 100×100 viewBox. Stroke width is in viewBox units
 * (≈ `strokeWidth * 0.4` maps the 0–24 inspector range cleanly).
 */
export function shapeSvgStrokeWidth(strokeWidth: number): number {
  return Math.max(0, strokeWidth) * 0.4;
}

/** True for kinds that export via a drawbox plate (fast path). */
export function shapeUsesDrawbox(kind: ShapeKind): boolean {
  return kind === "rectangle" || kind === "line";
}

/**
 * Soft alpha (0–1) expression for a filled shape in an `sw`×`sh` geq plate.
 * Coordinates use FFmpeg `X`/`Y` (top-left origin).
 */
export function shapeFillAlphaExpr(kind: ShapeKind, sw: number, sh: number): string {
  const cx = (sw / 2).toFixed(3);
  const cy = (sh / 2).toFixed(3);
  switch (kind) {
    case "circle": {
      const r = (sw / 2).toFixed(3);
      return `clip(${r}-hypot(X+0.5-${cx},Y+0.5-${cy})+0.5,0,1)`;
    }
    case "ellipse": {
      const rx = Math.max(1, sw / 2 - 1).toFixed(3);
      const ry = Math.max(1, sh / 2 - 1).toFixed(3);
      return `clip(1-hypot((X+0.5-${cx})/${rx},(Y+0.5-${cy})/${ry})+0.5,0,1)`;
    }
    case "diamond": {
      const rx = Math.max(1, sw / 2).toFixed(3);
      const ry = Math.max(1, sh / 2).toFixed(3);
      return `clip(1-(abs(X+0.5-${cx})/${rx}+abs(Y+0.5-${cy})/${ry})+0.5,0,1)`;
    }
    case "triangle": {
      // Upward triangle: (sw/2,2), (2,sh-2), (sw-2,sh-2)
      const x1 = (sw / 2).toFixed(3);
      const y1 = "2";
      const x2 = "2";
      const y2 = (sh - 2).toFixed(3);
      const x3 = (sw - 2).toFixed(3);
      const y3 = (sh - 2).toFixed(3);
      const e1 = `((${x2}-${x1})*(Y+0.5-${y1})-(${y2}-${y1})*(X+0.5-${x1}))`;
      const e2 = `((${x3}-${x2})*(Y+0.5-${y2})-(${y3}-${y2})*(X+0.5-${x2}))`;
      const e3 = `((${x1}-${x3})*(Y+0.5-${y3})-(${y1}-${y3})*(X+0.5-${x3}))`;
      return `if(gte(${e1},0)*gte(${e2},0)*gte(${e3},0),1,0)`;
    }
    case "rounded-rectangle": {
      const r = Math.max(2, Math.round(Math.min(sw, sh) * 0.16));
      const hx = Math.max(0, sw / 2 - r).toFixed(3);
      const hy = Math.max(0, sh / 2 - r).toFixed(3);
      const ax = `abs(X+0.5-${cx})`;
      const ay = `abs(Y+0.5-${cy})`;
      return `if(lte(${ax},${hx})*lte(${ay},${(sh / 2).toFixed(3)})+lte(${ay},${hy})*lte(${ax},${(sw / 2).toFixed(3)})+lte(hypot(max(${ax}-${hx},0),max(${ay}-${hy},0)),${r}),1,0)`;
    }
    case "arrow": {
      const stemRight = (sw * 0.62).toFixed(3);
      const stemTop = (sh * 0.35).toFixed(3);
      const stemBot = (sh * 0.65).toFixed(3);
      const headLeft = (sw * 0.58).toFixed(3);
      const tipX = (sw - 2).toFixed(3);
      const tipY = (sh / 2).toFixed(3);
      const half = Math.max(1, sh / 2 - 2).toFixed(3);
      const stem = `gte(X,2)*lte(X,${stemRight})*gte(Y,${stemTop})*lte(Y,${stemBot})`;
      const head = `gte(X,${headLeft})*lte(abs(Y+0.5-${tipY}),${half}*(${tipX}-X)/max(${tipX}-${headLeft},1))`;
      return `if(${stem}+${head},1,0)`;
    }
    default:
      return "1";
  }
}
