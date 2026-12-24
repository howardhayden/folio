"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import { prepareForest } from "../resume/forest";
import ResumeView from "../resume/ResumeView";
import ShelfExplorer from "../shelf/ShelfExplorer";
import ToolsView from "../tools/ToolsView";
import { papers } from "../data";
import HomeView from "./HomeView";
import { selectionEvent } from "../resume/projectSelection";
import { Leaving, useFog } from "./useFog";
import { SiteHeader, type SiteRouteKey } from "./SiteChrome";
import {
  normalizePortfolioView,
  portfolioViewFromHash,
  portfolioViewMetadata,
  type PortfolioView,
} from "./portfolioViews";

function viewFromLocation(fallback: PortfolioView): PortfolioView {
  const hashView = portfolioViewFromHash(window.location.hash);
  if (hashView) return hashView;

  const queryView = normalizePortfolioView(new URLSearchParams(window.location.search).get("view"));
  const page = window.location.pathname.replace(/(?:index(?:\.html)?)?\/?$/u, "").split("/").filter(Boolean)[0];
  return queryView ?? normalizePortfolioView(page ?? "home") ?? fallback;
}

export default function PortfolioShell({ initialView = "home" }: { initialView?: PortfolioView }) {
  const [destination, setActiveView] = useState<PortfolioView>(initialView);
  const shell = useRef<HTMLDivElement>(null);
  const { shown: activeView, previous, icing } = useFog(destination, false, false, { shell });
  // A new main has no prior computed style. Give it the outgoing blur
  // on its first paint, so the browser can clear it without waiting on JS.
  const arriving = icing && previous !== activeView && destination === activeView
    && typeof window !== "undefined" && "CSSStartingStyleRule" in window;
  const hasMountedRef = useRef(false);
  useEffect(() => {
    if (destination === "resume" && activeView !== destination && icing) return prepareForest();
  }, [destination, activeView, icing]);

  const navigateToView = useCallback((route: SiteRouteKey, event: ReactMouseEvent<HTMLAnchorElement>) => {
    if (
      event.defaultPrevented
      || event.button !== 0
      || event.altKey
      || event.ctrlKey
      || event.metaKey
      || event.shiftKey
    ) return;

    event.preventDefault();
    const nextLocation = event.currentTarget.getAttribute("href")!;
    const currentLocation = window.location.pathname + window.location.search + window.location.hash;
    if (currentLocation !== nextLocation) window.history.pushState(null, "", nextLocation);
    if (route === "resume") window.dispatchEvent(new Event(selectionEvent));
    if (route === "home" && route === activeView) window.dispatchEvent(new Event("hah-desk"));
    setActiveView(route);
    if (route === activeView) window.scrollTo({ top:0 });
  }, [activeView]);

  useEffect(() => {
    const synchronizeView = () => setActiveView(viewFromLocation(initialView));
    synchronizeView();
    window.addEventListener("hashchange", synchronizeView);
    window.addEventListener("popstate", synchronizeView);

    return () => {
      window.removeEventListener("hashchange", synchronizeView);
      window.removeEventListener("popstate", synchronizeView);
    };
  }, [initialView]);

  useEffect(() => {
    const metadata = portfolioViewMetadata[activeView];
    document.title = metadata.title;
    document.querySelector<HTMLMetaElement>('meta[name="description"]')
      ?.setAttribute("content", metadata.description);

    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }

    if (window.location.hash !== "#timeline") window.scrollTo(0, 0);
    const focusFrame = window.requestAnimationFrame(() => {
      const main = document.querySelector<HTMLElement>(`main[data-page-view="${activeView}"]`);
      const timeline = window.location.hash === "#timeline" && main?.querySelector<HTMLElement>("#timeline");
      (timeline || main)?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(focusFrame);
  }, [activeView]);

  // Changing only the blur phase must not render the entire active page
  // again. Leaving remains a live context for readers inside this tree.
  const page = useMemo(() => (
    activeView === "shelf" ? (
      <ShelfExplorer papers={papers} onNavigate={navigateToView} />
    ) : (
      <>
        <SiteHeader current={activeView} onNavigate={navigateToView} />
        {activeView === "resume" ? <ResumeView /> : null}
        {activeView === "tools" ? <ToolsView /> : null}
        {activeView === "home" ? <HomeView follow={event => navigateToView("resume", event)} /> : null}
      </>
    )
  ), [activeView, navigateToView]);

  return (
    <div ref={shell} className="portfolio-shell" data-portfolio-shell="true" data-active-view={activeView}
      data-icing={icing || undefined} data-arriving={arriving || undefined}>
      <Leaving.Provider value={destination !== activeView}>
        {page}
      </Leaving.Provider>
    </div>
  );
}
