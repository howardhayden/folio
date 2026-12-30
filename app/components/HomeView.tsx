"use client";

import { useEffect, useState, useSyncExternalStore, type MouseEvent } from "react";
import { AsciiDrawing } from "./AsciiDrawing";
import { homeIntroduction, homeQuestions, person } from "../content/siteContent.js";
import { UnderFog, useDeskHeight, useFog } from "./useFog";
import Workbench from "./Workbench";

import { essays, documents } from "../content/writing.js";

const newName = `${person.givenName} Kiley`;
const formerName = `(née ${person.familyName})`;
const fullName = `${newName} ${formerName}`;

function nameWithCaret(text: string) {
  const caret = <span className="terminal-caret" aria-hidden="true" />;
  const prefix = newName + " ";
  return text.startsWith(prefix)
    ? <>{prefix}<small>{text.slice(prefix.length)}{caret}</small></>
    : <>{text}{caret}</>;
}

function HomeTitle() {
  const [text, setText] = useState<string>(person.name);
  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: no-preference)");
    const prefixLength = person.givenName.length + 1;
    let length = person.name.length;
    function erase() {
      setText(person.name.slice(0, --length));
      timer = length > prefixLength ? window.setTimeout(erase, 85) : window.setTimeout(type, 230);
    }
    function type() {
      setText(fullName.slice(0, ++length));
      if (length < fullName.length) timer = window.setTimeout(type, length === newName.length ? 290 : 80);
    }
    function finish() {
      window.clearTimeout(timer);
      setText(fullName);
    }
    let timer = motion.matches ? window.setTimeout(erase, 1050) : window.setTimeout(finish, 0);
    motion.addEventListener("change", finish, { once: true });
    return () => {
      window.clearTimeout(timer);
      motion.removeEventListener("change", finish);
    };
  }, []);

  return (
    <h1 id="home-title" aria-label={fullName}>
      {text !== fullName && <span className="home-name-edit" aria-hidden="true">{nameWithCaret(text)}</span>}
      <span className="home-name-final">{nameWithCaret(fullName)}</span>
    </h1>
  );
}

const panes = ["workbench", "writing", "about"] as const;
const deskChange = "hah-desk";
function activePane() {
  const hash = location.hash;
  if (hash === "#qa-title") return "about";
  return panes.find(name => hash === "#" + name) ?? "workbench";
}
function watchDesk(update: () => void) {
  const events = [deskChange, "popstate", "hashchange"];
  for (const event of events) window.addEventListener(event, update);
  return () => { for (const event of events) window.removeEventListener(event, update); };
}

// Normal hash jumps make the whole page move just as the panels trade places.
// Preserve the directory's position, and keep real links for history and no JS.
function switchDesk(event: MouseEvent<HTMLAnchorElement>) {
  if (event.defaultPrevented || event.button || event.metaKey || event.altKey || event.shiftKey || event.ctrlKey) return;
  event.preventDefault();
  const link=event.currentTarget;
  if (location.hash !== link.hash) {
    history.pushState(history.state, "", link.href);
    window.dispatchEvent(new Event(deskChange));
  }
  if (link.getBoundingClientRect().bottom > innerHeight - 100) {
    link.closest("nav")?.scrollIntoView({
      block:"start", behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth",
    });
  }
}

export default function HomeView({ follow }: { follow: (event: MouseEvent<HTMLAnchorElement>) => void }) {
  const requested = useSyncExternalStore(watchDesk, activePane, () => null);
  const { shown: pane, icing } = useFog(requested, !requested);
  const pages = useDeskHeight(icing);
  return (
    <main className="page-view page-view--home" data-page-view="home" id="view-home" tabIndex={-1}>
      <div className="container">
        <section className="home-intro" aria-labelledby="home-title">
          <div className="home-copy">
            <HomeTitle />
            <p>{homeIntroduction[0].replace("I’m Hayden Howard, a", "I’m a")}</p>
            <p>{homeIntroduction[1]}</p>
          </div>
          <div className="ascii-container" id="ascii"><AsciiDrawing /></div>
        </section>

        <div className="home-desk" data-pane={pane ?? undefined}>
          <nav className="desk-directory" aria-label="On this page">
            {panes.map(name => (
              <a key={name} href={"#"+name} aria-current={requested===name?"location":undefined} onClick={switchDesk}>
                <span className="signal-fuzz">{name[0].toUpperCase()+name.slice(1)}</span>
              </a>
            ))}
          </nav>

          <div ref={pages} className="desk-pages shelf-fog" data-icing={icing || undefined}>
            <section id="workbench" aria-label="Workbench" className="desk-surface" tabIndex={-1} inert={!!pane && pane!=="workbench"}>
              <UnderFog.Provider value={pane !== "workbench"}>
                <Workbench follow={follow} />
              </UnderFog.Provider>
            </section>

            <section id="writing" className="desk-surface" aria-label="Writing" tabIndex={-1} inert={!!pane && pane!=="writing"}>
              <div className="desk-pair">
                <div>
                  <h2>Essays</h2>
                  <ul className="desk-tree">
                    {essays.map(({ title, href }) => <li key={href}><a className="signal-fuzz" href={href}>{title}</a></li>)}
                  </ul>
                  <a className="desk-link signal-fuzz" href={person.profiles[1]}>All essays on Medium</a>
                </div>
                <div>
                  <h2>Documentation</h2>
                  <ul className="desk-tree">
                    {documents.map(({ title, href, kind }) => (
                      <li key={href}>
                        <a className="writing-sample" href={href}>
                          <span className="signal-fuzz">{title}</span>
                          <span className="bench-file signal-fuzz">{kind}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>

            <section id="about" className="desk-surface home-qa" aria-label="About" tabIndex={-1} inert={!!pane && pane!=="about"}>
              <h2 className="pulse-effect text-center" id="qa-title"><span className="signal-fuzz signal-fuzz--pulse">Q &amp; A</span></h2>
              <div className="desk-pair">
                {[1, 2].map(column => (
                  <div key={column}>
                    {homeQuestions.filter(item => item.column === column).map(({ question, answer }) => (
                      <details key={question}>
                        <summary>{question}</summary>
                        <p>{answer}</p>
                      </details>
                    ))}
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
        <footer className="home-end">
          <a href="/third-party-notices/">Notices</a>
          <a href="#view-home">Back to top</a>
        </footer>
      </div>
    </main>
  );
}
