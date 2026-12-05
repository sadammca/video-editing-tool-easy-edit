"use client";

import { useEffect } from "react";

import { removeClips } from "@/lib/composition/timeline";

import { useEditor } from "./editor-store";

const EDITING_ROLES = new Set(["slider", "combobox", "textbox", "spinbutton", "searchbox"]);

/**
 * True when the focused element is an editable control where Delete/Backspace
 * must keep their normal text-editing behaviour.
 */
export function isEditingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
    return true;
  }
  const contentEditable = target.getAttribute("contenteditable");
  if (
    target.isContentEditable ||
    target.contentEditable === "true" ||
    contentEditable === "true" ||
    contentEditable === ""
  ) {
    return true;
  }
  const role = target.getAttribute("role");
  return role !== null && EDITING_ROLES.has(role);
}

/** True when any modal dialog is open in the document. */
export function isDialogOpen(root: ParentNode = document): boolean {
  return root.querySelector('[role="dialog"]') !== null;
}

/**
 * Global editor shortcuts that apply outside text fields and dialogs:
 * Delete/Backspace remove selected clips (skipping locked ones), Escape clears
 * the selection.
 */
export function useEditorShortcuts(): void {
  const { state, dispatch, updateComposition } = useEditor();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      if (isEditingTarget(event.target) || isDialogOpen()) {
        return;
      }

      if (event.key === "Escape") {
        if (state.selectedClipIds.length === 0) {
          return;
        }
        event.preventDefault();
        dispatch({ type: "CLEAR_CLIP_SELECTION" });
        return;
      }

      if (event.key !== "Delete" && event.key !== "Backspace") {
        return;
      }
      if (state.selectedClipIds.length === 0) {
        return;
      }

      const removableIds = state.selectedClipIds.filter((clipId) => {
        for (const track of state.composition.tracks) {
          const clip = track.clips.find((item) => item.id === clipId);
          if (!clip) continue;
          if (track.locked || clip.locked) {
            return false;
          }
          return true;
        }
        return false;
      });

      if (removableIds.length === 0) {
        return;
      }

      event.preventDefault();
      updateComposition((current) => removeClips(current, removableIds));
      dispatch({ type: "CLEAR_CLIP_SELECTION" });
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    dispatch,
    state.composition.tracks,
    state.selectedClipIds,
    updateComposition,
  ]);
}
