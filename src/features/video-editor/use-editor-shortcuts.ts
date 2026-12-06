"use client";

import { useEffect } from "react";

import { removeClips } from "@/lib/composition/timeline";
import { playheadKeyToAction } from "@/lib/timeline/playhead";

import { useEditor } from "./editor-store";

/** Controls that use Space/Enter themselves, so Space must not toggle playback. */
const ACTIVATABLE_SELECTOR =
  'button, a[href], summary, [role="button"], [role="menuitem"], [role="tab"], [role="checkbox"], [role="switch"], [role="radio"], [role="option"]';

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
  // The timeline ruler is a slider only for assistive tech; it handles its
  // own playhead keys and must not block Delete/Escape for selected clips.
  if (target.closest("[data-playhead-ruler]")) {
    return false;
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
 * the selection, and the playhead keys (Left/Right one frame, Shift + Left/Right
 * one second, Home/End, Space play/pause) control the timeline.
 */
export function useEditorShortcuts(): void {
  const { state, dispatch, updateComposition } = useEditor();
  const frameRate = state.composition.settings.frameRate;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      if (event.defaultPrevented || isEditingTarget(event.target) || isDialogOpen()) {
        return;
      }

      const playheadAction = playheadKeyToAction(event, { fps: frameRate });
      if (playheadAction) {
        const isSpace = playheadAction.type === "TOGGLE_PLAY";
        const onActivatable =
          event.target instanceof Element && event.target.closest(ACTIVATABLE_SELECTOR) !== null;
        // Space on a focused button/link activates it; leave that alone.
        if (!(isSpace && onActivatable)) {
          event.preventDefault();
          dispatch(playheadAction);
        }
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
      updateComposition((current) =>
        removeClips(current, removableIds, { ripple: state.rippleDeleteEnabled }),
      );
      dispatch({ type: "CLEAR_CLIP_SELECTION" });
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    dispatch,
    frameRate,
    state.composition.tracks,
    state.rippleDeleteEnabled,
    state.selectedClipIds,
    updateComposition,
  ]);
}
