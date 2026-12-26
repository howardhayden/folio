import { posix as path } from "node:path";
import { createInterface } from "node:readline";
import { normalizeLiteral, projectTree, searchRecords } from "../../app/components/resumeTerminalIndex.ts";

// The static pages call this with one command and a fixed-width output stream.
// Only the inner function ships in resume.mjs. Its bindings there are the
// serialized catalog, the shared search functions and Node's own terminal.
export function createExplorer({
  records, shortNames, thoughts, cat, origin, intro, contact, shelfNotice, projects, evidence,
}, process, console) {
  return function explore() {
    const tty = Boolean(process.stdin.isTTY && process.stdout.isTTY);
    const interactive = tty && process.argv.length === 2;
    const styled = interactive && process.env.TERM !== "dumb" && !("NO_COLOR" in process.env);
    // Apply emphasis after wrapping. Leave the terminal's colors and cursor alone.
    const faint = text => styled && text ? "\x1b[2m" + text + "\x1b[22m" : text;
    const strong = text => styled && text ? "\x1b[1m" + text + "\x1b[22m" : text;
    function emit(text, prefix, term, title) {
      const start = styled && term ? normalizeLiteral(text).indexOf(term) : -1;
      if (start >= 0) {
        const end = start + term.length;
        text = text.slice(0, start) + "\x1b[4m" + text.slice(start, end) + "\x1b[24m" + text.slice(end);
      } else if (styled && !term) {
        // Give the tree two levels of ink without changing the user's palette.
        if (title) text=strong(text);
        else if (prefix.trim()) text=text.replace(/^(\d\d)(?=  )/,strong);
      }
      console.log((prefix.trim() ? faint(prefix) : prefix) + text);
    }
    const width = () => Math.min(92, Math.max(20, (process.stdout.columns || Number(process.env.COLUMNS) || 80) - 1));
    function print(value = "", prefix = "", term = "", title = false) {
      let text = value.trim();
      const columns = width() - prefix.length;
      while (text.length > columns) {
        // Let the terminal soft-wrap long addresses so copying preserves the link.
        if (text.startsWith("https://")) break;
        const split = text.lastIndexOf(" ", columns);
        const cut = split > 0 ? split : columns;
        emit(text.slice(0, cut), prefix, term, title);
        text = text.slice(cut).trimStart();
        prefix = styled && /^[├│]/u.test(prefix) ? "│" + " ".repeat(prefix.length-1) : " ".repeat(prefix.length);
      }
      emit(text, prefix, term, title);
    }
    const heading = text => print(text, "", "", true);
    const branch = rows => rows.forEach((line, i) => print(line, i + 1 === rows.length ? "└─ " : "├─ "));
    const link = href => href.startsWith("/") ? origin + href : href;
    const number = n => String(n).padStart(2, "0");
    const slug = text => normalizeLiteral(text).replace(/[^\p{L}\p{N}+#]+/gu, "-").replace(/^-|-$/g, "");
    const matches = (name, values) => values.some(value => value && slug(value) === slug(name));
    const items = section => records.filter(row => row.section === section || (section === "timeline" && row.section === "education"));
    const index = (row, section = row.section) => number(items(section).indexOf(row) + 1);
    const key = row => row.section + "/" + index(row);
    const lookup = (section, name) => items(section).find((row, i) =>
      Number(name) === i + 1 || matches(name, [row.id, row.title, shortNames[row.id]]));

    function whoami() {
      const step = Math.ceil(cat[0].length / width());
      cat.filter((_, i) => i % step === 0).forEach(line =>
        console.log([...line].filter((_, i) => i % step === 0).join("").trimEnd()));
      print();
      print(intro[0]);
      branch([lookup("education", "miami-university-degree").title,
        "USN Officer Candidate School · " + lookup("timeline", "united-states-navy-officer-candidate").date,
        origin + "/resume/", contact]);
    }
    function help() {
      heading("hah.dev / offline portfolio");
      print("Use a title, a short name or a record number. Paths stay inside this portfolio.");
      print();
      branch(["ls   ·   pwd   ·   cd tools   ·   cd ..   ·   cd /",
        "whoami   ·   cat readme.md   ·   cat resume",
        "ls workbench   ·   cat workbench/continuity",
        "follow evidence   ·   open 2   ·   unfollow",
        "ls projects/ --tag=systems   ·   man lattice   ·   inspect fog-of-sea",
        "cat timeline   ·   cat education   ·   cat skills/state-modeling",
        "ls tools   ·   cat tools/vscodium   ·   cat provisions/scent",
        "ls shelf   ·   cat shelf/01   ·   cat writing   ·   cat about/01",
        'grep "estonia" resume   ·   grep "black tea" tools',
        "Tab to complete   ·   ↑ ↓ history   ·   clear   ·   exit"]);
    }

    function listProjects(tag) {
      const lines = projectTree(tag);
      if (!lines.length) print("No projects match this tag.");
      const entries = lines.flatMap(line => line.entries).sort((a,b) => b.publication.value.localeCompare(a.publication.value));
      branch(entries.map(p => index(lookup("projects", p.id)) + "  " + p.publication.value + "  " + p.name));
      print();
      print("Tags · systems · " + thoughts.map(t => t.id).join(" · "));
      print("Try cat workbench/continuity for all connections to one question.");
    }
    function showLine(id) {
      const line = thoughts.find(item => item.id === id);
      heading(line.question);
      for (const [section, ids] of [["projects", line.projectIds], ["timeline", line.experienceIds]]) {
        print();
        heading(section + "/");
        branch(ids.map(id => {
          const row = lookup(section, id);
          return index(row, section) + "  " + row.title;
        }));
      }
    }
    let following;
    const stopRecord = stop => lookup("projects", stop.id) ?? lookup("timeline", stop.id);
    function follow(name) {
      const choice = lookup("workbench", name);
      const line = name ? thoughts.find(item => item.id === choice?.id) : following;
      if (!line) return list("workbench");
      following = line;
      heading(line.question);
      const labels = line.stops.map(({ date, label }, i) => number(i + 1) + "  " + date + "  " + label);
      const column = Math.max(...labels.map(label => label.length)) + 2;
      const inline = column + "├─ cat education/00".length <= width();
      line.stops.forEach((stop, i) => {
        const last = i === line.stops.length - 1;
        const command = "cat " + key(stopRecord(stop));
        print(inline ? labels[i].padEnd(column) + command : labels[i], last ? "└─ " : "├─ ");
        if (!inline) print(command, last ? "   " : "│  ");
      });
      if (interactive) print("open 1   ·   follow to list again   ·   unfollow");
    }
    function projectDetails(p) {
      heading(p.name + " · " + p.publication.label);
      print(p.summary[1] && !["lattice","fog-of-sea"].includes(p.id) ? p.summary[1] : p.summary[0]);
      print();
      if (p.id === "lattice") {
        heading("Architecture · Lattice");
        print("Claims + proposed wording → meaning checks → tone and style");
        heading("Text to Lattice");
        branch(["Browser → writer confirms a passage", "API Worker → origin, size and quota checks",
          "Hugging Face → OpenRouter → Qwen drafts, Llama reviews", "Server → checks meaning and decides what to return"]);
        heading("Security model");
        print("Only the API Worker holds the provider credential. External services process confirmed text under their own policies. Keep sensitive material out of the demo.");
        print();
      } else if (p.id === "fog-of-sea") {
        heading("Architecture");
        branch(["Scenario → objectives and constraints", "Orders + game state → weighted outcomes",
          "Committed draw → deterministic turn resolution", "Tactical plot → observations and debrief"]);
        heading("Security model");
        print("Play stays in the browser. Optional local saves are unencrypted. The game validates imported files before replacing the current session.");
        print();
      }
      if (p.technologies.length) print(p.technologies.join(" · "));
      print(link(p.canonicalPath));
      const links = new Map();
      for (const [label, href] of p.links) links.set(href, [...(links.get(href) || []), label]);
      branch([...links].map(([href, labels]) => labels.join(" / ") + " · " + href));
    }
    function skillProof([label, proof]) {
      heading(label);
      for (const { title, artifact, sourceTitle, basis, note, url } of proof) {
        print();
        print([title, artifact ?? sourceTitle].filter(Boolean).join(" · "));
        if (basis === "technology") print("Listed technology");
        if (note) print(note);
        print(url);
      }
    }
    function detail(row) {
      if (row.section === "workbench") return showLine(row.id);
      if (row.section === "projects") return projectDetails(projects.find(p => p.id === row.id));
      heading(row.section === "shelf" ? row.title : [row.title, row.date].filter(Boolean).join(" · "));
      branch(row.fields);
      print(link(row.href));
    }
    function list(section, full, tag = "") {
      if (!section) return branch(["readme.md", "workbench/", "resume/", "projects/", "tools/", "shelf/", "writing/", "about/"]);
      if (section === "resume") {
        if (!full) return branch(["projects/", "timeline/", "education/", "skills/"]);
        section = "timeline";
      }
      if (section === "projects") return listProjects(tag);
      const rows = items(section);
      if (section === "shelf") print(shelfNotice);
      if (section === "about") print(intro[1]);
      if (full && ["provisions", "writing", "about", "skills", "tools"].includes(section)) {
        rows.forEach(row => {
          heading(row.title);
          branch(row.fields);
          if (["writing","tools"].includes(section)) print(link(row.href));
          print();
        });
      } else {
        branch(rows.map(row => {
          const meta = ["education","timeline"].includes(section) ? row.date.replace(/(\w{3})\w+(?= \d{4})/g, "$1")
            : section === "workbench" || (section === "tools" && row.id !== "social") ? row.fields[0] : "";
          return index(row, section) + "  " + [row.title, meta].filter(Boolean).join(" · ");
        }));
      }
      if (section === "tools") print("provisions/   ·   cat provisions or cat provisions/scent");
      if (section === "skills") print("Trace a skill with cat skills/state-modeling or cat skills/threat-modeling.");
      if (section === "workbench") print("Try follow evidence, follow 01 or cat workbench/01.");
      if (section === "shelf") print("Read a record with cat shelf/01.");
      if (section === "writing") print("All essays · " + projects.find(p => p.id === "medium").links[0][1]);
    }

    const directories = new Set(["", "resume", ...records.map(row => row.section)]);
    const aliases = new Map([["home",""], ["index",""], ["experience","timeline"], ["lines","workbench"]]);
    let cwd = "/", previous = "/";
    // Use a literal directory or a path from the root, e.g. cd tools then cat provisions/scent.
    function resolve(input) {
      const pathName = input.replace(/^~(?=\/|$)/, "/");
      const head = pathName.split("/")[0];
      const child = (cwd === "/resume" && ["projects","timeline","education","skills"].includes(head))
        || (cwd === "/tools" && head === "provisions");
      const fromRoot = !child && (directories.has(head) || aliases.has(head) || /^readme(\.md)?$/.test(head));
      const place = path.resolve(fromRoot ? "/" : cwd, pathName || ".");
      const flat = place.slice(1).replace(/^resume\/(?=projects|timeline|education|skills)/, "")
        .replace(/^tools\/(?=provisions)/, "");
      const [first, ...rest] = flat.split("/");
      return { place, section: aliases.get(first) ?? first, name: rest.join("/") };
    }
    function read(target, full, tag) {
      if (/^\/?(readme(\.md)?|whoami)$/.test(target)) return whoami();
      let { section, name } = resolve(target || ".");
      if (!directories.has(section)) { name = target; section = ""; }
      if (!name) return list(section, full, tag);
      if (section === "skills" || !section) {
        const proof = evidence.find(([label]) => matches(name, [label]));
        if (proof) return skillProof(proof);
      }
      if (name === "text-to-lattice") name = "lattice";
      const row = section ? lookup(section, name) : records.find(item => matches(name, [item.id, item.title, shortNames[item.id]]));
      if (row) return detail(row);
      if (section === "projects" && lookup("workbench", name)) return showLine(lookup("workbench", name).id);
      print("No such entry. Use ls to find a title or number.");
    }
    function grep(args) {
      if (args[0] === "-i") args.shift();
      const [term, scope = "."] = args;
      if (!term || args.length > 2) return print('Try grep "black tea" tools. Quote phrases with spaces.');
      const { section, name } = resolve(scope);
      const hits = searchRecords(term, section || "all").filter(row => !name || lookup(section, name)?.id === row.id);
      if (!hits.length) return print("No matches. Try grep with a shorter phrase or a different directory.");
      hits.forEach(row => {
        const record = lookup(row.section, row.id);
        print(key(record) + "  " + row.title, "", term);
        if (row.match !== row.title) print(row.match, "└─ ", term);
      });
    }

    const history = [];
    let rl;
    function run(parts) {
      const [verb, ...args] = parts.map(word => normalizeLiteral(word).replace(/[\p{Cc}\p{Cf}]/gu, "").slice(0, 512));
      if (!verb) return;
      if (["exit","quit"].includes(verb)) return false;
      if (verb === "clear") {
        history.length = 0;
        if (rl?.history) rl.history.length = 0;
        if (tty) console.clear();
        return;
      }
      if (verb === "history") return branch(history);
      history.push([verb,...args].join(" "));
      if (history.length > 30) history.shift();
      const arg = args.join(" ");
      if (["help","?","--help","-h"].includes(verb)) return help();
      if (verb === "follow") return follow(arg);
      if (verb === "unfollow") { following = undefined; return; }
      if (verb === "open") {
        if (!following) return print("Choose a line first with follow evidence or ls workbench.");
        const stop = /^\d+$/.test(arg) && following.stops[Number(arg) - 1];
        if (!stop) return print("Choose a stop from 1 to " + following.stops.length + ".");
        if (stop.reading) print(stop.reading);
        return detail(stopRecord(stop));
      }
      if (verb === "pwd") return print(cwd);
      if (verb === "cd") {
        const dest = resolve(arg === "-" ? previous : arg || "/");
        if (dest.name || !directories.has(dest.section)) return print("No such directory. Try ls /.");
        [cwd, previous] = [dest.place, cwd];
        if (!rl) print(cwd);
        return;
      }
      if (verb === "grep") return grep(args);
      if (verb === "ls") {
        const flag = args.find(word => word.startsWith("--tag="));
        return read(args.filter(word => word !== flag).join(" ") || (flag ? "projects" : "."), false, flag?.slice(6));
      }
      if (["inspect", "man"].includes(verb)) {
        if (!arg) return print("Choose a project from ls projects/.");
        if (lookup("projects", arg) || arg === "text-to-lattice") return read("projects/" + arg, true);
        return read(arg, true);
      }
      if (verb === "cat") return read(arg || "readme.md", true);
      if (verb === "whoami") return whoami();
      if (directories.has(verb.replace(/\/$/, ""))) return read(verb, true);
      print("Unknown command. Type help to see the list.");
    }
    const tokenize = line => [...normalizeLiteral(line.slice(0, 512)).matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)]
      .map(match => match[1] ?? match[2] ?? match[3]);
    if (process.argv.length > 2) return run(process.argv.length === 3 ? tokenize(process.argv[2]) : process.argv.slice(2));
    function complete(line) {
      const word = line.split(/\s+/).pop();
      const { section } = resolve(word.includes("/") ? path.dirname(word) : ".");
      const options = !line.includes(" ") ? ["ls","cd","pwd","cat","whoami","inspect","man","grep","follow","open","unfollow","clear","history","exit","help"]
        : line.startsWith("follow ") ? thoughts.map(item => normalizeLiteral(item.title))
        : line.startsWith("open ") ? following?.stops.map((_, i) => String(i+1)) ?? []
        : [...directories].filter(Boolean).map(dir => dir + "/").concat("readme.md", items(section).map(row => row.id));
      const prefix = word.slice(0, word.lastIndexOf("/") + 1);
      return [options.map(item => prefix + item).filter(item => item.startsWith(word)), word];
    }
    const prompt = () => {
      const location = cwd === "/" ? "~" : "~" + cwd;
      const split = cwd === "/" ? 1 : location.lastIndexOf("/") + 1;
      const held = following ? faint(" · " + following.title) : "";
      rl.setPrompt(faint(location.slice(0, split)) + strong(location.slice(split)) + held + " $ ");
      rl.prompt();
    };
    rl = createInterface({input:process.stdin, output:process.stdout, terminal:tty, completer:complete, historySize:30});
    if (tty) {
      heading("hah.dev / Hayden Howard   ·   offline");
      print("Type whoami for an introduction, ls to browse or help for examples.");
      print();
      prompt();
    }
    rl.on("line", line => {
      if (rl.closed) return;
      if (run(tokenize(line)) === false) return rl.close();
      if (tty) { print(); prompt(); }
    });
    rl.on("SIGINT", () => rl.close());
  };
}
