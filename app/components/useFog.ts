"use client";

import { createContext, useContext, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { FROSTED_STATE_DURATION_MS } from "../resume/frostedStateTransition.js";

function prefersStill() {
  return matchMedia("(prefers-reduced-motion: reduce), (prefers-reduced-transparency: reduce), (forced-colors: active)").matches;
}

// A destination revealed under Search is already behind its filter.
export const UnderFog = createContext(false);
// If the page itself is leaving, hold nested readers on the old content.
// In particular, a history change must not blur the map inside a page blur.
export const Leaving = createContext(false);

function activeFilter(element: HTMLElement) {
  return element.getAnimations().find(a => "transitionProperty" in a && a.transitionProperty === "filter"
    && a.playState === "running" && a.playbackRate === 1);
}

// A desktop WebKit filter keeps running on the compositor during the
// next layout. Start that layout in the tail of the easing curve. A
// full timer after the click would add a second wait for raster and
// presentation after the last distinct frame of the outgoing filter.
function queuePage(main: HTMLElement, swap: () => void) {
  if (!("CSSStartingStyleRule" in window) || !CSS.supports("-webkit-backdrop-filter", "blur(0)")
    || navigator.platform !== "MacIntel" || navigator.maxTouchPoints || !matchMedia("(pointer: fine)").matches) return;
  let timer = 0, frame = 0;
  function check() {
    if (!main.isConnected || document.hidden) return;
    const filter = activeFilter(main);
    const timing = filter?.effect?.getComputedTiming();
    if (timing?.duration !== FROSTED_STATE_DURATION_MS) return;
    // A late start can leave the document timeline a frame behind.
    // Never take the early path on a shortened or reversed transition.
    if ((timing.progress ?? 0) < .985) frame = requestAnimationFrame(check);
    else swap();
  }
  function running(event: TransitionEvent) {
    if (event.target !== main || event.propertyName !== "filter" || timer) return;
    // At 86% of the 500ms CSS ease the remaining radius is under 0.06px.
    // WebKit continues compositing the old layer during style and paint.
    timer = window.setTimeout(check, FROSTED_STATE_DURATION_MS * .86);
  }
  main.addEventListener("transitionrun", running);
  return () => {
    main.removeEventListener("transitionrun", running);
    clearTimeout(timer);
    cancelAnimationFrame(frame);
  };
}

// Shelf leaves the paper in place while its filter goes from none to 5px
// and back. Swap only the contents at full frost. For a new <main>, also
// let the incoming page paint at full frost before releasing the filter.
type Surfaces = { shell?: RefObject<HTMLElement | null>; sheet?: RefObject<HTMLElement | null> };
export function useFog<T>(requested: T, immediate = false, waitForTyping = false, { shell, sheet }: Surfaces = {}) {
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
    let pending = true;
    function swap() {
      if (!pending) return;
      pending = false;
      setPainting({ previous:shown });
      setShown(target.current);
    }
    const timer = window.setTimeout(swap, FROSTED_STATE_DURATION_MS);
    const main = shell?.current?.querySelector("main");
    const cancel = main && queuePage(main, swap);
    return () => {
      pending = false;
      window.clearTimeout(timer);
      cancel?.();
    };
  }, [changing, instant, shown, edit, shell]);
  useLayoutEffect(() => {
    if (!painting) return;
    // Forest and Lists share a field. A late first paint can leave
    // its outbound filter running after both frames. Reversing it then
    // shortens the clearing leg. Wait only for that specific surface.
    const deadline = performance.now() + FROSTED_STATE_DURATION_MS;
    function release() {
      const field = sheet?.current;
      const filter = field?.isConnected && field.dataset.icing && activeFilter(field);
      if (filter && performance.now() < deadline && !document.hidden) {
        handle = requestAnimationFrame(release);
      } else setPainting(null);
    }
    let handle = requestAnimationFrame(() => {
      handle = requestAnimationFrame(release);
    });
    return () => cancelAnimationFrame(handle);
  }, [painting, sheet]);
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
