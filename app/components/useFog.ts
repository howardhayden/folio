"use client";

import { createContext, useContext, useLayoutEffect, useRef, useState } from "react";
import { FROSTED_STATE_DURATION_MS } from "../resume/frostedStateTransition.js";

function prefersStill() {
  return matchMedia("(prefers-reduced-motion: reduce), (prefers-reduced-transparency: reduce), (forced-colors: active)").matches;
}

// A destination revealed under Search is already behind its filter.
export const UnderFog = createContext(false);
// If the page itself is leaving, hold nested readers on the old content.
// In particular, a history change must not blur the map inside a page blur.
export const Leaving = createContext(false);

// Shelf leaves the paper in place while its filter goes from none to 5px
// and back. Swap only the contents at full frost. For a new <main>, also
// let the incoming page paint at full frost before releasing the filter.
export function useFog<T>(requested: T, immediate = false, waitForTyping = false) {
  const [shown, setShown] = useState(requested);
  const [painting, setPainting] = useState<{ previous:T } | null>(null);
  const target = useRef(requested);
  const leaving = useContext(Leaving);
  const changing = !leaving && shown !== requested;
  const covered = useContext(UnderFog);
  const instant = !leaving && (covered || immediate || shown === null || shown === "" || (changing && (document.hidden || prefersStill())));
  const edit = waitForTyping ? requested : null;
  useLayoutEffect(() => { target.current = requested; }, [requested]);
  useLayoutEffect(() => {
    if (!changing) return;
    if (instant) {
      setShown(target.current);
      return;
    }
    // Navigation can retarget the pending swap. While typing, keep the
    // same frost in place until the query stops changing.
    const timer = window.setTimeout(() => {
      setPainting({ previous:shown });
      setShown(target.current);
    }, FROSTED_STATE_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [changing, instant, shown, edit]);
  useLayoutEffect(() => {
    if (!painting) return;
    let handle = requestAnimationFrame(() => {
      handle = requestAnimationFrame(() => setPainting(null));
    });
    return () => cancelAnimationFrame(handle);
  }, [painting]);
  return { shown: instant ? requested : shown, previous: painting?.previous ?? shown, icing: !leaving && !instant && (changing || !!painting) };
}

// Keep the outgoing height while the page ices over. When the new panel
// clears, ease to its own height and return sizing to normal document flow.
// Only the visible child counts, even with an open answer on another tab.
export function useDeskHeight(icing: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box || !icing || prefersStill()) return;
    const from = box.getBoundingClientRect().height;
    box.style.height = from + "px";
    return () => {
      const panel = box.querySelector<HTMLElement>(":scope > :not([inert])");
      const to = panel?.getBoundingClientRect().height;
      box.style.height = "";
      if (!to || Math.abs(to - from) < 1 || prefersStill() || !box.animate) return;
      box.animate([
        { height: from + "px", overflow: "clip" },
        { height: to + "px", overflow: "clip" },
      ], { duration: 300, easing: "cubic-bezier(.22, 1, .36, 1)" });
    };
  }, [icing]);
  return ref;
}
