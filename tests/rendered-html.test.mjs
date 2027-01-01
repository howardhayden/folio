import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  ASCII_ANATOMY,
  ASCII_COLUMNS,
  ASCII_GAZE_ANCHOR,
  ASCII_INTERACTION_TIMING,
  ASCII_MINI_BAT_PATTERN,
  ASCII_POSES,
  ASCII_ROWS,
  ASCII_SEQUENCES,
  asciiPortrait,
  classifyAsciiPoint,
  createAsciiBatSequence,
  createAsciiFrames,
  createAsciiMotionClock,
  createAsciiTargetedBatFrames,
  directionForAsciiPoint,
  normalizeAsciiArt,
  validateAsciiCharacterDefinition,
} from "../app/components/asciiCharacter.js";
import { ASCII_CAT_DRAWING_DESCRIPTION, DRAWING_COLUMNS, DRAWING_ROWS } from "../app/components/catDrawing.js";
import { REST_POSE } from "../app/components/catMotion.js";
import { renderCatFrame } from "../app/components/catRenderer.js";
import {
  arrangeShelfPapers,
  filterShelfPapers,
  shuffleShelfPapers,
} from "../app/shelf/shelfLogic.js";
import { papers, tools } from "../app/data.ts";
import { projects } from "../app/resume/projects.js";
import { verifyReleaseStatusState } from "../scripts/verify-text-to-lattice-release.mjs";

const releaseRegister = JSON.parse(await readFile(new URL("../docs/text-to-lattice/TEXT-TO-LATTICE-RELEASE-REGISTER.json", import.meta.url), "utf8"));
const releaseState = verifyReleaseStatusState(releaseRegister);

const BAT_DIRECTIONS = ["left", "right", "upper-left", "upper-right"];
const TAIL_POSITIONS = ["left", "left-mid", "center", "right-mid", "right"];
const TAIL_PHASES = [
  "center",
  "left-mid",
  "left",
  "left-mid",
  "center",
  "right-mid",
  "right",
  "right-mid",
];
const TAIL_DURATIONS = [1100, 500, 800, 520, 900, 540, 860, 560];

function occupiedBounds(frame, maximumColumn = ASCII_COLUMNS - 1) {
  const occupied = [];
  for (const [row, line] of frame.split("\n").entries()) {
    for (let column = 0; column <= maximumColumn; column += 1) {
      if (line[column] !== " ") occupied.push({ row, column });
    }
  }
  assert.ok(occupied.length > 0, "frame contains visible cat ink");
  const top = Math.min(...occupied.map(({ row }) => row));
  const right = Math.max(...occupied.map(({ column }) => column));
  const bottom = Math.max(...occupied.map(({ row }) => row));
  const left = Math.min(...occupied.map(({ column }) => column));
  return {
    top,
    right,
    bottom,
    left,
    width: right - left + 1,
    height: bottom - top + 1,
  };
}

function crop(frame, top, right, bottom, left) {
  return frame
    .split("\n")
    .slice(top, bottom + 1)
    .map((line) => line.slice(left, right + 1))
    .join("\n");
}

function hasInkPath(lines, start, end, bounds) {
  const pending = [start];
  const visited = new Set();
  while (pending.length > 0) {
    const point = pending.pop();
    const key = `${point.row}:${point.column}`;
    if (visited.has(key)) continue;
    visited.add(key);
    if (point.row === end.row && point.column === end.column) return true;
    for (let rowOffset = -1; rowOffset <= 1; rowOffset += 1) {
      for (let columnOffset = -1; columnOffset <= 1; columnOffset += 1) {
        if (rowOffset === 0 && columnOffset === 0) continue;
        const row = point.row + rowOffset;
        const column = point.column + columnOffset;
        if (row < bounds.top || row > bounds.bottom || column < bounds.left || column > bounds.right) {
          continue;
        }
        if (lines[row][column] !== " ") pending.push({ row, column });
      }
    }
  }
  return false;
}

function coreHash(frame) {
  const core = frame.split("\n").map((line) => line.slice(0, 64)).join("\n");
  return createHash("sha256").update(core).digest("hex");
}

async function loadWorker() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: handler } = await import(workerUrl.href);

  return handler;
}

async function render(pathname) {
  const handler = await loadWorker();

  const response = await handler(
    new Request(`http://localhost${pathname}`, {
      headers: { accept: "text/html" },
    }),
  );

  return { response, html: await response.text() };
}

function semanticMainText(sourceHtml) {
  const documentHtml = sourceHtml.split('<script id="_R_">')[0];
  const main = documentHtml.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] ?? "";
  return main
    .replace(/<pre\b[\s\S]*?<\/pre>/gi, "")
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, "")
    .replace(/<style\b[\s\S]*?<\/style>/gi, "")
    .replace(/<script\b[\s\S]*?<\/script>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#xA0;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

test("validates every authored ASCII pose without changing frame geometry", () => {
  assert.equal(validateAsciiCharacterDefinition(asciiPortrait), true);

  const frames = createAsciiFrames(asciiPortrait);
  assert.equal(Object.keys(frames).length, Object.keys(ASCII_POSES).length);

  for (const [poseName, frame] of Object.entries(frames)) {
    const lines = frame.split("\n");
    assert.equal(lines.length, ASCII_ROWS, poseName);
    assert.ok(
      lines.every((line) => line.length === ASCII_COLUMNS),
      `${poseName} preserves ${ASCII_COLUMNS} columns`,
    );
  }
});

test("authors tracking, batting, and settling sequences for all four directions", () => {
  const expected = [...BAT_DIRECTIONS].sort();

  assert.ok(ASCII_SEQUENCES.idle.length >= 3, "idle rest includes a tail cycle");
  assert.deepEqual(
    ASCII_SEQUENCES.idle.map(({ pose }) =>
      pose === "loaf-center" ? "center" : pose.replace("loaf-tail-", "")),
    TAIL_PHASES,
  );
  assert.deepEqual(ASCII_SEQUENCES.idle.map(({ durationMs }) => durationMs), TAIL_DURATIONS);
  for (const phase of ["track", "bat", "retract", "settle"]) {
    assert.deepEqual(Object.keys(ASCII_SEQUENCES[phase]).sort(), expected, phase);
    for (const direction of BAT_DIRECTIONS) {
      assert.ok(ASCII_SEQUENCES[phase][direction].length > 0, `${phase}.${direction}`);
      if (phase === "track") {
        assert.deepEqual(
          ASCII_SEQUENCES.track[direction].map(({ pose }) =>
            pose.replace(`track-${direction}-`, "").replace("-tail", "")),
          TAIL_PHASES,
        );
        assert.deepEqual(
          ASCII_SEQUENCES.track[direction].map(({ durationMs }) => durationMs),
          TAIL_DURATIONS,
        );
      }
    }
  }
});

test("keeps follow, cooldown, and the independent tail phase on a deterministic clock", () => {
  const clock = createAsciiMotionClock(100);
  assert.equal(clock.tailPhaseIndex, 0);
  assert.equal(clock.nextTailAt, 1200);
  assert.equal(clock.advanceTail(1199), 0);
  assert.equal(clock.advanceTail(1200), 1);
  assert.equal(clock.tailPhaseIndex, 1);
  assert.equal(clock.nextTailAt, 1700);

  assert.equal(clock.freezeTail(1300), 400);
  assert.equal(clock.advanceTail(5000), 0, "batting freezes both tail pose and phase direction");
  assert.equal(clock.tailPhaseIndex, 1);
  assert.equal(clock.resumeTail(5000), 5400);
  assert.equal(clock.advanceTail(5399), 0);
  assert.equal(clock.advanceTail(5400), 1);
  assert.equal(clock.tailPhaseIndex, 2, "tail resumes at the adjacent left apex phase");

  clock.resetTail(0, 3);
  assert.equal(clock.advanceTail(519), 0);
  assert.equal(clock.advanceTail(520), 1);
  assert.equal(clock.tailPhaseIndex, 4, "returning left-mid continues toward center");
  const nearDueClock = createAsciiMotionClock(0);
  assert.equal(nearDueClock.freezeTail(1099), 1);
  assert.equal(nearDueClock.resumeTail(2000), 2180, "settling leaves 180ms before tail motion resumes");

  assert.equal(clock.refreshFollow(1000), 3000);
  assert.equal(clock.followExpired(2999), false);
  assert.equal(clock.refreshFollow(2500), 4500, "outside motion refreshes without touching the tail");
  assert.equal(clock.tailPhaseIndex, 4);
  assert.equal(clock.followExpired(4499), false);
  assert.equal(clock.followExpired(4500), true);

  assert.equal(clock.batCoolingDown(0), false);
  clock.markBatEnded(500);
  assert.equal(clock.batCoolingDown(1599), true);
  assert.equal(clock.batCoolingDown(1600), false, "cooldown is measured from recoil completion");
});

test("classifies the foreshortened cat, glass contacts, and pointer direction", () => {
  const lines = normalizeAsciiArt(asciiPortrait);
  const frames = createAsciiFrames(asciiPortrait);
  const rightTail = frames["loaf-tail-right"].split("\n");

  assert.equal(classifyAsciiPoint(lines, 23, 28), "paw");
  assert.equal(classifyAsciiPoint(lines, 23, 40), "paw");
  assert.equal(classifyAsciiPoint(lines, 17, 22), "cat");
  assert.equal(classifyAsciiPoint(rightTail, 22, 69), "cat");
  assert.equal(classifyAsciiPoint(lines, 0, 0), "blank");
  assert.equal(classifyAsciiPoint(lines, 33, 69), "blank");
  assert.deepEqual(ASCII_GAZE_ANCHOR, { row: 20, column: 21 });
  assert.equal(directionForAsciiPoint(17, 20), "upper-left");
  assert.equal(directionForAsciiPoint(17, 21), "upper-right");
  assert.equal(directionForAsciiPoint(18, 20), "left");
  assert.equal(directionForAsciiPoint(18, 21), "right");
});

test("maps pointer movement beyond the ASCII frame so the lowered head follows departure", () => {
  assert.equal(directionForAsciiPoint(-12, -20), "upper-left");
  assert.equal(directionForAsciiPoint(-12, ASCII_COLUMNS + 20), "upper-right");
  assert.equal(directionForAsciiPoint(ASCII_ROWS + 12, -20), "left");
  assert.equal(directionForAsciiPoint(ASCII_ROWS + 12, ASCII_COLUMNS + 20), "right");
});

test("keeps a low procedural loaf above the glass while the rump-rooted tail swishes", () => {
  const frames = createAsciiFrames(asciiPortrait);
  const resting = frames["loaf-center"].split("\n");
  const silhouette = occupiedBounds(frames["loaf-center"]);
  const torso = occupiedBounds(frames["loaf-center"], 64);
  assert.equal(resting[ASCII_ANATOMY.loafPaws.left.row][ASCII_ANATOMY.loafPaws.left.column], "K");
  assert.equal(resting[ASCII_ANATOMY.loafPaws.right.row][ASCII_ANATOMY.loafPaws.right.column], "K");
  assert.ok(silhouette.width >= 54, "the full silhouette is visibly elongated");
  assert.ok(silhouette.height <= 15, "the loaf stays vertically compressed");
  assert.ok(silhouette.width / silhouette.height >= 3.6, "the loaf cannot regress to a circle");
  assert.ok(silhouette.top >= 11 && silhouette.bottom <= 24, "the cat rests low in the frame");
  assert.ok(torso.width / torso.height >= 3.3, "the torso stays elongated without its tail");
  assert.ok(
    (frames["loaf-center"].match(/[MNXK0O]/g) ?? []).length > 150,
    "the cat is modeled with procedural tonal density",
  );
  const tailFrames = TAIL_POSITIONS.map((tail) =>
    frames[tail === "center" ? "loaf-center" : `loaf-tail-${tail}`]);
  assert.equal(new Set(tailFrames).size, TAIL_POSITIONS.length, "tail has five distinct positions");
  const rootCrops = tailFrames.map((frame) => crop(frame, 10, 63, 23, 51));
  assert.equal(new Set(rootCrops).size, 1, "tail swishes only beyond a stable rump and root");
  for (let first = 0; first < tailFrames.length; first += 1) {
    for (let second = first + 1; second < tailFrames.length; second += 1) {
      const a = tailFrames[first].split("\n");
      const b = tailFrames[second].split("\n");
      const differences = [];
      for (let row = 0; row < ASCII_ROWS; row += 1) {
        for (let column = 0; column < ASCII_COLUMNS; column += 1) {
          if (a[row][column] !== b[row][column]) differences.push({ row, column });
        }
      }
      assert.ok(differences.length >= 4 && differences.length <= 60, "tail-tip motion stays bounded");
      assert.ok(
        differences.every(({ row, column }) => row >= 11 && row <= 24 && column >= 64),
        "tail-tip motion stays distal and rump-hugging",
      );
    }
  }
  const ambientDuration = ASCII_SEQUENCES.idle.reduce(
    (total, { durationMs }) => total + durationMs,
    0,
  );
  assert.equal(ambientDuration, 5780, "tail completes a weighted out-and-back swish");
  assert.deepEqual(ASCII_ANATOMY.tail.sharedSpine, [
    { row: 15, column: 56 },
    { row: 15, column: 60 },
    { row: 16, column: 63 },
  ], "the tail wraps around the outside of the rump before its tip moves");
  assert.deepEqual(ASCII_ANATOMY.tail.paths, {
    left: [
      { row: 15, column: 65 }, { row: 13, column: 67 },
      { row: 12, column: 69 }, { row: 13, column: 68 },
    ],
    "left-mid": [
      { row: 15, column: 65 }, { row: 14, column: 66 },
      { row: 13, column: 68 }, { row: 14, column: 69 }, { row: 15, column: 68 },
    ],
    center: [
      { row: 16, column: 65 }, { row: 15, column: 67 },
      { row: 16, column: 69 }, { row: 17, column: 68 },
    ],
    "right-mid": [
      { row: 17, column: 65 }, { row: 19, column: 67 },
      { row: 20, column: 69 }, { row: 19, column: 68 },
    ],
    right: [
      { row: 18, column: 65 }, { row: 20, column: 67 },
      { row: 22, column: 69 }, { row: 21, column: 68 },
    ],
  });
  for (const [tail, tip] of Object.entries(ASCII_ANATOMY.tail.tips)) {
    const frameName = tail === "center" ? "loaf-center" : `loaf-tail-${tail}`;
    const lines = frames[frameName].split("\n");
    assert.notEqual(lines[tip.row][tip.column], " ", `${tail} tail retains a visible tip`);
    const terminalRun = [...lines[tip.row].slice(66, 70)].filter((character) => character !== " ");
    assert.ok(terminalRun.length <= 3, `${tail} tail tapers instead of ending in a block`);
    assert.ok(lines.some((line) => line[69] !== " "), `${tail} tail reaches the outer column`);
    const outerColumnRun = lines.slice(11, 24).filter((line) => line[69] !== " ").length;
    assert.ok(outerColumnRun <= 2, `${tail} tail touches the edge without forming a vertical bar`);
    assert.ok(
      hasInkPath(lines, ASCII_ANATOMY.tail.root, tip, { top: 11, right: 69, bottom: 23, left: 51 }),
      `${tail} tail remains connected from rump to curled tip`,
    );
    for (let row = 11; row <= 23; row += 1) {
      const distalRun = [...lines[row].slice(66, 70)].filter((character) => character !== " ");
      assert.ok(distalRun.length <= 3, `${tail} tail has no broad vertical terminal stack`);
    }
  }
  const phaseFrames = ASCII_SEQUENCES.idle.map(({ pose }) => frames[pose]);
  for (let phase = 0; phase < phaseFrames.length; phase += 1) {
    const current = phaseFrames[phase].split("\n");
    const next = phaseFrames[(phase + 1) % phaseFrames.length].split("\n");
    let changes = 0;
    for (let row = 0; row < ASCII_ROWS; row += 1) {
      for (let column = 0; column < ASCII_COLUMNS; column += 1) {
        if (current[row][column] !== next[row][column]) changes += 1;
      }
    }
    assert.ok(changes >= 4 && changes <= 40, `tail phase ${phase} moves through an adjacent shape`);
  }
  for (const frame of Object.values(frames)) {
    assert.doesNotMatch(frame, /\(@\)=====>|\(OOO\)/, "human rig is fully superseded");
    assert.doesNotMatch(
      frame,
      /[\\/@^"'()|_=<>-]|\.------\.|o {2}o {2}o/,
      "the cat uses tonal fur without line-art or facial-cartoon markers",
    );
  }
});

test("preserves the user-approved cat core while extending only the distal tail", () => {
  const frames = createAsciiFrames(asciiPortrait);
  const approvedCoreHashes = {
    "loaf-center": "dbf61cc625cbce6ff9ba78dac750e0ce08ddfe27412f9805c634019422cbcd44",
    "track-left-center-tail": "2a5784d41a159754d9e164ad16503992479f0e53dc8b38fb20995d171bd3fe62",
    "track-right-center-tail": "4f1bc32736e5b3977b041873efabf918fe21e5cd05f9755f56f5ebbffced91fd",
    "track-upper-left-center-tail": "c8bb869ea9d0edadfc29c9d190aa5b44bc86a58dea4eee730212b7b53af4e504",
    "track-upper-right-center-tail": "6fd8806245ff4f752784cba71ddbc0e6a2b1c42f5281879cccabd52c376cdf96",
  };
  for (const [poseName, approvedHash] of Object.entries(approvedCoreHashes)) {
    assert.equal(coreHash(frames[poseName]), approvedHash, `${poseName} retains columns 0–63 exactly`);
  }
});

test("integrates two small tapered ears into the lowered head contour", () => {
  const lines = createAsciiFrames(asciiPortrait)["loaf-center"].split("\n");
  for (const [side, ear] of Object.entries(ASCII_ANATOMY.ears)) {
    assert.notEqual(lines[ear.tip.row][ear.tip.column], " ", `${side} ear has a contour tip`);
    assert.notEqual(lines[ear.root.row][ear.root.column], " ", `${side} ear joins the head`);
    assert.ok(
      hasInkPath(lines, ear.tip, ear.root, {
        top: 12,
        right: ear.window.right,
        bottom: 17,
        left: ear.window.left,
      }),
      `${side} ear remains connected rather than floating`,
    );
    const tipWidth = [...lines[ear.tip.row].slice(ear.window.left, ear.window.right + 1)]
      .filter((character) => character !== " ").length;
    const rootWidth = [...lines[ear.root.row].slice(ear.window.left, ear.window.right + 1)]
      .filter((character) => character !== " ").length;
    assert.ok(
      tipWidth >= 1 && tipWidth <= ear.maximumTipWidth,
      `${side} ear tip stays within its foreshortened contour`,
    );
    assert.ok(rootWidth >= tipWidth, `${side} ear widens naturally into the head`);
  }
});

test("turns the whole featureless lowered head toward every pointer quadrant", () => {
  const frames = createAsciiFrames(asciiPortrait);
  const neutral = frames["loaf-tail-left"].split("\n");
  const headFrames = new Set();

  for (const direction of BAT_DIRECTIONS) {
    const anatomy = ASCII_ANATOMY.contact[direction];
    const tracking = frames[anatomy.gazePose].split("\n");
    let changedCells = 0;
    let boundaryChanges = 0;
    let neutralInk = 0;
    let trackingInk = 0;
    const changedRows = new Set();
    const changedColumns = new Set();
    const headRows = [];
    for (let row = ASCII_ANATOMY.head.top; row <= ASCII_ANATOMY.head.bottom; row += 1) {
      const slice = tracking[row].slice(ASCII_ANATOMY.head.left, ASCII_ANATOMY.head.right + 1);
      headRows.push(slice);
      for (let column = ASCII_ANATOMY.head.left; column <= ASCII_ANATOMY.head.right; column += 1) {
        if (neutral[row][column] !== " ") neutralInk += 1;
        if (tracking[row][column] !== " ") trackingInk += 1;
        if (tracking[row][column] !== neutral[row][column]) {
          changedCells += 1;
          changedRows.add(row);
          changedColumns.add(column);
          if ((tracking[row][column] === " ") !== (neutral[row][column] === " ")) {
            boundaryChanges += 1;
          }
        }
      }
    }
    assert.ok(changedCells >= 40, `${direction} visibly turns the whole lowered head mass`);
    assert.ok(changedRows.size >= 9, `${direction} turn spans the head vertically`);
    assert.ok(changedColumns.size >= 18, `${direction} turn spans the head laterally`);
    assert.ok(boundaryChanges >= 6, `${direction} changes the silhouette, not only fur texture`);
    assert.ok(
      Math.abs(trackingInk - neutralInk) / neutralInk <= 0.1,
      `${direction} preserves head volume while turning`,
    );
    const headFrame = headRows.join("\n");
    assert.match(headFrame, /^[ .,:;clodxkO0KXNM\n]+$/, `${direction} uses only tonal fur marks`);
    headFrames.add(headFrame);
  }

  assert.equal(headFrames.size, BAT_DIRECTIONS.length, "each direction has distinct head geometry");
});

test("bats from an attached foreleg with a compact glass contact", () => {
  const frames = createAsciiFrames(asciiPortrait);
  for (const direction of BAT_DIRECTIONS) {
    const anatomy = ASCII_ANATOMY.contact[direction];
    const contactLines = frames[anatomy.pose].split("\n");
    assert.equal(contactLines[anatomy.paw.row][anatomy.paw.column], "K", `${direction} contact pad`);
    assert.ok(
      ASCII_SEQUENCES.bat[direction].some(({ pose }) => pose === anatomy.pose),
      `${direction} contact is part of its bat`,
    );
    const shoulderSide = direction.endsWith("left") ? "left" : "right";
    const shoulder = ASCII_ANATOMY.shoulders[shoulderSide];
    assert.match(
      contactLines[shoulder.row][shoulder.column],
      /[.,:;clodxkO0KXNM]/,
      `${direction} limb remains attached through tonal fur`,
    );
  }
});

test("places each bat contact at the pointer instead of a fixed quadrant endpoint", () => {
  const targets = [
    { row: 0, column: 0 },
    { row: 0, column: ASCII_COLUMNS - 1 },
    { row: ASCII_ROWS - 1, column: 0 },
    { row: ASCII_ROWS - 1, column: ASCII_COLUMNS - 1 },
    { row: 0, column: 34 },
    { row: 17, column: 0 },
    { row: 17, column: ASCII_COLUMNS - 1 },
    { row: ASCII_ROWS - 1, column: 34 },
    { row: 8, column: 14 },
    { row: 12, column: 50 },
    { row: 21, column: 18 },
    { row: 25, column: 54 },
  ];

  for (const target of targets) {
    const direction = directionForAsciiPoint(target.row, target.column);
    const frames = createAsciiTargetedBatFrames(
      asciiPortrait,
      direction,
      target.row,
      target.column,
    );
    const contact = frames[`bat-${direction}-contact`].split("\n");
    assert.equal(contact[target.row][target.column], "K", `${direction} reaches the pointer`);
    for (const [poseName, frame] of Object.entries(frames)) {
      const lines = frame.split("\n");
      assert.equal(lines.length, ASCII_ROWS, `${poseName} preserves target-frame rows`);
      assert.ok(lines.every((line) => line.length === ASCII_COLUMNS), `${poseName} preserves columns`);
    }
    const miniContact = frames[`bat-${direction}-mini-contact`].split("\n");
    let nearbyMiniContact = false;
    for (let row = Math.max(0, target.row - 2); row <= Math.min(ASCII_ROWS - 1, target.row + 2); row += 1) {
      for (let column = Math.max(0, target.column - 2);
        column <= Math.min(ASCII_COLUMNS - 1, target.column + 2);
        column += 1) {
        if (miniContact[row][column] === "K") nearbyMiniContact = true;
      }
    }
    assert.ok(nearbyMiniContact, `${direction} mini contact stays within two cells of the pointer`);
  }
});

test("keeps the tail planted while every directional paw bats and settles", () => {
  for (const direction of BAT_DIRECTIONS) {
    for (const tail of TAIL_POSITIONS) {
      const frames = createAsciiTargetedBatFrames(asciiPortrait, direction, 30, 35, tail);
      const tailCrops = Object.values(frames).map((frame) => crop(frame, 10, 69, 20, 51));
      assert.equal(
        new Set(tailCrops).size,
        1,
        `${direction} bat freezes the ${tail} tail through recoil and settle`,
      );
    }
  }
});

test("builds readable deterministic bats with zero through three natural follow-up taps", () => {
  assert.deepEqual([...new Set(ASCII_MINI_BAT_PATTERN)].sort(), [0, 1, 2, 3]);
  assert.equal(ASCII_MINI_BAT_PATTERN[0], 0, "the first interaction is a clean single bat");
  assert.deepEqual(ASCII_INTERACTION_TIMING, {
    movementThreshold: 16,
    dwellMs: 520,
    cooldownMs: 1100,
    followMs: 2000,
    settleMs: 190,
  });

  for (const direction of BAT_DIRECTIONS) {
    for (let ordinal = 0; ordinal < ASCII_MINI_BAT_PATTERN.length; ordinal += 1) {
      const sequence = createAsciiBatSequence(direction, ordinal);
      assert.deepEqual(
        sequence,
        createAsciiBatSequence(direction, ordinal),
        `${direction}.${ordinal} is deterministic`,
      );
      assert.equal(sequence[0].pose, `bat-${direction}-ready`);
      assert.equal(sequence.at(-1).pose, `bat-${direction}-recoil`);
      assert.deepEqual(
        sequence.slice(0, 3).map(({ durationMs }) => durationMs),
        [105, 115, 165],
        `${direction}.${ordinal} keeps a readable ready/reach/contact cadence`,
      );
      assert.equal(sequence.at(-1).durationMs, 145, `${direction}.${ordinal} has a readable recoil`);
      assert.equal(
        sequence.filter(({ pose }) => pose.includes("contact")).length,
        1 + ASCII_MINI_BAT_PATTERN[ordinal],
        `${direction}.${ordinal} contact count`,
      );
      for (const { pose, durationMs } of sequence) {
        if (pose.endsWith("mini-in")) assert.ok(durationMs >= 80 && durationMs <= 100);
        if (pose.endsWith("mini-contact")) assert.ok(durationMs >= 95 && durationMs <= 115);
      }
      const totalDuration = sequence.reduce((total, { durationMs }) => total + durationMs, 0);
      assert.ok(totalDuration >= 530 && totalDuration <= 1115, `${direction}.${ordinal} stays readable`);
      for (let index = 1; index < sequence.length; index += 1) {
        assert.notEqual(sequence[index].pose, sequence[index - 1].pose, "adjacent paw poses differ");
      }
      const representativeTarget = ASCII_ANATOMY.contact[direction].paw;
      const representativeFrames = createAsciiTargetedBatFrames(
        asciiPortrait,
        direction,
        representativeTarget.row,
        representativeTarget.column,
      );
      for (let index = 1; index < sequence.length; index += 1) {
        assert.notEqual(
          representativeFrames[sequence[index].pose],
          representativeFrames[sequence[index - 1].pose],
          `${direction}.${ordinal} adjacent rendered paw frames differ`,
        );
      }
    }
  }
});

test("renders document metadata", async () => {
  const { response, html } = await render("/");

  assert.equal(response.status, 200);
  assert.match(
    response.headers.get("content-type") ?? "",
    /^text\/html\b/i,
  );
  assert.match(html, /<title>hah\.dev<\/title>/);
});

test("renders the ASCII character accessibly before client hydration", async () => {
  const { html } = await render("/");

  assert.match(html, /data-ascii-character="stately-cat-study"/);
  assert.match(html, /data-ascii-mode="idle"/);
  assert.match(html, /data-ascii-interaction="long-arm-batting"/);
  assert.doesNotMatch(html, /data-ascii-interaction="pointer-bat"/);
  assert.match(html, /role="img"/);
  assert.ok(html.includes(`aria-label="${ASCII_CAT_DRAWING_DESCRIPTION}"`));
  assert.match(html, /<pre[^>]*aria-hidden="true"/);
  assert.match(html, /<pre[^>]*style="[^"]*line-height:1\.05/);
});

test("keeps both cat text layers on a fixed-aspect row grid before hydration", async () => {
  const { html } = await render("/");
  const frame = renderCatFrame({ ...REST_POSE, tailPhase: 0 });
  const escape = (text) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#x27;");
  for (const [className, text] of [["ascii-cat-drawing", frame.body], ["ascii-cat-whiskers", frame.hair]]) {
    const pre = html.match(new RegExp(`<pre[^>]*class="${className}"[^>]*>([\\s\\S]*?)</pre>`));
    assert.ok(pre, className);
    assert.ok(pre[0].includes("display:grid"), `${className} uses row tracks, not accumulated line boxes`);
    assert.ok(pre[0].includes(`aspect-ratio:${DRAWING_COLUMNS} / ${DRAWING_ROWS * 1.73}`));
    assert.ok(pre[0].includes(`grid-template-rows:repeat(${DRAWING_ROWS}, minmax(0, 1fr))`));
    const rows = [...pre[1].matchAll(/<span[^>]*>([\s\S]*?)<\/span>/g)]
      .map((row) => row[1].replaceAll("<!-- -->", ""));
    assert.equal(rows.length, DRAWING_ROWS, className);
    assert.equal(rows.join(""), escape(text), `${className} retains the complete generated character grid`);
  }
});

test("the home heading gives the terminal edit a stable name and a static fallback", async () => {
  const { html } = await render("/");
  const heading = html.match(/<h1 id="home-title"[^>]*>.*?<\/h1>/su)?.[0];
  assert.ok(heading);
  assert.match(heading, /aria-label="Hayden Kiley \(née Howard\)"/u);
  assert.match(heading, /<span class="home-name-edit" aria-hidden="true">Hayden Howard<span class="terminal-caret"/u);
  assert.match(heading, /<span class="home-name-final">Hayden Kiley <small>\(née Howard\)/u);
});

test("renders legacy stateful views and stable canonical route documents", async () => {
  const states = [
    ["/", "home", "Hayden Kiley"],
    ["/?view=resume", "resume", "Resume"],
    ["/?view=tools", "tools", "Tools"],
    ["/?view=shelf", "shelf", "Shelf"],
  ];

  for (const [pathname, view, heading] of states) {
    const { response, html } = await render(pathname);
    assert.equal(response.status, 200, pathname);
    const title = view === "home" ? '.*?<span class="home-name-final">' : "[^<]*";
    assert.match(html, new RegExp(`<h1[^>]*>${title}${heading}`, "i"), pathname);
    assert.match(html, /data-portfolio-shell="true"/, `${pathname} index shell`);
    assert.match(html, new RegExp(`data-active-view="${view}"`), `${pathname} active state`);
    assert.match(html, new RegExp(`<main[^>]*data-page-view="${view}"`), `${pathname} view identity`);
  }

  for (const [pathname, view] of [["/resume/", "resume"], ["/tools/", "tools"], ["/shelf/", "shelf"]]) {
    const { response, html } = await render(pathname);
    assert.equal(response.status, 200, `${pathname} is a stable canonical document`);
    assert.match(html, new RegExp(`<main[^>]*data-page-view="${view}"`), `${pathname} has a semantic main landmark`);
    assert.match(html, new RegExp(`<link rel="canonical" href="https://hah\\.dev${pathname}"`), `${pathname} declares itself canonical`);
  }
});

test("keeps progressive state navigation backed by crawlable canonical links", async () => {
  const states = [
    ["/", "Home"],
    ["/?view=resume", "Resume"],
    ["/?view=tools", "Tools"],
    ["/?view=shelf", "Shelf"],
  ];
  const expectedLinks = [
    ["/", "Home"],
    ["/resume/", "Resume"],
    ["/tools/", "Tools"],
    ["/shelf/", "Shelf"],
  ];

  for (const [pathname, currentLabel] of states) {
    const { html } = await render(pathname);
    assert.match(html, /class="navbar navbar-expand navbar-light bg-light site-header"/);
    assert.match(html, /<a class="navbar-brand" href="\/">HAH<\/a>/);
    assert.equal((html.match(/aria-current="page"/g) ?? []).length, 1, `${pathname} has one current view`);
    assert.match(
      html,
      new RegExp(`<a class="nav-link" href="[^"]*" aria-current="page"><span class="signal-fuzz signal-fuzz--nav">${currentLabel}</span>`),
      `${pathname} identifies ${currentLabel}`,
    );
    const renderedLinks = [...html.matchAll(
      /<a class="nav-link" href="(\/|\/(?:resume|tools|shelf)\/)"(?: aria-current="page")?><span class="signal-fuzz signal-fuzz--nav">(Home|Resume|Tools|Shelf)<\/span>/g,
    )].map((match) => [match[1], match[2]]);
    assert.deepEqual(renderedLinks, expectedLinks, `${pathname} retains the four state links in order`);
    assert.equal(
      (html.match(/class="signal-fuzz signal-fuzz--nav"/g) ?? []).length,
      currentLabel === "Shelf" ? 5 : 4,
      `${pathname} textures every green or gray navigation label`,
    );
    assert.doesNotMatch(
      html,
      /site-chrome|site-nav-map|branch-lead|branch-return|index-directory|Continue from the index/,
      `${pathname} contains no redesign shell`,
    );
  }

  const { html: resume } = await render("/?view=resume");
  assert.match(resume, /Hayden Howard’s experience, education, projects/);
  assert.match(resume, /<h1[^>]*>Resume<\/h1>/);

  const shellSource = await readFile(new URL("../app/components/PortfolioShell.tsx", import.meta.url), "utf8");
  const chromeSource = await readFile(new URL("../app/components/SiteChrome.tsx", import.meta.url), "utf8");
  assert.match(shellSource, /useState<PortfolioView>\(initialView\)/);
  assert.match(shellSource, /window\.addEventListener\("hashchange", synchronizeView\)/);
  assert.match(shellSource, /window\.addEventListener\("popstate", synchronizeView\)/);
  assert.match(shellSource, /const navigateToView = useCallback\(\(route: SiteRouteKey, event: ReactMouseEvent<HTMLAnchorElement>\) => \{/);
  assert.match(
    shellSource,
    /event\.defaultPrevented[\s\S]*?event\.button !== 0[\s\S]*?event\.altKey[\s\S]*?event\.ctrlKey[\s\S]*?event\.metaKey[\s\S]*?event\.shiftKey[\s\S]*?\) return;[\s\S]*?event\.preventDefault\(\)/,
    "only an unmodified primary activation is upgraded into an in-page state change",
  );
  assert.match(shellSource, /window\.history\.pushState\(null, "", nextLocation\)/);
  assert.match(shellSource, /const nextLocation = event\.currentTarget\.getAttribute\("href"\)/);
  assert.match(shellSource, /setActiveView\(route\)/);
  assert.match(shellSource, /<ShelfExplorer papers=\{papers\} onNavigate=\{navigateToView\} \/>/);
  assert.match(shellSource, /<SiteHeader current=\{activeView\} onNavigate=\{navigateToView\} \/>/);
  assert.match(shellSource, /activeView === "resume" \? <ResumeView \/>/);
  assert.match(shellSource, /activeView === "tools" \? <ToolsView \/>/);
  assert.match(shellSource, /activeView === "home" \? <HomeView follow=\{event => navigateToView\("resume", event\)\} \/>/);
  assert.doesNotMatch(chromeSource, /next\/link/);
  assert.match(chromeSource, /<a className="navbar-brand" href="\/"/);
  assert.match(chromeSource, /<a[\s\S]*?className="nav-link"[\s\S]*?href=\{route\.href\}/);
  assert.match(chromeSource, /href: "\/(?:resume|tools|shelf)\/"/);
  assert.match(
    chromeSource,
    /href=\{route\.href\}[\s\S]*?onClick=\{onNavigate \? \(event\) => onNavigate\(route\.key, event\) : undefined\}/,
    "canonical hrefs remain the no-JavaScript and modified-click destination while JavaScript may enhance ordinary activation",
  );
});

test("keeps legacy state content in parity with each canonical document", async () => {
  for (const [statePath, canonicalPath] of [
    ["/?view=resume", "/resume/"],
    ["/?view=tools", "/tools/"],
    ["/?view=shelf", "/shelf/"],
  ]) {
    const [{ html: stateHtml }, { html: canonicalHtml }] = await Promise.all([
      render(statePath),
      render(canonicalPath),
    ]);
    const stateText = semanticMainText(stateHtml);
    const canonicalText = semanticMainText(canonicalHtml);
    assert.ok(stateText.length > 100, `${statePath} has substantive source HTML`);
    assert.equal(canonicalText, stateText, `${canonicalPath} preserves the stateful view's authored main content`);
  }

  const css = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(css, /\.site-header\.bg-light \{[\s\S]*?background-color: transparent !important/);
  assert.match(
    css,
    /@media \(max-width: 991\.98px\) \{[\s\S]*?\.site-header \{[\s\S]*?display: grid;[\s\S]*?grid-template-columns: minmax\(0, 1fr\) auto minmax\(0, 1fr\)/,
    "mobile uses the same left-brand and centered-route navigation structure as desktop",
  );
  assert.match(
    css,
    /@media \(max-width: 991\.98px\) \{[\s\S]*?\.site-header \.navbar-nav \{[\s\S]*?flex-direction: row;[\s\S]*?gap: clamp/,
    "mobile keeps the route map as one centered horizontal group",
  );
  assert.match(
    css,
    /@media \(max-width: 991\.98px\) \{[\s\S]*?\.nav-link\[aria-current="page"\]::after \{[\s\S]*?height: 1px/,
    "mobile retains the desktop current-route underline",
  );
  assert.match(
    css,
    /@media \(max-width: 991\.98px\) \{[\s\S]*?\.dropdown \.dropdown-menu \{[\s\S]*?max-width: calc\(100vw - \(2 \* var\(--site-header-gutter\)\)\);[\s\S]*?overflow-y: auto;[\s\S]*?width: min\(20rem,/,
    "mobile Shelf search keeps every field inside a complete scrollable panel",
  );
  assert.match(css, /@media \(min-width: 992px\)[\s\S]*?\.site-header \{[\s\S]*?background-color: transparent !important/);
  assert.match(css, /grid-template-columns: minmax\(0, 1fr\) auto minmax\(0, 1fr\)/);
  assert.match(css, /\.site-header \.navbar-nav > \.dropdown \{[\s\S]*?position: absolute;[\s\S]*?right: var\(--site-header-gutter\)/);
  assert.match(css, /\.site-header \.navbar-nav > \.dropdown \{[\s\S]*?z-index: 2/);
  assert.match(css, /#ascii pre \{[\s\S]*?overflow: visible/);
  assert.match(css, /#ascii \{[\s\S]*?container-type: inline-size/);
  assert.match(css, /@media \(max-width: 991\.98px\) \{[\s\S]*?#ascii pre \{[\s\S]*?font-size: min\(14px, 2cqw\)/);
  assert.match(css, /@media \(min-width: 992px\) \{[\s\S]*?#ascii \{[\s\S]*?padding-inline: 15px 0/);
  const asciiSource = await readFile(new URL("../app/components/AsciiArt.tsx", import.meta.url), "utf8");
  assert.match(asciiSource, /desktopLayout = window\.matchMedia\("\(min-width: 992px\)"\)\.matches/);
  assert.match(asciiSource, /availableWidth = Math\.max\(0, host\.clientWidth \* 0\.98\)/);
  assert.match(asciiSource, /Math\.min\(14, \(availableWidth \/ referenceWidth\) \* 100\)/);
  assert.match(asciiSource, /pageSafeWidth = Math\.min\(availableWidth, pageBoundaryWidth\)/);
  assert.match(asciiSource, /pageSafeWidth[\s\S]*?intendedFontSize = \(container\.clientWidth \/ ASCII_COLUMNS\) \* 1\.82/);
  assert.match(asciiSource, /intendedFontSize \* Math\.min\(1, pageSafeWidth \/ intendedWidth\)/);
  assert.match(asciiSource, /observer\.observe\(host\)/);
  assert.match(
    css,
    /@media \(min-width: 992px\) \{[\s\S]*?\.container-vertical-center \{[\s\S]*?min-height: 100vh/,
    "the home hero retains its original full-height desktop composition",
  );
  assert.match(
    css,
    /\.container-vertical-center > \.row \{[\s\S]*?flex: 1 1 100%;[\s\S]*?width: 100%/,
    "the home text and cat use the full desktop composition instead of shrink-wrapping",
  );
  assert.doesNotMatch(
    css,
    /\.page-view \.container-vertical-center/,
    "the sprout shell must not compress the original home text or cat",
  );
  assert.match(css, /\.page-view:not\(\.page-view--home\) p,/);
  assert.doesNotMatch(
    css,
    /animation: page-view-sprout[^;]*\bboth\b/,
    "the completed sprout must not leave a transformed containing block around fixed modals",
  );
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.page-view \{[\s\S]*?animation: none/);
});

test("renders the exact nine-card Skill Stacks hierarchy with native Read More fallbacks", async () => {
  const { html } = await render("/?view=resume");
  const documentMarkup = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gu, "");
  const projectsIndex = html.indexOf('id="projects-title"');
  const skillStacksIndex = html.indexOf('id="skill-stacks-title"');
  const timelineIndex = html.indexOf(">Timeline</h2>");
  const expectedStacks = [
    {
      id: "systems-architecture",
      title: "Systems Architecture",
      items: [
        "Local-First Architecture",
        "Data Synchronization and Conflict Resolution",
        "API Integration and Boundary Design",
        "Streaming HTTP APIs (NDJSON)",
        "State Modeling",
        "Deterministic Simulation",
        "Multi-Agent Systems",
        "Requirements Engineering and Traceability",
      ],
      sections: [],
    },
    {
      id: "interaction-and-service-design",
      title: "Interaction and Service Design",
      items: [
        "Information Architecture",
        "Interaction Design",
        "Accessibility Engineering",
        "VoiceOver",
        "Service and Ecosystem Mapping",
      ],
      sections: [],
    },
    {
      id: "security-and-verification",
      title: "Security and Verification",
      items: [
        "Threat Modeling",
        "Content Security Policy (CSP)",
        "API Rate Limiting",
        "Input and Import Validation",
        "Adversarial Testing",
        "Regression Testing",
        "Failure-Mode and Recovery Testing",
        "Software Bill of Materials (SBOM)",
      ],
      sections: [{ label: "Tools", items: ["Playwright", "axe-core", "CodeQL"] }],
    },
    {
      id: "data-architecture-and-interoperability",
      title: "Data Architecture and Interoperability",
      items: [
        "Schema Design and Validation",
        "Entity-Relationship Modeling",
        "Metadata Crosswalks and Interoperability",
        "Catalog Data Validation",
        "Data Governance",
      ],
      sections: [{
        label: "Technologies",
        items: ["SQL", "SQLite", "MySQL", "Neo4j", "MongoDB", "ArangoDB", "IndexedDB", "R"],
      }],
    },
    {
      id: "technical-documentation-and-modeling",
      title: "Technical Documentation and Modeling",
      items: [
        "Architecture and Design Documentation",
        "Technical Guides and User Manuals",
        "Standard Operating Procedures and Recovery Runbooks",
        "Unified Modeling Language (UML)",
        "Network Diagrams",
        "Data-Flow Diagrams",
        "Interactive and Exportable Documentation",
      ],
      sections: [],
    },
    {
      id: "business-analysis-and-operational-planning",
      title: "Business Analysis and Operational Planning",
      items: [
        "Business Process Modeling (BPMN) and Flowcharts",
        "Project Scheduling (Gantt Charts)",
        "Contract Analysis",
        "Proposal Development",
        "Risk Assessment",
        "Incident Response and Continuity Planning",
        "Release and Change Management",
      ],
      sections: [],
    },
    {
      id: "software-development",
      title: "Software Development",
      items: [],
      sections: [
        {
          label: "Languages",
          items: ["Rust", "TypeScript", "JavaScript", "Python", "C#", "C++", "Java", "Bash", "GLSL"],
        },
        { label: "Design Practices", items: ["Object-Oriented Design", "SOLID Principles"] },
      ],
    },
    {
      id: "frameworks-platforms-and-delivery",
      title: "Frameworks, Platforms & Delivery",
      items: [],
      sections: [
        {
          label: "Application frameworks and runtimes",
          items: [".NET", "React", "Next.js", "Node.js", "Vinext", "WebAssembly", "WebGL", "Three.js", "Bootstrap"],
        },
        {
          label: "Browser APIs",
          items: ["Web Workers", "Web Crypto API", "WebRTC", "WebSockets"],
        },
        {
          label: "Build and delivery",
          items: [
            "Vite",
            "Cargo",
            "wasm-bindgen",
            "Git",
            "npm",
            "GitHub Actions",
            "Continuous Integration & Deployment (CI/CD)",
            "Cloudflare Workers",
            "Cloudflare Durable Objects",
            "Wrangler",
          ],
        },
      ],
    },
    {
      id: "fabrication-and-electronics",
      title: "Fabrication & Electronics",
      items: [],
      sections: [
        {
          label: "Fabrication",
          items: [
            "Laser Cutting",
            "Machined Drilling",
            "Multi-Needle Embroidery",
            "3D Printing (Fused Deposition Modeling)",
            "Sublimation Printing",
          ],
        },
        { label: "Electronics", items: ["Soldering with 63Sn–37Pb Alloy"] },
        {
          label: "Electrostatic discharge controls",
          items: ["Grounding", "Continuous Monitoring", "Wrist Straps", "ESD Smocks"],
        },
      ],
    },
  ];
  const htmlText = (value) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const regexEscape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  assert.ok(projectsIndex >= 0, "Projects heading renders");
  const universityIndex = html.indexOf('id="resume-university-title"');
  assert.ok(timelineIndex >= 0 && timelineIndex < projectsIndex, "Projects is inside Timeline");
  assert.ok(documentMarkup.indexOf('class="timeline-projects"') < projectsIndex);
  assert.doesNotMatch(documentMarkup, /<h2[^>]*>Projects<|class="thought-index"/u);
  assert.equal((documentMarkup.match(/aria-label="Timeline lines of thought"/gu) ?? []).length, 1);
  assert.equal((documentMarkup.match(/class="thought-project"/gu) ?? []).length,projects.length);
  assert.ok(universityIndex > timelineIndex, "Timeline includes the University chronology");
  assert.ok(skillStacksIndex > universityIndex, "Skill Stacks follows Timeline");
  assert.equal((documentMarkup.match(/data-skill-stack-id="[^"]+"/gu) ?? []).length, expectedStacks.length);
  assert.equal((documentMarkup.match(/<details class="skill-stack-disclosure">/gu) ?? []).length, expectedStacks.length);
  assert.equal(
    (documentMarkup.match(/<summary aria-controls="skill-stack-content-[^"]+"><span>Read More<\/span>/gu) ?? []).length,
    expectedStacks.length,
  );
  assert.equal((documentMarkup.match(/class="skill-stack-group"/gu) ?? []).length, expectedStacks.flatMap(stack => stack.sections).length);
  assert.doesNotMatch(documentMarkup, /data-skill-stack-reading|data-skill-stack-open|<details[^>]*\sopen(?:=|\s|>)/u);

  let previousCardIndex = -1;
  let expectedItemCount = 0;
  for (const stack of expectedStacks) {
    const cardStart = documentMarkup.indexOf(`data-skill-stack-id="${stack.id}"`);
    const cardEnd = documentMarkup.indexOf("</article>", cardStart);
    assert.ok(cardStart > previousCardIndex, `${stack.title} preserves the requested row-major document order`);
    assert.ok(cardEnd > cardStart, `${stack.title} has one complete semantic article`);
    previousCardIndex = cardStart;
    const card = documentMarkup.slice(cardStart, cardEnd);
    const encodedTitle = htmlText(stack.title);
    assert.match(card, new RegExp(`<h3[^>]*id="skill-stack-title-${stack.id}"[^>]*>${regexEscape(encodedTitle)}</h3>`));
    assert.match(card, new RegExp(`<summary aria-controls="skill-stack-content-${stack.id}"><span>Read More</span><span class="skill-stack-summary-context"> about (?:<!-- -->)?${regexEscape(encodedTitle)}</span></summary>`));
    assert.match(card, new RegExp(`<div class="skill-stack-details" id="skill-stack-content-${stack.id}">`));
    const gameLinks = [...card.matchAll(/<a class="project-play" href="([^"]+)"><span aria-hidden="true"><\/span>Play ([^<]+)<\/a>/gu)]
      .map(([, href, name]) => [name, href]).sort();
    const both = ["systems-architecture", "software-development", "frameworks-platforms-and-delivery",
      "interaction-and-service-design", "security-and-verification"].includes(stack.id);
    assert.deepEqual(gameLinks, [
      ...(both ? [["CHORUS", "https://chorus.observer/"]] : []),
      ...(both || stack.id === "technical-documentation-and-modeling" ? [["FOG OF SEA", "https://fogofsea.app/"]] : []),
    ], stack.title);
    if (["software-development", "frameworks-platforms-and-delivery"].includes(stack.id)) {
      assert.match(card, /class="skill-games"[\s\S]*?Rust[\s\S]*?WebAssembly/u);
    }

    let previousContentIndex = -1;
    const orderedContent = [
      ...stack.items.map((item) => ({ kind: "item", value: item })),
      ...stack.sections.flatMap((section) => [
        { kind: "heading", value: section.label },
        ...section.items.map((item) => ({ kind: "item", value: item })),
      ]),
    ];
    for (const content of orderedContent) {
      const encoded = htmlText(content.value);
      const marker = content.kind === "heading"
        ? `>${encoded}</h4>`
        : `class="tool-branch-label">${encoded}</span>`;
      const contentIndex = card.indexOf(marker);
      assert.ok(contentIndex > previousContentIndex, `${stack.title} preserves ${content.value} in its authored group and order`);
      previousContentIndex = contentIndex;
      if (content.kind === "item") expectedItemCount += 1;
    }
    const expectedLists = [stack.items, ...stack.sections.map(({ items }) => items)]
      .filter(({ length }) => length > 0);
    const renderedLists = [...card.matchAll(/<ul class="tool-branch-list">([\s\S]*?)<\/ul>/gu)]
      .map((match) => match[1]);
    assert.equal(
      renderedLists.length,
      expectedLists.length,
      `${stack.title} applies the shared terminal tree to every authored skill list`,
    );
    for (const [listIndex, items] of expectedLists.entries()) {
      const list = renderedLists[listIndex];
      assert.equal(
        (list.match(/class="tool-branch-node"/gu) ?? []).length,
        items.length,
        `${stack.title} terminal list ${listIndex + 1} contains every skill`,
      );
      assert.equal(
        (list.match(/class="tool-branch-prefix" aria-hidden="true">├─ <\/span>/gu) ?? []).length,
        Math.max(0, items.length - 1),
        `${stack.title} terminal list ${listIndex + 1} branches every non-final skill`,
      );
      assert.equal(
        (list.match(/class="tool-branch-prefix" aria-hidden="true">└─ <\/span>/gu) ?? []).length,
        1,
        `${stack.title} terminal list ${listIndex + 1} terminates its final skill`,
      );
    }
    assert.equal(
      (card.match(/class="tool-branch-label"/gu) ?? []).length,
      stack.items.length + stack.sections.reduce((count, section) => count + section.items.length, 0),
      `${stack.title} contains no omitted or unassigned skills`,
    );
  }
  assert.equal((documentMarkup.match(/class="tool-branch-label"/gu) ?? []).length, expectedItemCount);

  const [css, source, toolsSource, terminalSource] = await Promise.all([
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("../app/resume/SkillStacks.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/tools/ToolsView.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/components/TerminalBranchTree.tsx", import.meta.url), "utf8"),
  ]);
  assert.match(source, /^"use client";/u);
  assert.match(source, /import \{ TerminalBranchTree \} from "\.\.\/components\/TerminalBranchTree";/u);
  assert.equal((source.match(/<TerminalBranchTree branches=/gu) ?? []).length, 2);
  assert.match(toolsSource, /import \{ TerminalBranchTree \} from "\.\.\/components\/TerminalBranchTree";/u);
  assert.match(toolsSource, /<TerminalBranchTree branches=\{branches\} \/>/u);
  assert.doesNotMatch(toolsSource, /function ToolBranchTree|function branchPrefix|function notePrefix/u);
  assert.match(terminalSource, /export function TerminalBranchTree/u);
  assert.match(terminalSource, /className="tool-branch-prefix" aria-hidden="true"/u);
  assert.match(terminalSource, /return `\$\{ancestors\}\$\{isLast \? "└─ " : "├─ "\}`;/u);
  assert.doesNotMatch(source, /skill-stack-list/u);
  assert.match(source, /export function SkillStackCard[\s\S]*?<details className="skill-stack-disclosure">[\s\S]*?onClick=\{onOpen \? \(event\) => \{[\s\S]*?event\.preventDefault\(\);[\s\S]*?onOpen\(stack\.id, event\.currentTarget\)/u);
  assert.match(source, /<SkillStackCard stack=\{stack\} onOpen=\{openSkillStack\}/u);
  assert.match(source, /event\.currentTarget\.parentElement\?\.removeAttribute\("open"\)/u);
  assert.match(source, /className="modal resume-modal skill-stack-modal"[\s\S]*?role="presentation"[\s\S]*?hidden=\{!selectedStack\}/u);
  assert.match(source, /role="dialog"[\s\S]*?aria-modal="true"[\s\S]*?aria-labelledby=\{`skill-stack-modal-title-/u);
  assert.match(source, /if \(event\.target === event\.currentTarget\) closeSkillStack\(\)/u);
  assert.match(source, /document\.body\.classList\.add\("resume-modal-open"\)/u);
  assert.match(source, /document\.body\.classList\.remove\("resume-modal-open"\)/u);
  assert.match(source, /document\.body\.classList\.add\("skill-stack-modal-open"\)/u);
  assert.match(source, /document\.body\.classList\.remove\("skill-stack-modal-open"\)/u);
  assert.match(source, /event\.key === "Escape"[\s\S]*?closeSkillStack\(\)/u);
  assert.match(source, /event\.key !== "Tab"[\s\S]*?const first = elements\[0\];[\s\S]*?const last = elements\[elements\.length - 1\]/u);
  assert.match(source, /const handleFocusIn[\s\S]*?!dialog\.contains\(event\.target as Node\)[\s\S]*?\.focus\(\{ preventScroll: true \}\)/u);
  assert.match(source, /document\.addEventListener\("focusin", handleFocusIn\)/u);
  assert.match(source, /returnFocus\?\.isConnected[\s\S]*?returnFocus\.focus\(\{ preventScroll: true \}\)/u);
  assert.doesNotMatch(source, /skill-stack-modal-close/u);
  assert.match(source, /sectionRef\.current\?\.querySelectorAll<HTMLDetailsElement>[\s\S]*?\.skill-stack-disclosure\[open\][\s\S]*?removeAttribute\("open"\)/u);
  assert.match(source, /document\.removeEventListener\("focusin", handleFocusIn\)/u);
  assert.match(source, /document\.removeEventListener\("keydown", handleKeyDown\)/u);

  assert.match(css, /\.skill-stack-disclosure > summary \{[\s\S]*?cursor: pointer/);
  assert.match(css, /\.skill-stack-disclosure > summary:focus-visible \{[\s\S]*?outline: 2px solid currentColor/);
  assert.match(css, /\.skill-stack-grid \.card \{[\s\S]*?border: none/);
  assert.match(css, /\.skill-stack-card \{[\s\S]*?background: transparent;[\s\S]*?border: 0/);
  assert.match(css, /\.tool-branch-line \{[\s\S]*?font-family: ui-monospace,[\s\S]*?grid-template-columns: max-content minmax\(0, 1fr\);/u);
  assert.match(css, /\.skill-stack-details > \.tool-branch-list \+ \.skill-stack-group \{[\s\S]*?margin-top: 1rem;/u);
  assert.doesNotMatch(css, /\.skill-stack-list/u);
  assert.match(css, /\.skill-stack-grid \.card:hover \{[\s\S]*?transform: scale\(1\.1\)/);
  assert.match(css, /\.skill-stack-grid \{[\s\S]*?display: grid;[\s\S]*?grid-template-columns: 1fr/);
  assert.match(css, /@media \(min-width: 768px\) \{[\s\S]*?\.skill-stack-grid \{[\s\S]*?grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(css, /@media \(min-width: 1200px\) \{[\s\S]*?\.skill-stack-grid \{[\s\S]*?grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/);
  assert.match(css, /\.resume-modal-open main > \.container,\s*\.resume-modal-open main\.container,\s*\.resume-modal-open \.resume-search-canonical > \.container,\s*\.resume-modal-open \.resume-search-results \{ filter: blur\(5px\); \}/);
  assert.match(css, /\.resume-modal-open,\s*\.skill-stack-modal-open \{ overflow: hidden !important; \}/);
  assert.match(css, /\.modal \{[\s\S]*?background: transparent/);
  assert.match(css, /--dialog-paper: rgb\(255 255 255 \/ 94%\);/);
  assert.match(css, /^\.modal-content,[^{]*\{\s*background-color: var\(--dialog-paper\);/mu);
  assert.match(css, /^\.modal-content \{[^}]*padding: 20px;[^}]*max-width: 400px;[^}]*border: none/mu);
  assert.match(css, /\.skill-stack-modal-content \.skill-stack-details \{[\s\S]*?border-top: 0;[\s\S]*?padding-top: 0;[\s\S]*?text-align: left/);
  assert.match(css, /@media screen and \(max-width: 600px\) \{[\s\S]*?\.modal-content \{[\s\S]*?width: 90%;[\s\S]*?max-width: none;[\s\S]*?padding: 10px/);
  assert.match(css, /@media print \{[\s\S]*?\.skill-stack-disclosure:not\(\[open\]\) > \.skill-stack-details \{[\s\S]*?display: block !important/);
  assert.match(css, /@media print \{[\s\S]*?\.skill-stack-modal \{[\s\S]*?display: none !important/);
  assert.match(css, /@media print \{[\s\S]*?\.resume-modal-open main > \.container,\s*\.resume-modal-open main\.container,\s*\.resume-modal-open \.resume-search-canonical > \.container,\s*\.resume-modal-open \.resume-search-results \{[\s\S]*?filter: none !important/);
  assert.match(css, /@media \(forced-colors: active\) \{[\s\S]*?\.lattice-cancel-button \{[\s\S]*?border: 1px solid ButtonText !important[\s\S]*?\.resume-modal-open main > \.container,\s*\.resume-modal-open main\.container,\s*\.resume-modal-open \.resume-search-canonical > \.container,\s*\.resume-modal-open \.resume-search-results \{[\s\S]*?filter: none !important/);
  assert.match(css, /@media \(prefers-reduced-transparency: reduce\) \{[\s\S]*?\.resume-modal-open main > \.container,\s*\.resume-modal-open main\.container,\s*\.resume-modal-open \.resume-search-canonical > \.container,\s*\.resume-modal-open \.resume-search-results \{[\s\S]*?filter: none !important/);
  assert.match(css, /@media \(prefers-reduced-transparency: reduce\) \{[\s\S]*?:root \{[\s\S]*?--dialog-paper: var\(--paper\);/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.skill-stack-card \{[\s\S]*?transition: none[\s\S]*?\.skill-stack-grid \.card:hover \{[\s\S]*?transform: none/);
  assert.doesNotMatch(css, /:has\([^)]*skill-stack[^)]*open/iu, "no-JavaScript disclosure use does not trigger the JavaScript focus blur");
});

test("uses foreground background-gradient static for SVGs, colored text, and Teaching Assistant bars", async () => {
  const [{ html: home }, { html: resume }, { html: tools }] = await Promise.all([
    render("/"),
    render("/?view=resume"),
    render("/?view=tools"),
  ]);

  assert.match(home, /class="pulse-effect text-center"[^>]*id="qa-title"|id="qa-title"[^>]*class="pulse-effect text-center"/);
  assert.match(home, /<span class="signal-fuzz signal-fuzz--pulse">Q &amp; A<\/span>/);
  assert.match(home, /<pre[^>]*class="ascii-cat-drawing"/);
  assert.doesNotMatch(home, /Yes, my initials spell|university libraries and classrooms|Dogs or cats|GLAM-sector/);
  const language = home.match(/What is your favorite programming language\?<\/summary><p>([^<]+)<\/p>/u)?.[1] ?? "";
  assert.equal(language, "Rust. The enthusiasm of “DJ” Rao, Ph.D., for C++ caught me in its tailwinds during my second Systems course. I like catching dangling references at compile time, but I also appreciate a good borrow checker. That is: Type two fun.");
  assert.match(home, /What enticed you into the world of coding, data, and analysis\?<\/summary><p>[^<]+My directive became transparent: Type one fun\.<\/p>/u);
  assert.match(home, /Why USN Officer Candidate School\?<\/summary><p>Type three fun\.<\/p>/u);
  for (const section of ["workbench", "writing", "about"]) {
    assert.ok(home.includes('href="#' + section + '"') && home.includes('id="' + section + '"'));
  }
  assert.match(resume, /class="text-red text-center signal-fuzz"/);
  assert.match(resume, /href="\/projects\/chorus\/">CHORUS<\/a>/);
  assert.match(tools, /class="tool-icon tools-card-accent signal-fuzz"/);
  // vinext may serialize additional copies of the rendered tree into RSC
  // transport scripts. Inspect document markup, not inert script payloads.
  const documentMarkup = (html) => html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gu, "");
  const homeDocument = documentMarkup(home);
  const resumeDocument = documentMarkup(resume);
  assert.equal((homeDocument.match(/signal-fuzz signal-fuzz--nav/g) ?? []).length, 4);
  assert.equal((resumeDocument.match(/signal-fuzz signal-fuzz--nav/g) ?? []).length, 4);
  assert.equal(
    (resumeDocument.match(/class="row justify-content-center stack-icon signal-fuzz"/gu) ?? []).length,
    9,
    "every Skill Stack icon receives the shared foreground static",
  );
  assert.equal(
    (resumeDocument.match(/class="tool-icon(?: project-modal-trigger)? signal-fuzz"/gu) ?? []).length,
    projects.length,
    "every primary Project icon receives the shared foreground static",
  );

  const resumeExperience = await readFile(new URL("../app/resume/ResumeExperience.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(resumeExperience, /timeline-icon|rotate-left|rotate-right/u);
  assert.match(resumeExperience, /manifest: "technology-ethics-global-society", percent: 20, tone: "red-orange"/u);
  assert.match(resumeExperience, /manifest: "software-engineering-ui-ux", percent: 34, tone: "blue-green"/u);
  assert.match(resumeExperience, /manifest: "introduction-software-engineering", percent: 46, tone: "storm-gray"/u);
  assert.match(resumeExperience, /teaching\.support/u);
  assert.match(resumeExperience, /index === courses\.length - 1 \? "└─" : "├─"/u);
  assert.match(resume, /teaching-manifest-entry teaching-manifest-entry--red-orange/u);
  assert.match(resume, /teaching-manifest-entry teaching-manifest-entry--blue-green/u);
  assert.match(resume, /teaching-manifest-entry teaching-manifest-entry--storm-gray/u);
  assert.match(resume, /teaching-manifest-percent">20(?:<!-- -->)?%/u);
  assert.match(resume, /teaching-manifest-percent">34(?:<!-- -->)?%/u);
  assert.match(resume, /teaching-manifest-percent">46(?:<!-- -->)?%/u);
  // Text to Lattice also uses this bar; count the three TA courses in their own figure.
  const teachingManifests = [...resumeDocument.matchAll(/<figure class="teaching-manifest"[^>]*>[\s\S]*?<\/figure>/gu)];
  assert.equal(teachingManifests.length, 1);
  assert.equal((teachingManifests[0][0].match(/class="teaching-manifest-caret"/gu) ?? []).length, 3);
  assert.doesNotMatch(resumeExperience, /circular-chart|circle-[123]|ChorusFilm/u);

  for (const html of [home, resume, tools]) {
    assert.match(html, /class="background-static-defs"/);
    assert.doesNotMatch(html, /signal-fuzz-defs/);
    assert.match(html, /<feTurbulence/);
    assert.match(html, /<feComposite[^>]*in2="SourceAlpha"[^>]*operator="in"/);
    assert.doesNotMatch(html, /chorus-film/);
  }

  const css = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");
  const grainUrl = css.match(/--signal-grain:\s*url\("data:image\/svg\+xml,([^"]+)"\)/u)?.[1];
  assert.ok(grainUrl, "colored static uses a local SVG noise field");
  const cursorCSS = await readFile(new URL("../app/components/terminal-motion.css", import.meta.url), "utf8");
  const cell = cursorCSS.match(/\.terminal-caret,[^{]*\{([\s\S]*?)\n\}/u)?.[1] ?? "";
  assert.match(cell, /background-color: var\(--cell-ink, currentColor\);/u);
  assert.match(cell, /background-image: var\(--signal-grain\);\s*background-size: var\(--signal-grain-size\);/u);
  const textStatic = css.match(/\.signal-fuzz:not\(svg\) \{[^}]*animation: (static [^;]+);/u)?.[1];
  assert.ok(textStatic && cell.includes(textStatic), "the solid cell and lettering sample the same grain at the same rate");
  assert.match(cell, /animation: beam-blink 1\.05s steps\(1, end\) infinite,/u);
  const grain = decodeURIComponent(grainUrl.replace(/\\\r?\n/gu, ""));
  assert.match(grain, /<feTurbulence type='fractalNoise'[^>]*stitchTiles='stitch'/u);
  assert.match(css, /\.background-gradient-green-blue::before,\s*\.teaching-manifest-fill::before \{[^}]*background-image: var\(--signal-grain\);[^}]*background-size: var\(--signal-grain-size\);/u);
  assert.match(css, /\.lattice-state-text\.signal-fuzz \{[^}]*background-image: var\(--signal-grain\), var\(--lattice-state-gradient,[^}]*background-size: var\(--signal-grain-size\), 100% 100%;/u);
  const frames = css.match(/@keyframes static\s*\{([\s\S]*?)\n\}/u)?.[1] ?? "";
  const samples = [...frames.matchAll(/background-position: ([^,]+), 0 0;/gu)].map(match => match[1]);
  assert.equal(new Set(samples).size, 20, "jump between unrelated samples while the Lattice gradient stays fixed");
  assert.match(css, /\.teaching-manifest-caret \{[\s\S]*?teaching-manifest-caret 1s steps\(1, end\) infinite/u);
  assert.match(css, /\.teaching-manifest-entry--red-orange \{[\s\S]*?--teaching-caret-fill: #f4c7b8;[\s\S]*?--teaching-caret-outline: #c74b28;/u);
  assert.match(css, /\.teaching-manifest-entry--blue-green \{[\s\S]*?--teaching-caret-fill: #d9f0e5;[\s\S]*?--teaching-caret-outline: #056b83;/u);
  assert.match(css, /\.teaching-manifest-entry--storm-gray \{[\s\S]*?--teaching-caret-fill: #f4f2ed;[\s\S]*?--teaching-caret-outline: #777c82;/u);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.teaching-manifest-caret \{ animation: none;/u);
  const filterSource = await readFile(new URL("../app/components/SignalFuzz.tsx", import.meta.url), "utf8");
  assert.match(filterSource, /id="background-gradient-green-blue-static"/);
  assert.match(filterSource, /id="background-gradient-green-blue-static-animated" animated/);
  assert.match(filterSource, /x="-10%"[\s\S]*?y="-10%"[\s\S]*?width="120%"[\s\S]*?height="120%"/);
  assert.doesNotMatch(filterSource, /signal-fuzz-defs|signal-film-grain/);
  assert.match(filterSource, /type="fractalNoise"/);
  assert.match(filterSource, /stitchTiles="stitch"/);
  const seeds = filterSource.match(/attributeName="seed"\s*values="([\d;]+)"\s*dur="\.4s"\s*calcMode="discrete"/u)?.[1];
  assert.equal(new Set(seeds?.split(";")).size, samples.length, "icons and letters refresh at the same rate");
  assert.match(filterSource, /<feComponentTransfer in="static-luminance" result="front-static">/);
  const curves = (source) => [...source.matchAll(/<feFunc[RGBA] type=['"]table['"] tableValues=['"]([^'"]+)['"]/gu)]
    .map(match => match[1].split(/\s+/u).map(Number));
  for (const source of [grain, filterSource]) {
    assert.match(source, /baseFrequency=['"]0\.79 0\.87['"]\s+numOctaves=['"]2['"]/u);
    assert.match(source, /<feColorMatrix[^>]*?(?:0 1 0 0 0\s*){4}/u, "one noise channel controls all four outputs");
    assert.equal(curves(source).length, 4, "all four channels use continuous interpolation");
  }
  assert.deepEqual(curves(filterSource), curves(grain), "paths and glyphs use the same grain strengths");
  const [red, green, blue, alpha] = curves(grain);
  assert.deepEqual([red, green], [blue, blue], "neutral grain does not add a tint");
  assert.ok(red.every(value => value > 0 && value < 1), "avoid pure black or white speckles");
  assert.ok(alpha.every(value => value >= 0 && value < .2) && alpha.includes(0) && alpha.some(value => value > 0),
    "ink stays dense even at the extremes of the noise field");
  assert.doesNotMatch(filterSource, /snow|crisp|feDisplacementMap|feGaussianBlur/i);
  assert.match(filterSource, /in="front-static"[\s\S]*?in2="SourceAlpha"/);
  assert.match(filterSource, /result="clipped-static"/);
  assert.match(filterSource, /<feComposite in="clipped-static" in2="SourceGraphic" operator="atop"/);
  assert.doesNotMatch(filterSource, /<feBlend|soft-light/);

  assert.match(css, /@supports \(\(-webkit-background-clip: text\) or \(background-clip: text\)\)/);
  assert.match(css, /\.signal-fuzz:not\(svg\) \{[^}]*background-clip: text;[^}]*background-color: currentColor;[^}]*background-image: var\(--signal-grain\);[^}]*background-size: var\(--signal-grain-size\);/u);
  assert.match(css, /\.signal-fuzz:not\(svg\) \{[^}]*@media \(prefers-reduced-motion: no-preference\) \{\s*animation: static \.4s steps\(1, end\) infinite;/u);
  assert.doesNotMatch(css, /image-rendering:\s*(?:crisp-edges|pixelated)/);
  assert.match(css, /svg:not\(\.background-static-defs\) \{\s*filter: url\("#background-gradient-green-blue-static"\)/);
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?svg:not\(\.background-static-defs\) \{\s*filter: url\("#background-gradient-green-blue-static-animated"\)/u);
  assert.match(css, /@media \(forced-colors: active\) \{[\s\S]*?svg:not\(\.background-static-defs\) \{[\s\S]*?filter: none !important;/u);
  assert.match(css, /@media print \{[\s\S]*?svg:not\(\.background-static-defs\) \{[\s\S]*?filter: none !important;/u);
  assert.match(css, /@media \(forced-colors: active\) \{[\s\S]*?\.background-gradient-green-blue::before,\s*\.teaching-manifest-fill::before \{[\s\S]*?background-image: none !important;/u);
  assert.match(css, /@media print \{[\s\S]*?\.background-gradient-green-blue::before,\s*\.teaching-manifest-fill::before \{[\s\S]*?background-image: none !important;/u);
  assert.doesNotMatch(css, /signal-fuzz-defs|signal-film-grain|signal-grain-[1-4]|64px 64px|url\("#signal-film-grain"\)/);
  assert.doesNotMatch(css, /\.circle-[123][^{]*\{[^}]*filter:/);
  assert.doesNotMatch(css, /\.circle-background,[\s\S]{0,120}filter: url\("#signal-film-grain/);
  assert.doesNotMatch(css, /\.signal-fuzz\.signal-fuzz--nav \{\s*background-image: none/);
  assert.doesNotMatch(css, /signal-snow|signal-fuzz-text-shift|signal-fuzz-vector-shift|chorus-film|radial-gradient\(circle at \.8px \.7px|repeating-radial-gradient\(circle at 23% 34%/);
  assert.doesNotMatch(css, /\.signal-fuzz(?:::before|::after)/);
  const textFuzzBlocks = [...css.matchAll(/\.signal-fuzz:not\(svg\) \{([\s\S]*?)\n\s*\}/g)];
  for (const [, textFuzzBlock] of textFuzzBlocks) {
    assert.doesNotMatch(
      textFuzzBlock,
      /^\s*(?:position|inset|width|height|margin(?:-[\w-]+)?|font(?:-[\w-]+)?|letter-spacing|word-spacing|line-height|white-space|text-transform|tab-size|display|padding(?:-[\w-]+)?|border(?:-[\w-]+)?|transform|translate|opacity|text-shadow)\s*:/m,
    );
  }
  assert.match(css, /@media \(forced-colors: active\)[\s\S]*?background-image: none !important/);
  assert.match(css, /@media \(forced-colors: active\)[\s\S]*?background-color: transparent !important/);
  assert.match(css, /@media \(forced-colors: active\)[\s\S]*?filter: none !important/);
  assert.match(
    css,
    /\.page-view--resume \.stack-icon,\s*\.page-view--resume \.tool-icon \{\s*color: #0b4705;/u,
    "Resume icons use the Tools green",
  );
});

test("renders every Timeline card as an accessible terminal manifest without Timeline SVGs", async () => {
  const [{ html }, css] = await Promise.all([
    render("/resume/"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);
  const documentMarkup = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gu, "");
  const timelineCard = (recordId) => {
    const markerAt = documentMarkup.indexOf(`data-record-id="${recordId}"`);
    const cardStart = documentMarkup.lastIndexOf("<article", markerAt);
    const cardEnd = documentMarkup.indexOf("</article>", markerAt);
    assert.ok(markerAt >= 0 && cardStart >= 0 && cardEnd > markerAt, `${recordId} renders as a Timeline card`);
    return documentMarkup.slice(cardStart, cardEnd + "</article>".length);
  };

  assert.equal(
    (documentMarkup.match(/<dl class="timeline-manifest">/gu) ?? []).length,
    (documentMarkup.match(/<article class="timeline-entry (?:left|right)"/gu) ?? []).length,
    "every Timeline card has one semantic description list",
  );

  const timelineCards = [
    ...documentMarkup.matchAll(/<article class="timeline-entry (?:left|right)"[^>]*>[\s\S]*?<\/article>/gu),
  ].map(([card]) => card);
  assert.ok(timelineCards.length > 0, "Timeline cards render");
  for (const card of timelineCards) {
    assert.doesNotMatch(card, /<svg\b/u, "Timeline cards contain no SVGs");
    assert.doesNotMatch(card, /timeline-icon|rotate-(?:left|right)/u, "Timeline cards contain no legacy icon classes");
  }

  for (const [recordId, role, period, organization] of [
    ["madison-correctional-facility-corrections-officer", "Corrections Officer", "August 2026 — present", "Madison Correctional Facility"],
    ["kettering-health-network-volunteer", "Volunteer", "March 2019 – August 2019", "Kettering Health Network"],
  ]) {
    const card = timelineCard(recordId);
    assert.match(card, new RegExp(`<h3>${role}</h3>[\\s\\S]*?<dl class="timeline-manifest">`, "u"));
    assert.match(card, /<span class="timeline-manifest-prefix" aria-hidden="true">├─ <\/span><span>Period<\/span>/u);
    assert.match(card, new RegExp(`<dd class="timeline-manifest-line timeline-manifest-value">[\\s\\S]*?<span>${period}</span>`, "u"));
    assert.match(card, /<span class="timeline-manifest-prefix" aria-hidden="true">└─ <\/span><span>Organization<\/span>/u);
    assert.match(card, new RegExp(`<dd class="timeline-manifest-line timeline-manifest-value">[\\s\\S]*?<span>${organization}</span>`, "u"));
    assert.doesNotMatch(card, />Details<\/span>/u);
    assert.equal((card.match(/<dl class="timeline-manifest">/gu) ?? []).length, 1);
  }

  const detailedCard = timelineCard("kings-college-london-grand-strategy");
  assert.match(detailedCard, /<span class="timeline-manifest-prefix" aria-hidden="true">└─ <\/span><span>Details<\/span>/u);
  assert.match(detailedCard, /<dd class="timeline-manifest-details"><ul>/u);
  assert.match(
    detailedCard,
    /<li class="timeline-manifest-line timeline-manifest-value"><span class="timeline-manifest-prefix" aria-hidden="true">   ├─ <\/span><span>Professional Certificate in Grand Strategy:<\/span><\/li>/u,
  );
  assert.match(
    detailedCard,
    /<li class="timeline-manifest-line timeline-manifest-value"><span class="timeline-manifest-prefix" aria-hidden="true">   └─ <\/span><span>Wargaming and Strategy<\/span><\/li>/u,
  );

  const officerCard = timelineCard("united-states-navy-officer-candidate");
  assert.match(
    officerCard,
    /<h3><a(?=[^>]*class="signal-fuzz")(?=[^>]*aria-controls="resume-modal-officer")(?=[^>]*aria-haspopup="dialog")(?=[^>]*href="\/resume\/officer-candidate\/")[^>]*>Officer Candidate<\/a><\/h3>/u,
  );
  assert.doesNotMatch(officerCard, /<h3><a[^>]*aria-label=/u, "the visible role remains the heading's accessible name");
  assert.doesNotMatch(officerCard, /timeline-icon-trigger|<svg\b/u);
  assert.match(
    documentMarkup,
    /<div class="modal resume-modal"[^>]*hidden=""[^>]*>[\s\S]*?<div[^>]*id="resume-modal-officer"[^>]*role="dialog"[^>]*aria-modal="true"[^>]*aria-labelledby="resume-modal-title-officer"/u,
  );

  assert.match(css, /\.timeline-manifest \{[\s\S]*?text-align: left;/u);
  assert.match(
    css,
    /\.timeline-manifest-line \{[\s\S]*?display: grid;[\s\S]*?font-family: ui-monospace,[\s\S]*?grid-template-columns: max-content minmax\(0, 1fr\);/u,
  );
  assert.match(css, /\.timeline-manifest-prefix \{[\s\S]*?color: #6c757d;[\s\S]*?white-space: pre;/u);
  assert.doesNotMatch(css, /\.(?:timeline-icon(?:-trigger)?|rotate-left|rotate-right)\b/u);
  assert.doesNotMatch(css, /\.timeline-entry[^\{]*\bsvg\b/u);
});

test("renders Tools descriptions as accessible branches and preserves the exact Provisions hierarchy", async () => {
  const [{ html }, css] = await Promise.all([
    render("/tools/"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);
  const documentMarkup = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gu, "");

  assert.equal(
    (documentMarkup.match(/<article class="card" id="tool-/gu) ?? []).length,
    tools.length,
  );

  let previousTitleAt = -1;
  for (const tool of tools) {
    const titleAt = documentMarkup.indexOf(`>${tool.name}</h3>`);
    assert.ok(titleAt > previousTitleAt, `${tool.name} remains in authored card order`);
    previousTitleAt = titleAt;
  }

  assert.match(documentMarkup, /class="tool-branch-prefix" aria-hidden="true">├─ <\/span>/u);
  assert.match(documentMarkup, /class="tool-branch-prefix" aria-hidden="true">└─ <\/span>/u);
  assert.doesNotMatch(documentMarkup, /<ul><li>Open-source<\/li>/u);
  assert.equal(
    (documentMarkup.match(/<a(?=[^>]*class="tool-icon tools-card-accent signal-fuzz")[^>]*>/gu) ?? []).length,
    tools.length,
    "every Tools SVG uses the same anchor element and styling path",
  );
  assert.doesNotMatch(documentMarkup, /<span class="tool-icon\b/u);

  const provisionsStart = documentMarkup.indexOf('<article class="card" id="tool-provisions">');
  const provisionsEnd = documentMarkup.indexOf("</article>", provisionsStart);
  assert.ok(provisionsStart >= 0 && provisionsEnd > provisionsStart, "Provisions card renders");
  const provisionsCard = documentMarkup.slice(provisionsStart, provisionsEnd);
  assert.match(
    provisionsCard,
    /<a(?=[^>]*class="tool-icon tools-card-accent signal-fuzz")(?=[^>]*aria-hidden="true")(?![^>]*href=)(?![^>]*title=)(?![^>]*aria-label=)[^>]*>/u,
    "Provisions reuses the shared icon element without inventing a link or accessible action",
  );
  assert.match(
    provisionsCard,
    /<h3 class="card-title tools-card-title tools-card-accent signal-fuzz row justify-content-center"[^>]*>Provisions<\/h3>[\s\S]*?<figcaption>Used up, worn out, and replaced\.<\/figcaption>/u,
  );
  assert.doesNotMatch(provisionsCard, /<small>Used up, worn out, and replaced\.<\/small>/u);
  assert.match(css, /\.tool-manifest figcaption \{[\s\S]*?color: #0b4705;/u);

  const linkBlock = css.match(/(?:^|\n)a \{([^}]*)\}/u)?.[1] ?? "";
  const linkHoverBlock = css.match(/(?:^|\n)a:hover \{([^}]*)\}/u)?.[1] ?? "";
  const cardHoverBlock = css.match(/#papershelf \.card:hover,[\s\S]*?\.skill-stack-grid \.card:hover \{([^}]*)\}/u)?.[1] ?? "";
  const provisionsCardHoverBlock = css.match(/\.page-view--tools #tool-provisions:hover \{([^}]*)\}/u)?.[1] ?? "";
  const declaration = (block, property) => block.match(new RegExp(`${property}:\\s*([^;]+);`, "u"))?.[1];

  assert.ok(
    linkBlock && linkHoverBlock && cardHoverBlock && provisionsCardHoverBlock,
    "link and Tools icon interaction rules render",
  );
  assert.doesNotMatch(
    css,
    /\.page-view--tools[^\{]*\.tool-icon[^\{]*\{/u,
    "Tools icons reuse the generic anchor styling without a recreated interaction rule",
  );
  assert.doesNotMatch(
    css,
    /\.page-view--tools #papershelf \.card \{[^}]*transform-origin:/u,
    "Tools cards retain their established transform geometry",
  );
  assert.equal(declaration(cardHoverBlock, "transform"), "scale(1.1)");
  assert.equal(declaration(provisionsCardHoverBlock, "transform"), "scale(1.015)");
  assert.ok(
    css.indexOf(".page-view--tools #tool-provisions:hover")
      > css.indexOf("#papershelf .card:hover"),
    "the equally specific Provisions override follows and wins over the shared card hover rule",
  );
  assert.equal(declaration(linkBlock, "transition"), "box-shadow 0.5s ease-in 0.1s, filter 0.3s ease-in");
  assert.equal(declaration(linkBlock, "color"), "var(--mark)");
  assert.equal(declaration(linkHoverBlock, "color"), "var(--mark)", "hover keeps the dark ink on light paper");
  assert.equal(declaration(linkHoverBlock, "filter"), "grayscale(70%) brightness(70%)");

  const expectedTextOrder = [
    "training",
    "Creatine Monohydrate", "Thorne",
    "Collagen", "Sports Research",
    "Ghost 17 GTX", "Brooks",
    "Women&#x27;s Multi Whole Food Vitamin", "Garden of Life Organics",
    "Beef Organs", "one earth Health",
    "upkeep",
    "Leather Rejuvenator Soap", "Saphir",
    "Crème Surfine", "Navy Blue, White, Birch, Dark Green",
    "Pâte de Luxe, Navy Blue", "Mirror Gloss, Navy Blue", "Amiral Gloss, Black",
    "Pronamel Active Shield Whitening Toothpaste", "Sensodyne",
    "hair",
    "Pumpkin Seed Oil", "NOW Solutions", "Hair, Skin &amp; Nails",
    "Lustriva", "Nature&#x27;s Bounty", "Round Olivewood Brush", "SHASH",
    "scent",
    "Molecule 01+ Black Tea", "Escentric Molecules",
    "Eastern Wood Accord Eau de Parfum", "Black Paw",
    "Mineral Spring", "Civil Alchemy",
    "Petrichor", "Civil Alchemy",
    "Jasandar Perfume", "Civil Alchemy",
    "Coffee Tobacco Oud", "Sandy’s",
    "Dirty Suede", "Heretic",
  ];
  let previousTextAt = -1;
  for (const text of expectedTextOrder) {
    const textAt = provisionsCard.indexOf(text, previousTextAt + 1);
    assert.ok(textAt > previousTextAt, `${text} preserves the supplied Provisions order`);
    previousTextAt = textAt;
  }

  assert.match(provisionsCard, />│  ├─ <\/span>[\s\S]*?>Creatine Monohydrate<\/span>/u);
  assert.match(provisionsCard, />│  │  <\/span>[\s\S]*?>Thorne<\/span>/u);
  assert.match(provisionsCard, />│  └─ <\/span>[\s\S]*?>Beef Organs<\/span>/u);
  assert.match(provisionsCard, />│     <\/span>[\s\S]*?>one earth Health<\/span>/u);
  assert.match(provisionsCard, />└─ <\/span>[\s\S]*?>scent<\/span>/u);
  assert.match(provisionsCard, />      <\/span>[\s\S]*?>Heretic<\/span>/u);
});

test("renders current projects and terminal resource manifests without documentation icons", async () => {
  const { html } = await render("/resume/");
  const documentMarkup = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gu, "");

  assert.match(html, /class="bi bi-pen-fill"/);
  assert.match(
    html,
    /href="\/projects\/lattice\/"[^>]*>Lattice<\/a>/,
  );
  if (releaseState.held) {
    assert.match(
      html,
      /<a(?=[^>]*class="tool-icon project-modal-trigger signal-fuzz")(?=[^>]*href="\/projects\/lattice\/text-to-lattice\/")(?=[^>]*aria-label="Read Text to Lattice release status")[^>]*>[\s\S]*?<svg[\s\S]*?<\/svg>[\s\S]*?<\/a>/,
    );
    assert.equal((html.match(/data-lattice-launch="text-to-lattice"/gu) ?? []).length, 0);
    assert.doesNotMatch(html, /id="lattice-demo-dialog"/u);
    assert.doesNotMatch(html, /id="lattice-demo-input"/u);
    assert.doesNotMatch(html, /id="lattice-use-confirmation"/u);
    assert.match(html, /Text to Lattice remains held while deployment and end-to-end privacy evidence for the remote-provider candidate are incomplete\./u);
  } else {
    assert.match(
      documentMarkup,
      /<a(?=[^>]*class="tool-icon project-modal-trigger signal-fuzz")(?=[^>]*href="\/projects\/lattice\/text-to-lattice\/")(?=[^>]*aria-label="Use Text to Lattice")(?=[^>]*aria-haspopup="dialog")(?=[^>]*data-lattice-launch="text-to-lattice")[^>]*>[\s\S]*?<svg[\s\S]*?<\/svg>[\s\S]*?<\/a>/u,
    );
    assert.equal((documentMarkup.match(/data-lattice-launch="text-to-lattice"/gu) ?? []).length, 1);
    assert.match(documentMarkup, /<div(?=[^>]*id="lattice-demo-dialog")(?=[^>]*role="dialog")(?=[^>]*aria-modal="true")[^>]*>/u);
    assert.match(documentMarkup, /<label[^>]*for="lattice-demo-input"/u);
    assert.match(documentMarkup, /<textarea(?=[^>]*id="lattice-demo-input")(?=[^>]*dir="auto")[^>]*>/u);
    const consent = documentMarkup.match(/<input(?=[^>]*id="lattice-use-confirmation")[^>]*>/u)?.[0];
    assert.ok(consent, "explicit external-service consent is pre-rendered");
    assert.match(consent, /type="checkbox"/u);
    assert.doesNotMatch(consent, /\bchecked(?:=|\s|>)/u);
    assert.match(documentMarkup, /This text leaves hah.dev for processing/u);
    assert.match(documentMarkup, /Process with external service/u);
  }
  assert.match(
    html,
    /Lattice makes linguistic register explicit, testable, and accountable to meaning\./,
  );
  assert.match(
    html,
    /<summary aria-controls="project-readme-content-lattice"><span>Read More<\/span><span class="skill-stack-summary-context"> about (?:<!-- -->)?Lattice<\/span><\/summary>/,
  );
  assert.match(
    html,
    /Lattice checks proposed wording against facts, obligations and relationships supplied by an application\./u,
  );
  assert.match(
    html,
    /The Text to Lattice API starts with a writer’s prose\. One Cloudflare Worker restricts where the browser can send text\./u,
  );
  assert.doesNotMatch(html, /href="https:\/\/github\.com\/howardhayden\/lattice[\/"]/u);
  for (const [label, filename] of [
    ["Writing and engineering guides", "index.html"],
    ["Concept and Ecosystem Map", "lattice-concept-map.html"],
    ["System Skill Map", "lattice-skill-map.html"],
    ["Service Blueprint", "text-to-lattice-service-blueprint.html"],
    ["Security Model", "text-to-lattice-security-model.html"],
    ["Release Qualification", "TEXT-TO-LATTICE-RELEASE-QUALIFICATION.md"],
  ]) {
    const url = `https://hah.dev/documentation/text-to-lattice/${filename}`;
    const escapedUrl = url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const link = html.match(new RegExp(
      `<a(?=[^>]*href="${escapedUrl}")(?=[^>]*aria-label="${label}")[^>]*>[\\s\\S]*?</a>`,
    ))?.[0];
    assert.ok(link, `${label} is a directly labeled Lattice resource`);
    assert.match(link, new RegExp(`>${label}</a>`));
    assert.doesNotMatch(link, /<span|<svg/u, `${label} is linked directly without an icon wrapper`);
  }
  assert.match(html, /href="\/projects\/chorus\/"[^>]*>CHORUS<\/a>/);
  assert.match(
    html,
    /Can you correct a rumor without spreading it further\?/,
  );
  assert.match(html, /href="https:\/\/chorus\.observer\/guide\/"[^>]*aria-label="Player Guide, opens in a new tab"[^>]*>Player Guide<\/a>/);
  assert.match(html, /href="https:\/\/chorus\.observer\/license\/"[^>]*aria-label="License, opens in a new tab"[^>]*>License<\/a>/);
  assert.match(
    html,
    /href="https:\/\/chorus\.observer\/notebooks\/"[^>]*aria-label="Notebooks, opens in a new tab"[^>]*>Notebooks<\/a>/,
  );
  assert.match(
    html,
    /href="https:\/\/chorus\.observer\/documentation\/chorus-concept-map\.html"[^>]*target="_blank"[^>]*rel="noopener noreferrer"[^>]*aria-label="Concept Map, opens in a new tab"/,
  );
  assert.match(
    html,
    /href="https:\/\/chorus\.observer\/documentation\/chorus-csd-matrix\.html"[^>]*target="_blank"[^>]*rel="noopener noreferrer"[^>]*aria-label="CSD Matrix, opens in a new tab"/,
  );
  for (const [label, filename] of [
    ["Concept Map", "chorus-concept-map.html"],
    ["CSD Matrix", "chorus-csd-matrix.html"],
  ]) {
    const link = html.match(new RegExp(
      `<a(?=[^>]*href="https:\\/\\/chorus\\.observer\\/documentation\\/${filename}")(?=[^>]*aria-label="${label}, opens in a new tab")[^>]*>[\\s\\S]*?</a>`,
    ))?.[0];
    assert.ok(link, `${label} is a directly labeled CHORUS resource`);
    assert.match(link, new RegExp(`>${label}</a>`));
    assert.doesNotMatch(link, /<span|<svg/u, `${label} is linked directly without an icon wrapper`);
  }
  assert.match(
    html,
    /<span class="project-resource-label project-resource-group-label">Documentation<\/span>/u,
  );
  assert.match(html, /href="\/projects\/in-keeping\/"[^>]*>IN KEEPING<\/a>/);
  const projectGrid = html.slice(
    html.indexOf('class="folio-card-grid"'),
    html.indexOf('class="timeline-roles"'),
  );
  const latticeAt = projectGrid.indexOf(">Lattice</a>");
  const inKeepingAt = projectGrid.indexOf(">IN KEEPING</a>");
  const fogAt = projectGrid.indexOf(">FOG OF SEA</a>");
  assert.ok(
    latticeAt >= 0 && inKeepingAt > latticeAt && fogAt > inKeepingAt,
    "IN KEEPING is the second project in left-to-right document order",
  );
  assert.equal((html.match(/class="bi bi-bricks"/g) ?? []).length, 2);
  assert.match(
    html,
    /IN KEEPING helps library staff trace a broken access link and hand the case to the next shift\./,
  );
  assert.match(
    html,
    /href="https:\/\/github\.com\/howardhayden\/inkeeping\/blob\/[a-f0-9]{40}\/docs\/PRIVACY_AND_DATA_GOVERNANCE\.md#technical-report"[^>]*aria-label="Technical Report, opens in a new tab"/,
  );
  assert.match(
    html,
    /href="https:\/\/github\.com\/howardhayden\/inkeeping\/blob\/[a-f0-9]{40}\/docs\/PRIVACY_AND_DATA_GOVERNANCE\.md#public-notice"[^>]*aria-label="Public Notice, opens in a new tab"/,
  );
  assert.match(
    html,
    /href="https:\/\/scdb\.lib\.miamioh\.edu\/server\/api\/core\/bitstreams\/acd28a12-c901-420e-bb71-ab16f9316448\/content"[^>]*aria-label="Syllabus, opens in a new tab"[^>]*>Syllabus<\/a>/u,
  );
  assert.match(
    html,
    /href="https:\/\/findingfreedom\.lib\.miamioh\.edu"[^>]*aria-label="Authoritative source, opens in a new tab"[^>]*>Authoritative source<\/a>/u,
  );
  for (const [name, profile] of [
    ["Ken Irwin", "ken-irwin-08a87ab5/"],
    ["Meng Qu", "mengqu/"],
    ["Jerry Yarnetsky", "jerry-yarnetsky/"],
    ["Nate Floyd", "nate-floyd"],
    ["Jaclynn Spraetz", "jaclyn-spraetz-21a58792"],
  ]) {
    assert.match(
      html,
      new RegExp(`<a(?=[^>]*href="https:\\/\\/www\\.linkedin\\.com\\/in\\/${profile}")(?=[^>]*aria-label="${name}, opens in a new tab")[^>]*>${name}<\\/a>`),
    );
  }
  const expectedProjectResourceCount = projects.reduce(
    (count, project) => count + project.resources.filter(item => item.kind !== "skill-evidence").length,
    0,
  );
  assert.equal(expectedProjectResourceCount, 27, "the project cards include CHORUS and IN KEEPING guides and licenses");
  const inKeeping = projects.find(project => project.id === "in-keeping");
  for (const label of ["Staff guide", "Rooms guide", "Software license"]) {
    const document = inKeeping.resources.find(item => item.cardLabel === label);
    assert.ok(document && html.includes(`href="${document.url}"`), label);
    assert.ok(html.includes(`aria-label="${label}, opens in a new tab"`), label);
  }
  const primaryBackpackCount = projects.filter(({ icon }) => icon === "backpack4").length;
  assert.equal(
    (documentMarkup.match(/class="bi bi-backpack4"/g) ?? []).length,
    primaryBackpackCount,
    "backpack SVGs remain only where authored as primary Project card icons",
  );
});

test("keeps centered project headings, native Read More content, and scented resources in a stable no-JavaScript order", async () => {
  const [resumeResponse, projectsResponse, activeProjectsSource, heldProjectsSource, css] = await Promise.all([
    render("/resume/"),
    render("/projects/"),
    readFile(new URL("../app/resume/ResumeProjects.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/resume/ResumeProjectsHeld.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);
  for (const source of [activeProjectsSource, heldProjectsSource]) {
    assert.match(
      source,
      /<h3\s+className="card-title tools-card-title project-card-title row justify-content-center"\s+id=\{headingId\}/u,
    );
    assert.match(
      source,
      /linksToAuthoritativeSource \? \([\s\S]*?className="tool-icon signal-fuzz"[\s\S]*?href=\{cardHref\}[\s\S]*?aria-label=\{`Open \$\{project\.name\} authoritative source`\}[\s\S]*?<ProjectIcon/u,
      "both Resume card implementations link the authoritative-source SVG",
    );
  }
  assert.match(css, /\.project-card-title \{[\s\S]*?margin-top: 1rem;[\s\S]*?text-align: center;/u);
  assert.match(
    css,
    /\.project-resource-line \{[\s\S]*?display: grid;[\s\S]*?font-family: ui-monospace,[\s\S]*?grid-template-columns: max-content minmax\(0, 1fr\);[\s\S]*?text-align: left;/u,
  );
  assert.match(css, /\.project-resource-prefix \{[\s\S]*?color: #6c757d;[\s\S]*?white-space: pre;/u);
  assert.match(css, /\.project-resource-group-label \{[\s\S]*?color: black;/u);
  const htmlText = (value) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const regexEscape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  for (const [surface, response, idPrefix] of [
    ["Resume", resumeResponse, ""],
    ["Project bookmarks in Lists", projectsResponse, ""],
  ]) {
    const documentMarkup = response.html.split('<script id="_R_">')[0];
    assert.equal(
      (documentMarkup.match(/<details class="project-readme project-description-disclosure"/gu) ?? []).length,
      projects.length,
      `${surface} provides one native project disclosure per card`,
    );
    assert.doesNotMatch(
      documentMarkup,
      /<details class="project-readme project-description-disclosure"[^>]*\sopen(?:=|\s|>)/u,
      `${surface} leaves project descriptions collapsed until a no-JavaScript user opens them`,
    );

    for (const project of projects) {
      const encodedName = htmlText(project.name);
      const titleHref = project.resumeCardLink === "authoritative-source"
        ? project.url
        : project.canonicalPath;
      const titleMarker = `href="${titleHref}">${encodedName}</a>`;
      const titleAt = documentMarkup.indexOf(titleMarker);
      const cardStart = documentMarkup.lastIndexOf("<article", titleAt);
      const cardEnd = documentMarkup.indexOf("</article>", titleAt);
      assert.ok(titleAt >= 0 && cardStart >= 0 && cardEnd > titleAt, `${surface} renders the ${project.name} card`);
      const card = documentMarkup.slice(cardStart, cardEnd);
      if (project.resumeCardLink === "authoritative-source") {
        assert.match(
          card,
          new RegExp(`<a(?=[^>]*class="tool-icon signal-fuzz")(?=[^>]*href="${regexEscape(project.url)}")(?=[^>]*aria-label="Open ${regexEscape(encodedName)} authoritative source")[^>]*>[\\s\\S]*?<svg[\\s\\S]*?<\\/svg>[\\s\\S]*?<\\/a>`),
          `${project.name} links its SVG to its authoritative source`,
        );
      }
      const detailsStart = card.indexOf('<details class="project-readme project-description-disclosure"');
      const detailsEnd = card.indexOf("</details>", detailsStart);
      const resourcesStart = card.indexOf('<nav class="project-resources"', detailsEnd);
      const resourcesEnd = card.indexOf("</nav>", resourcesStart);
      const hook = htmlText(project.summary[0]);
      const paragraph = htmlText(project.summary[1]);
      const disclosureId = `${idPrefix}${project.id}`;

      const hookAt = card.indexOf(`>${hook}</p>`);
      assert.ok(hookAt >= 0 && hookAt < detailsStart, `${project.name} leads with its one-sentence hook`);
      const buttons = card.split('class="project-play"').length - 1;
      assert.equal(buttons, project.type === "VideoGame" ? 1 : 0);
      if (buttons) {
        assert.ok(card.slice(hookAt, detailsStart).includes(`<a class="project-play" href="${project.url}"><span aria-hidden="true"></span>Play ${encodedName}</a>`));
      }
      assert.match(
        card,
        new RegExp(`<summary aria-controls="project-readme-content-${regexEscape(disclosureId)}"><span>Read More</span><span class="skill-stack-summary-context"> about (?:<!-- -->)?${regexEscape(encodedName)}</span></summary>`),
      );
      assert.ok(detailsEnd > detailsStart, `${project.name} keeps its paragraph in native details`);
      assert.ok(card.slice(detailsStart, detailsEnd).includes(`>${paragraph}</p>`), `${project.name} reveals its paragraph without JavaScript`);
      assert.equal(card.split(paragraph).length - 1, 1, `${project.name} authors one inline copy of its paragraph`);
      const cardResources = project.resources.filter(resource => resource.kind !== "skill-evidence");
      for (const extra of project.resources.filter(resource => resource.kind === "skill-evidence")) {
        assert.ok(!card.includes(htmlText(extra.url)), `${extra.label} waits for the matching skill`);
      }
      if (!cardResources.length) {
        assert.equal(resourcesStart, -1, `${project.name} omits a redundant resource block after Read More`);
      } else {
        assert.ok(resourcesStart > detailsEnd && resourcesEnd > resourcesStart, `${project.name} keeps information-scent links outside Read More`);

        const resources = card.slice(resourcesStart, resourcesEnd);
        assert.doesNotMatch(resources, /↗|&#x2197;|&#8599;/u, `${project.name} resource labels omit decorative arrows`);
        assert.doesNotMatch(resources, /<svg\b|class="bi bi-backpack4"/u, `${project.name} resource manifest contains no backpack SVGs`);
        const documents = cardResources.filter((resource) => resource.kind !== "contributor");
        const contributors = cardResources.filter((resource) => resource.kind === "contributor");
        const groups = [
          documents.length ? {
            ariaLabel: `${encodedName} documentation`,
            label: "Documentation",
            resources: documents,
            visibleLabel: (resource) => resource.cardLabel ?? resource.label,
          } : null,
          contributors.length ? {
            ariaLabel: `${encodedName} contributors`,
            label: "Contributor(s)",
            resources: contributors,
            visibleLabel: (resource) => resource.contributorName,
          } : null,
        ].filter(Boolean);
        const groupRoot = (label) => `<span class="project-resource-label project-resource-group-label">${label}</span>`;
        assert.equal(
          resources.split(groupRoot("Documentation")).length - 1,
          documents.length ? 1 : 0,
          `${project.name} conditionally exposes one Documentation branch`,
        );
        assert.equal(
          resources.split(groupRoot("Contributor(s)")).length - 1,
          contributors.length ? 1 : 0,
          `${project.name} conditionally exposes one Contributor(s) branch`,
        );
        assert.doesNotMatch(
          resources,
          /<span class="project-resource-label project-resource-group-label">Contributor<\/span>|Contributor:/u,
          `${project.name} uses the exact Contributor(s) card label without a colon`,
        );
        assert.doesNotMatch(
          resources,
          /project-resource-group-label[^"<]*signal-fuzz|signal-fuzz[^"<]*project-resource-group-label/u,
          `${project.name} keeps non-link group labels black rather than applying link/static styling`,
        );
        assert.equal(
          (resources.match(/class="project-resource-prefix" aria-hidden="true"/gu) ?? []).length,
          cardResources.length + groups.length,
          `${project.name} marks every visual terminal branch as decorative`,
        );
        let previousGroupAt = -1;
        for (const [groupIndex, group] of groups.entries()) {
          const root = groupRoot(group.label);
          const groupAt = resources.indexOf(root, previousGroupAt + 1);
          const groupRowStart = resources.lastIndexOf('<div class="project-resource-line">', groupAt);
          const groupRowEnd = resources.indexOf("</div>", groupAt);
          const groupRow = resources.slice(groupRowStart, groupRowEnd + "</div>".length);
          const groupList = `<ul class="project-resource-children" aria-label="${group.ariaLabel}">`;
          const groupListAt = resources.indexOf(groupList, groupAt);
          const nextGroupAt = groupIndex === groups.length - 1
            ? resources.length
            : resources.indexOf(groupRoot(groups[groupIndex + 1].label), groupAt + root.length);
          const isLastGroup = groupIndex === groups.length - 1;
          const expectedRootPrefix = isLastGroup ? "└─ " : "├─ ";
          const childStem = isLastGroup ? "   " : "│  ";

          assert.ok(groupAt > previousGroupAt, `${project.name} keeps ${group.label} in first-branch order`);
          assert.ok(groupRowStart >= 0 && groupRowEnd > groupAt, `${group.label} has a terminal branch row`);
          assert.ok(
            groupRow.includes(`<span class="project-resource-prefix" aria-hidden="true">${expectedRootPrefix}</span>`),
            `${group.label} has the correct first-level branch`,
          );
          assert.doesNotMatch(groupRow, /<a\b/u, `${group.label} is a non-link group label`);
          assert.ok(groupListAt > groupAt && groupListAt < nextGroupAt, `${group.label} owns its nested resource list`);

          let resourceCursor = groupListAt + groupList.length;
          for (const [resourceIndex, resource] of group.resources.entries()) {
            const href = htmlText(resource.url.replace(/^https:\/\/hah\.dev(?=\/projects\/)/u, ""));
            const visibleLabel = htmlText(group.visibleLabel(resource));
            const hrefAt = resources.indexOf(`href="${href}"`, resourceCursor);
            const linkStart = resources.lastIndexOf("<a", hrefAt);
            const linkEnd = resources.indexOf("</a>", hrefAt);
            const rowStart = resources.lastIndexOf('<div class="project-resource-line">', hrefAt);
            const rowEnd = resources.indexOf("</div>", hrefAt);
            const expectedPrefix = `${childStem}${resourceIndex === group.resources.length - 1 ? "└─ " : "├─ "}`;

            assert.ok(
              hrefAt >= resourceCursor && hrefAt < nextGroupAt && linkStart >= 0 && linkEnd > hrefAt,
              `${surface} nests ${resource.label} under ${group.label}`,
            );
            const link = resources.slice(linkStart, linkEnd + "</a>".length);
            const row = resources.slice(rowStart, rowEnd + "</div>".length);
            assert.match(
              link,
              /^<a class="project-resource-label signal-fuzz"/u,
              `${resource.label} retains the established green/static link treatment`,
            );
            assert.doesNotMatch(link, /<span\b|<svg\b/u, `${resource.label} uses directly linked text`);
            assert.match(link, new RegExp(`>${regexEscape(visibleLabel)}</a>`));
            assert.ok(
              row.includes(`<span class="project-resource-prefix" aria-hidden="true">${expectedPrefix}</span>`),
              `${resource.label} has the correct nested child branch`,
            );
            if (group.label === "Contributor(s)") {
              assert.doesNotMatch(link, /Contributor(?:\(s\))?:?/u, `${resource.label} links only the contributor name`);
            }
            resourceCursor = linkEnd + "</a>".length;
          }
          previousGroupAt = groupAt;
        }
      }
    }
  }
});

test("uses the established Resume alert language for JavaScript project descriptions", async () => {
  const [source, css] = await Promise.all([
    readFile(new URL("../app/resume/ProjectDescriptionDisclosure.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);

  assert.match(source, /^"use client";/u);
  assert.match(source, /event\.preventDefault\(\);[\s\S]*?parentElement\?\.removeAttribute\("open"\)[\s\S]*?setOpen\(true\)/u);
  assert.match(source, /open && typeof document !== "undefined" \? createPortal\(/u);
  assert.match(source, /className="modal resume-modal skill-stack-modal project-description-modal"[\s\S]*?role="presentation"/u);
  assert.match(source, /className=\{`modal-content skill-stack-modal-content project-description-modal-content\$\{hasChromebookViews \? " project-description-modal-content--chromebook" : ""\}`\}[\s\S]*?role="dialog"[\s\S]*?aria-modal="true"/u);
  assert.match(source, /aria-labelledby=\{modalTitleId\}[\s\S]*?aria-describedby=\{modalContentId\}/u);
  assert.match(source, /if \(event\.target === event\.currentTarget\) closeDescription\(\)/u);
  assert.match(source, /event\.key === "Escape"[\s\S]*?closeDescription\(\)/u);
  assert.match(source, /event\.key !== "Tab"[\s\S]*?const first = elements\[0\];[\s\S]*?const last = elements\[elements\.length - 1\]/u);
  assert.match(source, /document\.addEventListener\("focusin", handleFocusIn\)/u);
  assert.match(source, /document\.removeEventListener\("focusin", handleFocusIn\)/u);
  assert.match(source, /returnFocus\?\.isConnected[\s\S]*?returnFocus\.focus\(\{ preventScroll: true \}\)/u);
  assert.match(source, /document\.body\.classList\.add\("resume-modal-open"\)/u);
  assert.match(source, /document\.body\.classList\.remove\("resume-modal-open"\)/u);
  assert.match(source, /document\.body\.classList\.add\("skill-stack-modal-open"\)/u);
  assert.match(source, /document\.body\.classList\.remove\("skill-stack-modal-open"\)/u);

  assert.match(css, /\.project-description-modal-content \.project-readme-copy \{[\s\S]*?text-align: left;/u);
  assert.match(css, /\.resume-modal-open main > \.container,\s*\.resume-modal-open main\.container,\s*\.resume-modal-open \.resume-search-canonical > \.container,\s*\.resume-modal-open \.resume-search-results \{ filter: blur\(5px\); \}/u);
  assert.match(css, /@media print \{[\s\S]*?\.project-readme:not\(\[open\]\) > \.project-readme-copy \{[\s\S]*?display: block !important[\s\S]*?\.project-description-modal \{[\s\S]*?display: none !important/u);
  assert.doesNotMatch(css, /:has\([^)]*project-(?:readme|description)[^)]*open/iu, "native no-JavaScript disclosure does not blur the page");
});

test("keeps Lattice documentation direct in canonical no-JavaScript project surfaces", async () => {
  const [resume, project, contract] = await Promise.all([
    render("/resume/"),
    render("/projects/lattice/"),
    render("/projects/lattice/text-to-lattice/"),
  ]);
  const documents = [
    ["Lattice Concept and Ecosystem Map", "lattice-concept-map.html"],
    ["Lattice System Skill Map", "lattice-skill-map.html"],
    ["Text to Lattice Service Blueprint", "text-to-lattice-service-blueprint.html"],
    ["Text to Lattice Security Model", "text-to-lattice-security-model.html"],
  ];

  for (const { html } of [project, contract]) {
    for (const [label, filename] of documents) {
      assert.match(html, new RegExp(`href="https:\\/\\/hah\\.dev\\/documentation\\/text-to-lattice\\/${filename}"`));
      assert.ok(html.includes(label), `${label} is named on the no-JavaScript project surface`);
    }
  }
  for (const [label, filename] of [
    ["Concept and Ecosystem Map", "lattice-concept-map.html"],
    ["System Skill Map", "lattice-skill-map.html"],
    ["Service Blueprint", "text-to-lattice-service-blueprint.html"],
    ["Security Model", "text-to-lattice-security-model.html"],
  ]) {
    assert.match(resume.html, new RegExp(`href="https:\\/\\/hah\\.dev\\/documentation\\/text-to-lattice\\/${filename}"`));
    assert.ok(resume.html.includes(label), `${label} is named without the enclosing project title on the card`);
  }
});

test("links only contributor names on canonical project detail pages", async () => {
  for (const [pathname, contributors] of [
    ["/projects/finding-freedom-summer-traveling-exhibit/", ["Ken Irwin", "Meng Qu", "Jerry Yarnetsky"]],
    ["/projects/information-studies-and-digital-citizenship/", ["Nate Floyd", "Jaclynn Spraetz"]],
  ]) {
    const { html } = await render(pathname);
    const documentMarkup = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gu, "");

    for (const contributor of contributors) {
      assert.match(
        documentMarkup,
        new RegExp(`Contributor:(?:<!-- -->)? \\s*<a[^>]*>${contributor}<\\/a>`),
      );
      assert.doesNotMatch(
        documentMarkup,
        new RegExp(`<a[^>]*>Contributor: ${contributor}<\\/a>`),
      );
    }
  }
});

test("retains the bounded and accessible Text to Lattice dialog contract", async () => {
  const [source, shelfSource, css] = await Promise.all([
    readFile(new URL("../app/resume/ResumeProjects.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/shelf/ShelfExplorer.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);

  assert.match(source, /role="dialog"/);
  assert.match(source, /aria-modal="true"/);
  assert.match(source, /aria-labelledby="lattice-demo-title"/);
  assert.match(source, /aria-describedby="lattice-demo-description lattice-processing-summary"/);
  assert.match(source, /<details className="lattice-disclosure">\s*<summary id="lattice-processing-summary">External processing, privacy and limits<\/summary>/u);
  assert.equal((source.match(/spellCheck=\{false\}/gu) ?? []).length, 1);
  assert.equal((source.match(/autoCorrect="off"/gu) ?? []).length, 1);
  assert.equal((source.match(/autoCapitalize="off"/gu) ?? []).length, 1);
  assert.equal((source.match(/autoComplete="off"/gu) ?? []).length, 1);
  const sourceInput = source.match(/<textarea[\s\S]*?\/>/u)?.[0] ?? "";
  assert.match(sourceInput, /spellCheck=\{false\}/u);
  assert.match(sourceInput, /autoCorrect="off"/u);
  assert.match(sourceInput, /autoCapitalize="off"/u);
  assert.match(sourceInput, /autoComplete="off"/u);
  assert.doesNotMatch(sourceInput, /\bmaxLength=/u);
  assert.doesNotMatch(sourceInput, /\bname=/u);
  assert.doesNotMatch(source, /\bmaxLength=/u);
  assert.match(source, /aria-live="polite"/);
  assert.ok(
    source.indexOf('className="lattice-output-register"')
      < source.indexOf("{latticeResult ? (", source.indexOf('className="lattice-output-register"')),
    "the live status must exist before a result is mounted",
  );
  assert.match(source, /event\.key === "Escape"/);
  assert.match(source, /Text to Lattice<\/h3>/);
  assert.match(source, /Source text/);
  assert.match(source, /<h4 id="lattice-output-title">Result<\/h4>/u);
  assert.doesNotMatch(source, /Text-to-Lattice/u);
  assert.match(source, /className="modal resume-modal lattice-modal"[\s\S]*?onClick=\{\(event\) => \{[\s\S]*?event\.target === event\.currentTarget[\s\S]*?closeLattice\(\)/u);
  assert.match(source, /className="modal-content lattice-modal-content"/u);
  const canonicalSearchStageRule = css.match(/\.resume-search-stage \{([\s\S]*?)\n\}/u)?.[1] ?? "";
  assert.match(source, /createPortal\(dialog, document\.body\)/u, "the dialog sits outside Timeline’s filter");
  assert.doesNotMatch(
    canonicalSearchStageRule,
    /\b(?:filter|isolation|perspective|transform|will-change)\s*:/u,
    "the canonical Search stage must not form a stacking or containing context around the fixed Lattice modal",
  );
  assert.doesNotMatch(css, /resume-search-stage--clip-canonical/u);
  const genericModalRule = css.match(/^\.modal-content \{([\s\S]*?)^\}/mu)?.[1] ?? "";
  assert.match(genericModalRule, /margin: auto/u, "the shared modal rule keeps the wider dialog centered");
  assert.doesNotMatch(genericModalRule, /(?:-webkit-)?backdrop-filter|box-shadow/u, "the deployed modal treatment gains only a slightly translucent white fill");
  const latticeModalRule = css.match(/\.lattice-modal-content \{([\s\S]*?)\n\}/u)?.[1] ?? "";
  assert.match(latticeModalRule, /box-sizing: border-box/u);
  assert.match(latticeModalRule, /max-width: min\(56rem, calc\(100vw - 3rem\)\)/u);
  assert.match(latticeModalRule, /width: clamp\(28rem, 50vw, 56rem\)/u);
  assert.match(css, /@media screen and \(max-width: 600px\) \{[\s\S]*?\.lattice-modal-content \{[\s\S]*?max-width: none;[\s\S]*?width: calc\(100% - 2rem\);/u);
  assert.match(source, /className="lattice-modal-introduction"/u);
  assert.match(css, /\.lattice-modal-introduction \{[\s\S]*?display: grid;[\s\S]*?gap: 1\.25rem;/u);
  assert.match(css, /\.lattice-form \{[\s\S]*?margin-top: 2rem;[\s\S]*?text-align: left;/u);
  assert.doesNotMatch(source, /onPointerDown=\{closeLattice\}/u);
  assert.match(source, /trigger\?\.isConnected[\s\S]*?trigger\.focus/u);
  assert.doesNotMatch(source, /lattice-modal-close/u);
  assert.match(
    source,
    /aria-label=\{taskContinuesWhileClosed \? "Close; current task continues" : latticeResult \? "Close" : "Cancel"\}/u,
  );
  assert.match(shelfSource, /className="form-control shelf-search-entry"/u);
  assert.match(source, /className="form-control shelf-search-entry resume-search-input lattice-input"/u);
  const searchEntryRule = css.match(/\.form-control\.shelf-search-entry \{([\s\S]*?)\n\}/u)?.[1] ?? "";
  assert.match(searchEntryRule, /background-color: white/u);
  assert.match(searchEntryRule, /border: none/u);
  assert.match(searchEntryRule, /border-radius: \.25rem/u);
  assert.match(searchEntryRule, /box-shadow: none/u);
  assert.match(css, /\.form-control\.shelf-search-entry:focus \{[\s\S]*?box-shadow: 0 0 5px lightgray;[\s\S]*?outline: none;/u);
  assert.match(
    css,
    /\.form-control\.resume-search-input,\s*\.form-control\.resume-search-input:focus,\s*\.form-control\.lattice-input,\s*\.form-control\.lattice-input:focus \{\s*box-shadow: 0 6px 6px -7px rgb\(0 0 0 \/ 58%\);/u,
    "Source text shares Resume Search's lower-edge shadow instead of introducing a separate input treatment",
  );
  const latticeInputRule = css.match(/\.form-control\.lattice-input \{([\s\S]*?)\n\}/u)?.[1] ?? "";
  assert.match(sourceInput, /rows=\{1\}/u);
  assert.match(latticeInputRule, /min-height: calc\(1\.5em \+ \.75rem\)/u);
  assert.match(latticeInputRule, /resize: vertical/u);
  assert.match(latticeInputRule, /font: inherit/u);
  assert.match(latticeInputRule, /padding-block: \.375rem/u);
  assert.match(css, /\.form-control\.lattice-input,\s*\.form-control\.lattice-input:focus \{\s*text-align: left;/u);
  assert.match(css, /\.lattice-output-text \{[^}]*text-align: left;/u);
  assert.doesNotMatch(latticeInputRule, /(?:background|border|box-shadow):/u);
  assert.doesNotMatch(css, /\.form-control\.shelf-search-entry\.lattice-input:focus/u);
  assert.match(css, /\.lattice-source-field \{[\s\S]*?display: grid;[\s\S]*?gap: \.625rem;/u);
  assert.match(css, /\.lattice-form-note \{[\s\S]*?margin: 1\.25rem 0 0;/u);
  assert.match(css, /\.lattice-input-label:has\(\+ \.lattice-input:focus-visible\)[\s\S]*?text-decoration: underline/u);
  assert.match(
    source,
    /className="lattice-use-confirmation"[\s\S]*?<input[\s\S]*?id="lattice-use-confirmation"[\s\S]*?\/>[\s\S]*?<label className="lattice-use-confirmation-label" htmlFor="lattice-use-confirmation">/u,
  );
  const confirmationLabel = source.match(/<label className="lattice-use-confirmation-label"[\s\S]*?<\/label>/u)?.[0] ?? "";
  assert.doesNotMatch(confirmationLabel, /<input/u);
  assert.match(css, /\.lattice-use-confirmation \{[\s\S]*?display: grid;[\s\S]*?grid-template-columns: 1\.125rem minmax\(0, 1fr\);[\s\S]*?column-gap: \.75rem;[\s\S]*?margin-top: 1\.75rem;[\s\S]*?row-gap: \.75rem;/u);
  assert.match(css, /\.lattice-use-confirmation-label,[\s\S]*?\.lattice-use-confirmation-detail \{[\s\S]*?grid-column: 2;[\s\S]*?line-height: 1\.55;[\s\S]*?text-align: left;/u);
  assert.match(
    source,
    /if \(value\.length > LATTICE_INPUT_SAFETY_LIMIT\) \{[\s\S]*?setLatticeInputInvalid\(true\);[\s\S]*?return;[\s\S]*?\}\s*setLatticeInput\(value\);/u,
    "a 12,001-code-unit source is rejected before controlled state can accept a shortened value",
  );
  assert.doesNotMatch(source, /updateLatticeClarificationInput|lattice-clarification-input/u);
  assert.match(source, /const nextCount = countLatticeWords\(value\)/);
  assert.match(source, /validateLatticeInput\(value\)/);
  assert.match(
    source,
    /validateLatticeInput\(latticeInput\)[\s\S]*?requestRemoteLattice\(latticeInput, \{[\s\S]*?requestedMode: "auto"/u,
  );
  assert.match(source, /\{wordCount\} of \{LATTICE_WORD_LIMIT\} words/);
  assert.match(source, />\s*Process with external service\s*<\/button>/u);
  assert.match(source, /className=\{`lattice-progress teaching-manifest-entry--\$\{serviceState\.tone\}`\}/u);
  assert.match(source, /cancelLattice/);
  assert.match(source, /output\.scrollIntoView\(\{ block: "nearest" \}\)[\s\S]*?output\.focus\(\{ preventScroll: true \}\)/u);
  assert.match(source, /className="lattice-output-text"[\s\S]*?data-nosnippet=""[\s\S]*?draggable=\{false\}/u);
  assert.match(source, /latticeVisibleFindings\(latticeResult\)\.map/);
  assert.match(source, /function latticeFindingMessage/);
  assert.doesNotMatch(source, /\{finding\.message\}/u);
  assert.match(source, /setLatticeInputInvalid\(false\)/);
  assert.match(source, /aria-invalid=\{latticeInputInvalid \? "true" : undefined\}/);
  assert.doesNotMatch(source, /lattice-modal-kicker/);
  assert.doesNotMatch(source, /Lattice-iciz(?:e|ed|ing)/);
  assert.doesNotMatch(source, /acquireLatticeLease|renewCurrentLease|latticeLease|latticeRetryPending/u);
  assert.match(source, /error\.retryAfterSeconds === null \? "later" : `in \$\{error\.retryAfterSeconds\} seconds`/u);
  assert.match(source, /onCopy=\{blockLatticeOutputTransfer\}/u);
  assert.match(source, /onCut=\{blockLatticeOutputTransfer\}/u);
  assert.match(source, /onDragStart=\{blockLatticeOutputTransfer\}/u);
  assert.match(source, /onContextMenu=\{blockLatticeOutputTransfer\}/u);
  assert.match(source, /event\.preventDefault\(\)/u);
  assert.doesNotMatch(
    source,
    /reappropriat|retyp|dedicat|manual(?:ly)? transcrib|circumvent.{0,30}(?:copy|output)|copying is disabled/iu,
  );
  assert.doesNotMatch(
    source,
    /Eight Text to Lattice|shared Text to Lattice demonstration capacity|receiving requests too quickly/iu,
  );
  assert.match(css, /\.lattice-output \{[^}]*-webkit-user-select: none;/u);
  assert.match(css, /\.lattice-output \{[^}]*\n\s*user-select: none;/u);
  assert.match(css, /\.lattice-output \{[^}]*-webkit-touch-callout: none;/u);
  assert.match(css, /\.lattice-output \{[^}]*background: transparent;[^}]*border-left: 3px solid #0b4705;[^}]*box-shadow: none;[^}]*text-align: left;/u);
  assert.doesNotMatch(source, /lattice-output-veil/u);
  assert.doesNotMatch(css, /lattice-output-veil/u);
  assert.match(css, /@media print \{[\s\S]*?\.lattice-output \{[\s\S]*?display: none !important/u);
  assert.match(source, /window\.addEventListener\("blur", shield\)/u);
  assert.match(source, /document\.addEventListener\("visibilitychange", handleVisibility\)/u);

  const dialogAt = source.indexOf('id="lattice-demo-dialog"');
  const formAt = source.indexOf("<form", dialogAt);
  const preFormSource = source.slice(dialogAt, formAt);
  assert.match(preFormSource, /href="\/projects\/lattice\/text-to-lattice\/#text-to-lattice-privacy"/u);
  assert.match(preFormSource, /This text leaves hah\.dev[\s\S]*?Process with external service/u);
  assert.match(
    preFormSource,
    /content-free cookie setup POST[\s\S]*?exactly one content-bearing POST[\s\S]*?<code> \/api\/lattice<\/code>[\s\S]*?Only the second includes your text or can initiate[\s\S]*?external-provider processing/u,
  );
  assert.doesNotMatch(preFormSource, /\b(?:HMAC|lease|rolling|Cloudflare)\b/iu);
  assert.doesNotMatch(source, /setTimeout\s*\(\s*\(\) =>\s*setLatticeResult/);
  assert.doesNotMatch(source, /aria-atomic/);
  assert.doesNotMatch(source, /dangerouslySetInnerHTML/);
});

test("renders shelf records before client hydration", async () => {
  const { html } = await render("/?view=shelf");
  const searchFields = [...html.matchAll(
    /<label for="([^"]+)">([^<]+)<\/label><input type="text"[^>]*id="\1"[^>]*placeholder="([^"]+)"/g,
  )].map((match) => [match[1], match[2], match[3]]);
  assert.deepEqual(searchFields, [
    ["languageInput", "Language", "Language"],
    ["publisherInput", "Publisher", "Publisher"],
    ["authorInput", "Author", "Author"],
    ["collectionInput", "Collection", "Collection"],
  ]);
  assert.ok(html.includes(`aria-label="${papers.length} shelf results"`));
  const shelfCards = [...html.matchAll(/<article class="card" id="shelf-(\d+)">/gu)];
  assert.deepEqual(shelfCards.map((match) => Number(match[1])), papers.map((_, i) => i + 1));
  assert.match(html, /Ethical Machines/i);
  assert.match(html, /<h2 class="card-title">Nippon Sangoku: The Three Nations of the Rising Sun<\/h2>/u);
  assert.match(html, /20 Sep 2022/);
  assert.match(html, />1859</);
  assert.match(html, />180 C\.E\.<\/span><\/dd>/);
  const pressureCooker = html.match(/<article class="card" id="shelf-32">[\s\S]*?<\/article>/u)?.[0] ?? "";
  assert.ok(pressureCooker.includes('<h2 class="card-title">The Pressure Cooker: Forging Naval Officers Through Marine Leadership</h2>'));
  assert.deepEqual([...pressureCooker.matchAll(/<span>([^<]+)<\/span><\/dd>/gu)].map(match => match[1]),
    ["English", "Lulu.com", "17 Nov 2015", "John Crouch", "Personal Resilience"]);
  assert.equal((html.match(/class="paper-meta-item shelf-manifest-entry"/gu) ?? []).length, papers.length * 5);
  assert.equal((html.match(/class="shelf-manifest-prefix" aria-hidden="true">├─ <\/span>/gu) ?? []).length, papers.length * 4);
  assert.equal((html.match(/class="shelf-manifest-prefix" aria-hidden="true">└─ <\/span>/gu) ?? []).length, papers.length);
  assert.match(html, /Orb: On the Movements of the Earth/i);
});

test("filters and visibly rearranges Shelf in one deterministic input revision", () => {
  const fixture = [
    { title: "Alpha", languages: ["English"], publishers: ["One"], authors: ["A"], collections: ["Technology"] },
    { title: "Bravo", languages: ["English"], publishers: ["Two"], authors: ["B"], collections: ["Technology"] },
    { title: "Charlie", languages: ["Spanish"], publishers: ["One"], authors: ["C"], collections: ["Technology"] },
    { title: "Delta", languages: ["English"], publishers: ["One"], authors: ["D"], collections: ["History"] },
  ];
  const sourceOrder = fixture.map(({ title }) => title);
  const emptyFilters = { language: "", publisher: "", author: "", collection: "" };

  assert.deepEqual(
    filterShelfPapers(fixture, { ...emptyFilters, language: "ENGL", publisher: "one" }).map(({ title }) => title),
    ["Alpha", "Delta"],
    "filters remain case-insensitive and combine fields with AND semantics",
  );
  assert.deepEqual(
    shuffleShelfPapers(fixture, 42).map(({ title }) => title),
    shuffleShelfPapers(fixture, 42).map(({ title }) => title),
    "a revision seed has one reproducible arrangement",
  );

  let previousOrder = [];
  for (const [index, collection] of ["t", "te", "tec", "tech"].entries()) {
    const arranged = arrangeShelfPapers(
      fixture,
      { ...emptyFilters, collection },
      index + 1,
      previousOrder,
    );
    const titles = arranged.map(({ title }) => title);
    const expected = filterShelfPapers(fixture, { ...emptyFilters, collection }).map(({ title }) => title).sort();
    assert.deepEqual([...titles].sort(), expected, `${collection} filters and arranges the same committed result`);
    if (previousOrder.length === titles.length && titles.length > 1) {
      assert.notDeepEqual(titles, previousOrder, `${collection} visibly rearranges on this character input`);
    }
    previousOrder = titles;
  }

  assert.deepEqual(fixture.map(({ title }) => title), sourceOrder, "arrangement never mutates source records");
  assert.deepEqual(
    arrangeShelfPapers(fixture, { ...emptyFilters, author: "missing" }, 9),
    [],
    "zero-match filters stay empty",
  );
});

test("produces the canonical static Pages documents", async () => {
  const routes = [
    "index.html",
    "404.html",
    "resume/index.html",
    "tools/index.html",
    "shelf/index.html",
    "projects/index.html",
    "projects/lattice/index.html",
    "projects/lattice/text-to-lattice/index.html",
  ];

  for (const route of routes) {
    const html = await readFile(new URL(`../site/${route}`, import.meta.url), "utf8");
    assert.match(html, /<!DOCTYPE html>/i, route);
  }

  const cname = await readFile(new URL("../site/CNAME", import.meta.url), "utf8");
  assert.equal(cname.trim(), "hah.dev");
});
