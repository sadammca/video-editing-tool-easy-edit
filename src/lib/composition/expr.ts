/**
 * Tiny expression language shared by the preview and the FFmpeg export.
 *
 * Every animated value (keyframes, animation presets, transitions) is built once as an
 * `Expr` of the clip-local time `t` (seconds). The preview evaluates it with `evalExpr`;
 * the export prints the very same tree with `toFfmpeg`. Because both sides interpret one
 * tree, preview and export cannot drift apart. Constants fold while building, so a value
 * that never changes collapses to a plain number.
 */

import type { EasingId } from "@/types/composition";

export type FnName =
  | "sin"
  | "cos"
  | "abs"
  | "min"
  | "max"
  | "clip"
  | "pow"
  | "mod"
  | "floor"
  | "round"
  | "lt"
  | "lte"
  | "gt"
  | "gte"
  | "if";

export type Expr =
  | { readonly k: "num"; readonly v: number }
  | { readonly k: "t" }
  | { readonly k: "bin"; readonly op: "+" | "-" | "*" | "/"; readonly a: Expr; readonly b: Expr }
  | { readonly k: "fn"; readonly name: FnName; readonly args: readonly Expr[] };

export const T: Expr = { k: "t" };

export function num(value: number): Expr {
  return { k: "num", v: Number.isFinite(value) ? value : 0 };
}

export function isNum(expr: Expr): expr is { k: "num"; v: number } {
  return expr.k === "num";
}

type Binary = "+" | "-" | "*" | "/";

function bin(op: Binary, a: Expr, b: Expr): Expr {
  if (isNum(a) && isNum(b)) {
    switch (op) {
      case "+":
        return num(a.v + b.v);
      case "-":
        return num(a.v - b.v);
      case "*":
        return num(a.v * b.v);
      default:
        return b.v === 0 ? num(0) : num(a.v / b.v);
    }
  }
  if (op === "+") {
    if (isNum(a) && a.v === 0) return b;
    if (isNum(b) && b.v === 0) return a;
  } else if (op === "-") {
    if (isNum(b) && b.v === 0) return a;
  } else if (op === "*") {
    if ((isNum(a) && a.v === 0) || (isNum(b) && b.v === 0)) return num(0);
    if (isNum(a) && a.v === 1) return b;
    if (isNum(b) && b.v === 1) return a;
  } else if (isNum(b) && b.v === 1) {
    return a;
  }
  return { k: "bin", op, a, b };
}

export const add = (a: Expr, b: Expr): Expr => bin("+", a, b);
export const sub = (a: Expr, b: Expr): Expr => bin("-", a, b);
export const mul = (a: Expr, b: Expr): Expr => bin("*", a, b);
export const div = (a: Expr, b: Expr): Expr => bin("/", a, b);

const FN_ARITY: Record<FnName, number> = {
  sin: 1,
  cos: 1,
  abs: 1,
  min: 2,
  max: 2,
  clip: 3,
  pow: 2,
  mod: 2,
  floor: 1,
  round: 1,
  lt: 2,
  lte: 2,
  gt: 2,
  gte: 2,
  if: 3,
};

function applyFn(name: FnName, v: readonly number[]): number {
  const [a = 0, b = 0, c = 0] = v;
  switch (name) {
    case "sin":
      return Math.sin(a);
    case "cos":
      return Math.cos(a);
    case "abs":
      return Math.abs(a);
    case "min":
      return Math.min(a, b);
    case "max":
      return Math.max(a, b);
    case "clip":
      return Math.min(c, Math.max(b, a));
    case "pow":
      return Math.pow(a, b);
    case "mod":
      return b === 0 ? 0 : a - b * Math.floor(a / b);
    case "floor":
      return Math.floor(a);
    case "round":
      // FFmpeg's round() rounds half away from zero.
      return a < 0 ? -Math.round(-a) : Math.round(a);
    case "lt":
      return a < b ? 1 : 0;
    case "lte":
      return a <= b ? 1 : 0;
    case "gt":
      return a > b ? 1 : 0;
    case "gte":
      return a >= b ? 1 : 0;
    case "if":
      return a !== 0 ? b : c;
  }
}

export function fn(name: FnName, ...args: Expr[]): Expr {
  if (args.length !== FN_ARITY[name]) {
    throw new Error(`${name}() takes ${FN_ARITY[name]} arguments.`);
  }
  if (name === "if" && isNum(args[0]!)) {
    return args[0]!.v !== 0 ? args[1]! : args[2]!;
  }
  if (args.every(isNum)) {
    return num(applyFn(name, args.map((arg) => (arg as { v: number }).v)));
  }
  return { k: "fn", name, args };
}

export const sin = (a: Expr): Expr => fn("sin", a);
export const cos = (a: Expr): Expr => fn("cos", a);
export const abs = (a: Expr): Expr => fn("abs", a);
export const min = (a: Expr, b: Expr): Expr => fn("min", a, b);
export const max = (a: Expr, b: Expr): Expr => fn("max", a, b);
export const clip = (a: Expr, lo: Expr | number, hi: Expr | number): Expr =>
  fn("clip", a, typeof lo === "number" ? num(lo) : lo, typeof hi === "number" ? num(hi) : hi);
export const pow = (a: Expr, b: Expr): Expr => fn("pow", a, b);
export const mod = (a: Expr, b: Expr): Expr => fn("mod", a, b);
export const lt = (a: Expr, b: Expr): Expr => fn("lt", a, b);
export const gte = (a: Expr, b: Expr): Expr => fn("gte", a, b);
export const ifElse = (cond: Expr, a: Expr, b: Expr): Expr => fn("if", cond, a, b);

export const PI = Math.PI;

/** Evaluate at clip-local time `tSec` (seconds). */
export function evalExpr(expr: Expr, tSec: number): number {
  switch (expr.k) {
    case "num":
      return expr.v;
    case "t":
      return tSec;
    case "bin": {
      const a = evalExpr(expr.a, tSec);
      const b = evalExpr(expr.b, tSec);
      switch (expr.op) {
        case "+":
          return a + b;
        case "-":
          return a - b;
        case "*":
          return a * b;
        default:
          return b === 0 ? 0 : a / b;
      }
    }
    case "fn":
      return applyFn(
        expr.name,
        expr.args.map((arg) => evalExpr(arg, tSec)),
      );
  }
}

/** True when the expression never depends on time. */
export function isConstant(expr: Expr): boolean {
  switch (expr.k) {
    case "num":
      return true;
    case "t":
      return false;
    case "bin":
      return isConstant(expr.a) && isConstant(expr.b);
    case "fn":
      return expr.args.every(isConstant);
  }
}

/** Largest number of nodes allowed in one printed expression. */
export const MAX_EXPR_NODES = 4000;

export function exprSize(expr: Expr): number {
  switch (expr.k) {
    case "num":
    case "t":
      return 1;
    case "bin":
      return 1 + exprSize(expr.a) + exprSize(expr.b);
    case "fn":
      return 1 + expr.args.reduce((total, arg) => total + exprSize(arg), 0);
  }
}

function formatNumber(value: number): string {
  const text = (Math.abs(value) < 5e-7 ? 0 : value).toFixed(6).replace(/\.?0+$/, "");
  const clean = text === "" || text === "-" ? "0" : text;
  return clean.startsWith("-") ? `(${clean})` : clean;
}

/**
 * Print as an FFmpeg expression. `tVar` is the (already parenthesised) FFmpeg expression for
 * clip-local seconds at the place the expression is used, e.g. `(n/30)` or `(t-4.000)`.
 * The result has no quotes: callers wrap it in single quotes inside a filter option.
 */
export function toFfmpeg(expr: Expr, tVar: string): string {
  switch (expr.k) {
    case "num":
      return formatNumber(expr.v);
    case "t":
      return tVar;
    case "bin":
      return `(${toFfmpeg(expr.a, tVar)}${expr.op}${toFfmpeg(expr.b, tVar)})`;
    case "fn":
      return `${expr.name}(${expr.args.map((arg) => toFfmpeg(arg, tVar)).join(",")})`;
  }
}

// ---------------------------------------------------------------------------------------
// Easing
// ---------------------------------------------------------------------------------------

/** Easing identifiers: the four user-facing ones plus internal shapes used by presets. */
export type ShapeId = EasingId | "bounce-out" | "ease-out-back";

/** Map a 0-1 progress expression through an easing curve. */
export function easeExpr(id: ShapeId, p: Expr): Expr {
  switch (id) {
    case "ease-in":
      return mul(p, p);
    case "ease-out":
      return mul(p, sub(num(2), p));
    case "ease-in-out": {
      const inv = sub(num(1), p);
      return ifElse(lt(p, num(0.5)), mul(num(2), mul(p, p)), sub(num(1), mul(num(2), mul(inv, inv))));
    }
    case "ease-out-back": {
      // Overshoots slightly past 1 and settles back (c1 = 1.70158).
      const c1 = 1.70158;
      const c3 = c1 + 1;
      const q = sub(p, num(1));
      return add(num(1), add(mul(num(c3), mul(q, mul(q, q))), mul(num(c1), mul(q, q))));
    }
    case "bounce-out": {
      const n1 = 7.5625;
      const d1 = 2.75;
      const seg = (center: number, offset: number): Expr => {
        const q = sub(p, num(center));
        return add(mul(num(n1), mul(q, q)), num(offset));
      };
      return ifElse(
        lt(p, num(1 / d1)),
        mul(num(n1), mul(p, p)),
        ifElse(
          lt(p, num(2 / d1)),
          seg(1.5 / d1, 0.75),
          ifElse(lt(p, num(2.5 / d1)), seg(2.25 / d1, 0.9375), seg(2.625 / d1, 0.984375)),
        ),
      );
    }
    default:
      return p;
  }
}

/** Numeric easing (`p` in 0-1), evaluated through the same expression tree as the export. */
export function easeNumber(id: ShapeId, p: number): number {
  const clamped = Math.min(1, Math.max(0, p));
  return evalExpr(easeExpr(id, num(clamped)), 0);
}

/** Linear 0-1 progress of `t` between `startSec` and `startSec + durationSec`. */
export function progressExpr(startSec: number, durationSec: number, t: Expr = T): Expr {
  if (durationSec <= 0) {
    return ifElse(lt(t, num(startSec)), num(0), num(1));
  }
  return clip(div(sub(t, num(startSec)), num(durationSec)), 0, 1);
}

/** `from + (to - from) * p`. */
export function lerpExpr(from: Expr | number, to: Expr | number, p: Expr): Expr {
  const a = typeof from === "number" ? num(from) : from;
  const b = typeof to === "number" ? num(to) : to;
  return add(a, mul(sub(b, a), p));
}
