import { person } from "./siteContent.js";

// The web page and the native Terminal use the same small reading list.
export const essays = [
  {
    id: "navy-ocs",
    title: "I went to Navy OCS and came home to sleep on the floor",
    href: person.profiles[1] + "/i-went-to-navy-ocs-and-came-home-to-sleep-on-the-floor-9b10595a978e",
  },
  {
    id: "habit-of-command",
    title: "The Habit of Command",
    href: person.profiles[1] + "/the-habit-of-command-074e34391987",
  },
  {
    id: "jodie-landon",
    title: "Why Jodie Landon Reading Robert Greene Is Sensible",
    href: person.profiles[1] + "/why-jodie-landon-reads-robert-greene-41c8fa7fc9a2",
  },
];

export const documents = [
  {
    id: "service-blueprint", title: "Text to Lattice", kind: "Service blueprint",
    href: "/documentation/text-to-lattice/text-to-lattice-service-blueprint.html",
  },
  {
    id: "operations", title: "IN KEEPING", kind: "Operations runbook",
    href: "https://github.com/howardhayden/inkeeping/blob/main/docs/OPERATIONS.md",
  },
  {
    id: "csd-matrix", title: "CHORUS", kind: "CSD matrix",
    href: "https://github.com/howardhayden/chorus/blob/main/docs/CSD-MATRIX.md",
  },
];
