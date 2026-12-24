"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import "./disclosure-motion.css";

const settle = { duration: 300, easing: "cubic-bezier(.22, 1, .36, 1)" };
const folded = { opacity: 0, transform: "translateY(-.5rem)" };
const resting = { opacity: 1, transform: "none" };
const motionEnabled = () =>
  typeof Element.prototype.animate === "function"
  && window.matchMedia("(prefers-reduced-motion: no-preference)").matches;

// Keep the real, scrollable panel mounted through its exit. In particular, a
// Text to Lattice result must never be copied to a temporary animation layer.
export function useDialogMotion(ref: RefObject<HTMLElement | null>, open: boolean) {
  const transition = useRef<Animation | null>(null);
  useLayoutEffect(() => {
    const panel = ref.current;
    if (!open || !panel) return;
    const backdrop = panel.parentElement;
    if (motionEnabled()) transition.current = panel.animate([folded, resting], settle);
    return () => {
      if (transition.current) {
        transition.current.onfinish = null;
        transition.current.cancel();
        transition.current = null;
      }
      backdrop?.removeAttribute("data-dismissing");
    };
  }, [ref, open]);

  return useCallback((finish: () => void) => {
    const panel = ref.current;
    const backdrop = panel?.parentElement;
    if (!panel || !backdrop || !motionEnabled()) {
      finish();
      return;
    }
    if (backdrop.hasAttribute("data-dismissing")) return;
    // Sample the current frame so an immediate Escape never flashes a full panel.
    const style = getComputedStyle(panel);
    const from = { opacity: style.opacity, transform: style.transform };
    transition.current?.cancel();
    backdrop.setAttribute("data-dismissing", "");
    const exit = panel.animate([from, folded], { ...settle, duration: 220, fill: "forwards" });
    transition.current = exit;
    exit.onfinish = () => finish();
  }, [ref]);
}

// Delegate after React's click handlers. JS-enabled modal triggers claim
// their own clicks, while ordinary details keep native semantics and markup.
export default function DisclosureMotion() {
  // A clearing surface no longer has its open/icing state. Follow the
  // actual filter transition (including reversals) until it is sharp.
  useEffect(() => {
    // A clearing filter loses its attribute *before* transitionrun fires.
    // Bridge that paint, including a reversal or a newly mounted <main>,
    // so the type and its grain never restart for a single frame.
    const pending = new Set<HTMLElement>();
    let frame = 0;
    const release = () => {
      frame = 0;
      const finished: HTMLElement[] = [];
      for (const node of pending) {
        const moving = node.isConnected && node.getAnimations().some(animation =>
          "transitionProperty" in animation && animation.transitionProperty === "filter"
          && animation.playState === "running");
        if (!moving) finished.push(node);
      }
      pending.clear();
      // getAnimations can flush style. Complete every read before any
      // change that would make another surface recalculate its style.
      for (const node of finished) node.removeAttribute("data-fog-moving");
    };
    const freeze = (node: HTMLElement) => {
      if (!node.hasAttribute("data-fog-moving")) node.setAttribute("data-fog-moving", "");
    };
    const hold = (node: HTMLElement) => {
      freeze(node);
      pending.add(node);
      if (!frame) frame = requestAnimationFrame(release);
    };
    const changes = new MutationObserver(records => {
      for (const { target } of records) {
        if (!(target instanceof HTMLElement)) continue;
        if (target.matches(".portfolio-shell")) {
          const main = target.querySelector("main");
          if (main) hold(main);
        } else if (target.matches(".shelf-fog")) {
          hold(target);
        } else if (target.matches("[aria-controls=shelf-filters]")) {
          // Shelf clears its open class before the filter transition runs.
          // Keep the grain paused for the intervening paint.
          const shelf = target.closest(".portfolio-shell")?.querySelector<HTMLElement>("main.shelf-page");
          if (shelf) hold(shelf);
        } else if (target.matches("[aria-controls=trail-choices]")) {
          const map = target.closest(".forest-timeline")?.querySelector<HTMLElement>(".forest-map");
          if (map) hold(map);
        }
      }
    });
    changes.observe(document.body, { subtree:true, attributes:true, attributeFilter:["data-icing", "aria-expanded"] });
    const track = (event: TransitionEvent) => {
      const node = event.target;
      if (event.propertyName !== "filter" || !(node instanceof HTMLElement)
        || !node.matches(".portfolio-shell > main, .container, .shelf-fog, .forest-map")) return;
      if (event.type === "transitionrun") freeze(node);
      else hold(node);
    };
    const events = ["transitionrun", "transitionend", "transitioncancel"] as const;
    for (const name of events) document.addEventListener(name, track, true);
    return () => {
      changes.disconnect();
      cancelAnimationFrame(frame);
      for (const node of pending) node.removeAttribute("data-fog-moving");
      for (const name of events) document.removeEventListener(name, track, true);
    };
  }, []);
  useEffect(() => {
    // Older engines without a single native content box keep native toggling.
    if (!CSS.supports("selector(details::details-content)")) return;
    const moving = new Map<HTMLDetailsElement, { expanding: boolean; from: number; animation: Animation }>();
    const finish = (details: HTMLDetailsElement) => {
      const state = moving.get(details);
      if (!state) return;
      moving.delete(details);
      details.open = state.expanding;
      state.animation.cancel();
      details.removeAttribute("data-disclosure-motion");
    };
    const finishAll = () => {
      for (const details of moving.keys()) finish(details);
    };
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const frame = (fraction: number) => ({ gridTemplateRows: "auto " + fraction + "fr" });
    const toggle = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || !(event.target instanceof Element)) return;
      const summary = event.target.closest("summary");
      const details = summary?.parentElement;
      if (!(details instanceof HTMLDetailsElement) || event.target.closest("a, button, input, select, textarea")) return;
      if (!motionEnabled()) return;
      event.preventDefault();

      const prior = moving.get(details);
      const expanding = !(prior?.expanding ?? details.open);
      let from = Number(details.open);
      if (prior) {
        // Start a quick reversal at the eased fraction already on screen.
        const progress = prior.animation.effect?.getComputedTiming().progress ?? 0;
        from = prior.from + (Number(prior.expanding) - prior.from) * progress;
        prior.animation.cancel();
      }
      const to = Number(expanding);
      // Measure neither endpoint by toggling the document closed. That would
      // briefly shrink a scrolled page or modal and clamp its scroll position.
      details.setAttribute("data-disclosure-motion", "");
      details.open = true;
      const animation = details.animate([frame(from), frame(to)], {
        ...settle,
        duration: settle.duration * Math.sqrt(Math.abs(to - from)),
        fill: "both",
      });
      moving.set(details, { expanding, from, animation });
      animation.onfinish = () => {
        if (moving.get(details)?.animation === animation) finish(details);
      };
    };
    document.addEventListener("click", toggle);
    preference.addEventListener("change", finishAll);
    return () => {
      document.removeEventListener("click", toggle);
      preference.removeEventListener("change", finishAll);
      finishAll();
    };
  }, []);
  return null;
}
