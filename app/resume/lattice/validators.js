import {
  containsDisallowedLatticeControls,
  containsLatticeNoncharacter,
  containsOversizedLatticeGrapheme,
  containsOversizedLatticeToken,
  containsUnpairedSurrogate,
  countLatticeFormatControls,
  countLatticeWords,
  hasInvalidLatticeBidiIsolates,
  LATTICE_FORMAT_CONTROL_LIMIT,
  LATTICE_INPUT_SAFETY_LIMIT,
} from "./inputPolicy.js";
import { deterministicFindingRule, rememberDeterministicFinding } from "./rejectionDiagnostics.js";
import { latticeFormalIdentifierPattern, latticeProtectedLiteralMatches } from "./protectedSpans.js";
const URL = /https?:\/\/[^\s<>"'`]+/gu;
const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/gu;
const PHONE = /(?<![\p{L}\p{N}])(?:(?:\+[ \t]*)?\(?\d[\d(). \t-]{5,}\d)(?![\p{L}\p{N}])/gu;
const MARKDOWN_LINK = /\[[^\]\r\n]+\]\([^\r\n)]+\)/gu;
const INLINE_CODE = /`[^`\r\n]*`/gu;
const FORMAL_IDENTIFIER = latticeFormalIdentifierPattern();
const MARKUP = /<!--[\s\S]*?-->|<!DOCTYPE\s+[A-Za-z][^>\r\n]*>|<\/?[A-Za-z][A-Za-z0-9:-]*(?:\s+[A-Za-z_:][A-Za-z0-9:._-]*(?:=(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*\s*\/?>/giu;
const QUANTITY = /(?:^|(?<=[\s([{,:;]))(?:[<>≤≥≈~][ \t]*)?[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)(?:\s*(?:-|–|—|to)\s*[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+))?(?:(?:%|°[CF]|[\p{L}\p{M}µμ]+(?:\/[\p{L}\p{M}µμ]+)?)|[ \t]+(?:percent|degrees?|seconds?|minutes?|hours?|days?|weeks?|months?|years?|milliseconds?|kilograms?|grams?|milligrams?|micrograms?|liters?|litres?|milliliters?|millilitres?|meters?|metres?|centimeters?|centimetres?|millimeters?|millimetres?|kilometers?|kilometres?|miles?|yards?|feet|foot|inches?|pounds?|ounces?|bytes?|kilobytes?|megabytes?|gigabytes?|terabytes?|ms|kg|mg|µg|μg|ml|cm|mm|km|mi|yd|ft|lb|oz|kb|mb|gb|tb))?/giu;

function occurrenceRecords(value, pattern, transform = (item) => item) {
  const flags = pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`;
  return [...value.matchAll(new RegExp(pattern.source, flags))].map((match) => {
    const item = transform(match[0]);
    return item ? { item, index: match.index } : null;
  }).filter(Boolean);
}

function trimmedUrl(value) {
  const localOpeners = [];
  let end = value.length;
  for (let index = 0; index < value.length; index += 1) {
    if (/[\u2066-\u2068]/u.test(value[index])) {
      localOpeners.push(index);
    } else if (value[index] === "\u2069") {
      if (localOpeners.length === 0) {
        end = index;
        break;
      }
      localOpeners.pop();
    }
  }
  if (end === value.length && localOpeners.length > 0) end = localOpeners[0];
  while (end > 0 && /[.,;:!?]/u.test(value[end - 1])) end -= 1;
  for (const [open, close] of [["(", ")"], ["[", "]"], ["{", "}"]]) {
    while (end > 0 && value[end - 1] === close) {
      const prefix = value.slice(0, end);
      if (prefix.split(close).length - 1 <= prefix.split(open).length - 1) break;
      end -= 1;
    }
  }
  return value.slice(0, end);
}

function canonicalPhone(value) {
  const digits = value.match(/\d/gu) ?? [];
  if (digits.length < 7) return "";
  return /[+()-]/u.test(value) || /\d{7}/u.test(value) ? value : "";
}

function canonicalQuantity(value) {
  // Horizontal spacing around comparators, ranges, and a recognized unit is
  // presentational. Preserve every semantic character while comparing exact
  // quantity multisets independently of list layout.
  return value.replace(/[ \t]+/gu, "");
}

function sameMultiset(left, right) {
  if (left.length !== right.length) return false;
  const counts = new Map();
  for (const item of left) counts.set(item, (counts.get(item) ?? 0) + 1);
  for (const item of right) {
    const remaining = counts.get(item) ?? 0;
    if (remaining === 0) return false;
    if (remaining === 1) counts.delete(item);
    else counts.set(item, remaining - 1);
  }
  return counts.size === 0;
}

const BIDI_OPEN_ISOLATE = /[\u2066-\u2068]/u;
const BIDI_ISOLATE_CONTROL = /[\u2066-\u2069]/gu;
const WORD_LIKE_SCALAR = /[\p{L}\p{M}\p{N}]/u;
const QUESTION_SENTENCE_SEGMENTER = typeof Intl !== "undefined" && typeof Intl.Segmenter === "function"
  ? new Intl.Segmenter("und", { granularity: "sentence" })
  : null;

// These English resultative verbs take an object at this join. A newly
// inserted nominative subject followed by a finite auxiliary cannot fill it.
// Restrict the check to a free adjunct, leaving dialogue, dialect and valid
// finite complements of verbs such as "ensuring" to the independent reviewer.
const BROKEN_RESULT_CLAUSE = /(?:^|[,;:—.!?])[ \t]*((?:making|letting|leaving|forcing|causing|compelling|prompting)[ \t]+(?:I|he|she|we|they)[ \t]+(?:am|is|are|was|were|has|have|had|does|did|can|could|would|will|must|might|should|shall)\b)/gimu;

// An introduced interrogative ending in a dependent possessive still needs a head.
const UNFINISHED_POSSESSIVE = /\b(?:how|whether|where|why)[ \t]+(?:(?:it|he|she|they|we|I|you)[ \t]+)?(?:its|their|my|our|your)[ \t]*(?=[.!?](?:[\s”’"')]|$))/giu;

const DOUBLED_DEFINITE_ARTICLE = /\bthe[ \t]+the\b(?=[ \t]+\p{Ll}{2})/gu;
const STRAY_ARTICLE = /\ba[ \t]+an\b(?=[ \t]+\p{Ll}{2})/gu;
// Technical prose can name the lowercase letter or variable a.
const NAMED_LOWERCASE_A = /\b(?:letter|symbol|variable|option|grade|coefficient|parameter|lowercase|label)[ \t]+a\b|\ba(?:[ \t]*(?:[=+<>:;,)]|$)|[ \t]+(?:to|is|was|has|becomes|equals|denotes|represents|as)\b)/u;

// Changing a finite opening to a participle can strand the other verb in
// the coordination. Require the same object, prepositional phrases and
// second predicate in the source. A gerund with its own finite verb is fine.
const COORDINATED_OBJECT = /^(?:it|them|him|her|us|me)(?:[ \t]+(?:in|into|on|onto|under|over|beside|near|from|to|through|behind|at|with|of)[ \t]+(?:(?:the|a|an|her|his|my|its|our|their|that|this)[ \t]+)?\p{L}+){0,3}[ \t]+(?:and|but)[ \t]+(?:\p{L}{2,}ed|went|came|left|saw|gave|took|stood|spoke|drove|began|ate|wrote|ran|found|held)\b/u;

function losesCoordinatedSubject(source, candidate) {
  if (!QUESTION_SENTENCE_SEGMENTER || !/\b[A-Z][a-z]+ing[ \t]/u.test(candidate)) return false;
  const tails = new Set();
  for (const { segment } of QUESTION_SENTENCE_SEGMENTER.segment(source)) {
    const tail = /^(?:He|She|They|We|I|You|It)[ \t]+\p{L}+[ \t]+(.+)$/u.exec(segment.trim())?.[1];
    if (tail && COORDINATED_OBJECT.test(tail)) tails.add(tail);
  }
  if (!tails.size) return false;
  for (const { segment } of QUESTION_SENTENCE_SEGMENTER.segment(candidate)) {
    const tail = /^[A-Z][a-z]+ing[ \t]+(.+)$/u.exec(segment.trim())?.[1];
    if (tails.has(tail)) return true;
  }
  return false;
}

// A modifier can be rewritten as a complete noun phrase. If an edit leaves
// its previous object in place, the two nouns need an explicit connection.
// Limit this check to single-object verbs and a second noun with no finite
// predicate. Match just one noun after the article: a following word may
// be a finite verb in a valid contact relative. Leave ambiguous phrases to review.
const OBJECT_BEFORE_RELATIVE = /\b((?:identif(?:y|ies|ied)|describ(?:e|es|ed)|inspect(?:s|ed)?|examin(?:e|es|ed)|mention(?:s|ed)?|locat(?:e|es|ed)|photograph(?:s|ed)?|observ(?:e|es|ed)) (?:the|an?|this|that|our|your|their|his|her|its|my) (?:[\p{L}'’-]+ ){0,2}?[\p{L}'’-]+) (?:for|with|without|within|in|into|at|on|onto|to|by|from|of|over|through|about|under|along|across|against|around|between|beside|beyond|during|before|after) (?:which|whom)\b/gu;
const UNATTACHED_NOUN = /^an? [\p{L}'’-]+ (?:not (?:(?:yet|already|previously|fully|[\p{L}]+ly) )?|(?:still )?being |having been |to be )(?:[\p{L}]+(?:ed|en)|built|made|cut|read|found|sent|seen|known|held|done)(?: (?:by|in|at|with|for|on|from|under) (?:the |an? |our |their )?[\p{L}'’-]+)?(?= *(?:[.!?;]|$))/u;

function detachesRelativeModifier(source, candidate) {
  if (!/\b(?:which|whom)\b/iu.test(source) || !/\b(?:not|being|been|be)\b/iu.test(candidate)) return false;
  const normalized = text => text.toLowerCase().replace(/[ \t]+/gu, " ");
  const original = normalized(source);
  const result = normalized(candidate);
  for (const [, object] of original.matchAll(OBJECT_BEFORE_RELATIVE)) {
    const prefix = object + " ";
    for (let at = result.indexOf(prefix); at >= 0; at = result.indexOf(prefix, at + prefix.length)) {
      if (at && /[\p{L}\p{M}]/u.test(result[at - 1])) continue;
      const added = UNATTACHED_NOUN.exec(result.slice(at + prefix.length))?.[0];
      if (added && !original.includes(prefix + added)) return true;
    }
  }
  return false;
}

// A trailing concession has its own verb. That verb cannot complete a
// rewritten main clause. A second comma can close a parenthetical concession
// and put the main verb after it, so leave that construction to the reviewer.
function trailingConcession(sentence) {
  const join = /,[ \t]+(?:although|(?:even[ \t]+)?though)[ \t]+/iu.exec(sentence);
  if (!join || !/^[\p{L}\p{M}\p{N}\s'’\-]+[.]$/u.test(sentence.slice(join.index + join[0].length))) return null;
  return { main: sentence.slice(0, join.index).toLowerCase().replace(/[ \t]+/gu, " "), start: join.index + join[0].length, end: sentence.length - 1 };
}

// A demonstrative and a copula can identify a noun with a prepositional
// modifier. The original supplies the complete noun phrase for the comparison.
export function identifyingClauseWithConcession(sentence) {
  const parts = trailingConcession(sentence);
  if (!parts) return null;
  const identity = /^((?:these|those|they) (?:are|were)|(?:this|that|it) (?:is|was)) (?:(an?|the|these|those|some|both|several|many) )?(([\p{L}'’-]+) (?:about|at|between|for|from|in|of|on|to|with) [\p{L}\p{M}\p{N}'’ -]+)$/u.exec(parts.main);
  if (!identity) return null;
  const [, copula, article, nounPhrase, head] = identity;
  // A plural subject can name a singular group. Use evidence from its
  // complement as well before reasoning about an added word's agreement.
  const pluralNoun = / (?:are|were)$/u.test(copula) && article !== "a" && article !== "an"
    && (/^(?:these|those|both|several|many)$/u.test(article ?? "") || /(?:tions|sions|ments|ities|ances|ences|ships)$/u.test(head));
  return { start: parts.start, end: parts.end, nounPhrase, pluralNoun };
}

function nominalConcession(sentence) {
  const main = trailingConcession(sentence)?.main;
  return main && /^(?:the|an?|this|that|these|those) (.+)$/u.exec(main)?.[1];
}

function losesIdentifyingPredicate(source, candidate) {
  if (!QUESTION_SENTENCE_SEGMENTER || !/\b(?:though|although)\b/iu.test(candidate)
    || !/\b(?:is|are|was|were)\b/iu.test(source)) return false;
  const originalFragments = new Map();
  const nounPhrases = new Set();
  const pluralPhrases = new Set();
  for (const { segment } of QUESTION_SENTENCE_SEGMENTER.segment(source)) {
    const sentence = segment.trim();
    const fragment = nominalConcession(sentence);
    if (fragment) originalFragments.set(fragment, (originalFragments.get(fragment) ?? 0) + 1);
    const identity = identifyingClauseWithConcession(sentence);
    if (!identity) continue;
    nounPhrases.add(identity.nounPhrase);
    if (identity.pluralNoun) pluralPhrases.add(identity.nounPhrase);
  }
  if (!nounPhrases.size) return false;
  for (const { segment } of QUESTION_SENTENCE_SEGMENTER.segment(candidate)) {
    const sentence = segment.trim();
    const noun = nominalConcession(sentence);
    if (!noun) continue;
    const existing = originalFragments.get(noun) ?? 0;
    if (existing > 0) {
      originalFragments.set(noun, existing - 1);
      continue;
    }
    if (nounPhrases.has(noun)) return true;
    // A plural noun appended to the source modifier still cannot serve as
    // the plural subject's verb. Leave other endings and new clauses alone.
    const expanded = /^(.+) [a-z]+(?:tions|sions|ments|ents|ants|ities|ships)$/u.exec(noun);
    if (expanded && pluralPhrases.has(expanded[1])) return true;
  }
  return false;
}

// These verbs take a direct object when they introduce the topic or contents
// of a statement. Compare a writer's new auxiliary with the original
// verb and object. An adjective followed by a finite content clause is valid.
const TOPIC_OBJECT = /\b(concerned|involved|included|featured|comprised|encompassed|represented|described|mentioned|addressed)[ \t]+((?:an?|the|this|that|these|those|our|their|its|her|his)[ \t]+[\p{L}'’-]+)\b/giu;
// A time, frequency or degree can follow an adjective or passive as an
// adjunct. Its occurrence as a topic elsewhere does not make it an object here.
const NOMINAL_ADJUNCT = / (?:[a-z]*days?|mornings?|afternoons?|evenings?|nights?|noons?|midnights?|seconds?|minutes?|hours?|weeks?|weekends?|fortnights?|months?|quarters?|years?|decades?|centur(?:y|ies)|springs?|summers?|autumns?|falls?|winters?|seasons?|times?|turns?|occasions?|instants?|moments?|whiles?|once|lot|bit|little|tad|touch|deal|fraction|amount|extent|most|least|more|less|way)$/u;
const FORM_OF_BE = /\b(?:am|is|are|was|were|be|been|being)(?:[ \t]+(?:not|never|[\p{L}]+ly)){0,2}[ \t]+$/iu;
const ENDS_WITH_NOUN_OR_RELATIVE = /^(?:[ \t]+(?:that|which|whom)[ \t]+(?:I|you|we|they|he|she|it|no[ \t]+one|nobody|someone|(?:an?|the|our|their|her|his)[ \t]+[\p{L}'’-]+)[ \t]+(?:(?:had|has|have)[ \t]+)?(?:not[ \t]+|previously[ \t]+|already[ \t]+)?(?:[\p{L}]+(?:ed|en)|made|built|seen|read|sent|found|kept|held|cut|lost|shown))?[ \t]*[.!?]?[”’"')]*$/iu;

export function coordinatedTopicEditWindow(sentence) {
  const coordinates = [...sentence.matchAll(/,[ \t]+(?:and|but|yet)[ \t]+/giu)];
  const join = coordinates.at(-1);
  if (!join || countLatticeWords(sentence.slice(0, join.index)) < 4) return null;
  const clause = sentence.slice(join.index + join[0].length);
  for (const match of clause.matchAll(TOPIC_OBJECT)) {
    if (!FORM_OF_BE.test(clause.slice(0, match.index))) return [0, join.index];
  }
  return null;
}

function breaksTopicComplement(source, candidate) {
  if (!QUESTION_SENTENCE_SEGMENTER || !/\b(?:am|is|are|was|were|be|been|being)\b/iu.test(candidate)) return false;
  const active = new Set();
  const originalBreaks = new Map();
  const collect = (text, isSource) => {
    for (const { segment } of QUESTION_SENTENCE_SEGMENTER.segment(text)) {
      const sentence = segment.trim();
      for (const match of sentence.matchAll(TOPIC_OBJECT)) {
        const phrase = match[0].toLowerCase().replace(/[ \t]+/gu, " ");
        if (NOMINAL_ADJUNCT.test(phrase)) continue;
        const prefix = sentence.slice(0, match.index);
        const auxiliary = FORM_OF_BE.exec(prefix);
        if (!auxiliary) {
          if (isSource) active.add(phrase);
          continue;
        }
        // A locative can precede an inverted passive with its subject
        // after the verb. Require an overt subject before the auxiliary.
        const subject = prefix.slice(0, auxiliary.index).split(/[,;:.!?—]/u).at(-1).trim();
        if (!/^(?:(?:and|but|yet|or|so)[ \t]+)?(?:(?:I|you|we|they|he|she|it|this|that|these|those)|(?:the|an?|this|that|these|those|my|our|their|his|her|its)(?:[ \t]+[\p{L}'’-]+){1,5})$/iu.test(subject)) continue;
        if (!ENDS_WITH_NOUN_OR_RELATIVE.test(sentence.slice(match.index + match[0].length))) continue;
        const previous = originalBreaks.get(phrase) ?? 0;
        if (isSource) originalBreaks.set(phrase, previous + 1);
        else if (previous > 0) originalBreaks.set(phrase, previous - 1);
        else if (active.has(phrase)) return true;
      }
    }
    return false;
  };
  collect(source, true);
  return active.size > 0 && collect(candidate, false);
}

function introducesBrokenClause(source, candidate) {
  if (source === candidate) return false;
  if (losesCoordinatedSubject(source, candidate) || detachesRelativeModifier(source, candidate)
    || losesIdentifyingPredicate(source, candidate) || breaksTopicComplement(source, candidate)) return true;
  const signatures = value => [
    ...Array.from(value.matchAll(DOUBLED_DEFINITE_ARTICLE), () => "the the"),
    ...Array.from(value.matchAll(UNFINISHED_POSSESSIVE), match => match[0].trim().toLowerCase()),
    ...Array.from(value.matchAll(BROKEN_RESULT_CLAUSE), match => match[1].toLowerCase().replace(/[ \t]+/gu, " ")),
    ...(!NAMED_LOWERCASE_A.test(source) && !NAMED_LOWERCASE_A.test(candidate)
      ? Array.from(value.matchAll(STRAY_ARTICLE), () => "a an") : []),
  ];
  const added = signatures(candidate);
  if (!added.length) return false;
  const original = signatures(source);
  for (const signature of added) {
    const index = original.indexOf(signature);
    if (index < 0) return true;
    original.splice(index, 1);
  }
  return false;
}

// A source fragment beginning inside a sentence cannot acquire a sentence
// opening after a still-open preposition or comma. Match an ordinary lowercase
// common noun after the article; names, quotations and a real new sentence
// can legitimately begin with capitals.
export function breaksLatticeSentenceJoin(join, left, right) {
  // A capitalized title may repeat the source name in sentence case.
  const sourceHead = join.after.match(/^\p{L}+(?:[ \t]+\p{L}+){2}\b/u)?.[0];
  if (sourceHead && right.slice(0, sourceHead.length).toLowerCase() === sourceHead.toLowerCase()) return false;
  return /^\p{Ll}/u.test(join.after) && /^(?:The|This|That|These|Those|An?)\s+\p{Ll}{2}/u.test(right)
    && /(?:,|\b(?:for|with|of|from|to|at|in|on|by|between|among))$/u.test(left.trimEnd());
}

// Keep subjects, objects, negation, numbers and modifiers in order. Account
// for a fronted location or a synonymous temporal preposition. A repeated
// proposition must match across adjacent sentences, including a concessive
// opening that repeats the last sentence before introducing a contrast.
function adjacentRepeatedClauses(text) {
  if (!/[.!?…]["'”’)]*\s+\p{L}/u.test(text)) return [];
  const signatures = [];
  let prior = null;
  let line = 0, position = 0;
  const canonical = clause => {
    let words = clause.toLowerCase().replace(/^[\s"'“‘]+|[\s"'”’.,!?]+$/gu, "")
      .replace(/^(?:(?:even )?though|although|while)\s+/u, "")
      .replace(/\bfollowing(?= (?:the|his|her|their|our|its|that|this)\b)/gu, "after");
    const location = /\b((?:in|at|on) (?:the|this|that) [\p{L}\p{M}]+)\b/u.exec(words);
    if (location) words = words.replace(location[0], "") + " " + location[0];
    const tokens = words.trim().split(/\s+/u);
    return tokens.length >= 6 && new Set(tokens).size >= 4 ? tokens.join(" ") : null;
  };
  for (const { segment } of QUESTION_SENTENCE_SEGMENTER.segment(text)) {
    const sentence = segment.trim();
    const whole = canonical(sentence);
    const opening = /^(?:(?:even )?though|although|while)\s+([^,;:]+),/iu.exec(sentence);
    if (prior && (whole === prior || (opening && canonical(opening[1]) === prior))) {
      signatures.push({ wording: prior, line, position, whole: whole === prior });
    }
    const breaks = segment.match(/\r\n|[\r\n\u2028\u2029]/gu);
    if (breaks) {
      // Repetition across hard lines can be a refrain or a list item.
      line += breaks.length;
      position = 0;
      prior = null;
    } else {
      position++;
      prior = whole;
    }
  }
  return signatures;
}

// Compact replacements sometimes include the clause that the host will
// append. Require evidence of a splice, not just a phrase used twice.
function duplicatesSourcePhrase(source, candidate) {
  if (source === candidate || !QUESTION_SENTENCE_SEGMENTER) return false;
  const normalize = text => text.toLowerCase().replace(/[ \t]+/gu, " ");
  const original = normalize(source);
  const word = /[\p{L}\p{M}\p{N}]+(?:['’][\p{L}\p{M}\p{N}]+)*/gu;
  const width = 8;
  for (const { segment } of QUESTION_SENTENCE_SEGMENTER.segment(candidate)) {
    const sentence = normalize(segment);
    const tokens = [...sentence.matchAll(word)];
    if (tokens.length < width * 2) continue;
    const seen = new Map();
    for (let i = 0; i <= tokens.length - width; i++) {
      const last = tokens[i + width - 1];
      const start = tokens[i].index;
      const phrase = sentence.slice(start, last.index + last[0].length);
      const prior = seen.get(phrase);
      if (prior === undefined) { seen.set(phrase, i); continue; }
      if (i - prior < width || new Set(tokens.slice(i, i + width).map(t => t[0])).size < 4) continue;
      const at = original.indexOf(phrase);
      if (at < 0 || original.indexOf(phrase, at + 1) >= 0) continue;

      const intervening = sentence.slice(tokens[prior].index, start);
      if (intervening.endsWith(" ") && sentence.startsWith(intervening.trimEnd(), start)) return true;

    }
  }
  const repeats = adjacentRepeatedClauses(candidate);
  if (!repeats.length) return false;
  const prior = adjacentRepeatedClauses(source);
  for (const repeated of repeats) {
    // A deliberate source repetition may itself be rewritten in both places.
    const index = prior.findIndex(original => original.line === repeated.line
      && (original.wording === repeated.wording
        || (original.position === repeated.position && original.whole === repeated.whole)));
    if (index < 0) return true;
    prior.splice(index, 1);
  }
  return false;
}

function scalarBefore(value, index) {
  if (index <= 0) return "";
  let start = index - 1;
  const unit = value.charCodeAt(start);
  if (unit >= 0xDC00 && unit <= 0xDFFF && start > 0) start -= 1;
  return String.fromCodePoint(value.codePointAt(start));
}

function scalarAfter(value, index) {
  if (index + 1 >= value.length) return "";
  return String.fromCodePoint(value.codePointAt(index + 1));
}

function controlEmbeddedInWord(value, index) {
  return WORD_LIKE_SCALAR.test(scalarBefore(value, index))
    && WORD_LIKE_SCALAR.test(scalarAfter(value, index));
}

function bidiIsolateStructure(value) {
  const stack = [];
  const records = [];
  const childCounts = new Map();
  let ordinal = 0;
  for (let index = 0; index < value.length; index += 1) {
    const control = value[index];
    if (BIDI_OPEN_ISOLATE.test(control)) {
      const parentOrdinal = stack.at(-1)?.ordinal ?? 0;
      const siblingOrdinal = (childCounts.get(parentOrdinal) ?? 0) + 1;
      childCounts.set(parentOrdinal, siblingOrdinal);
      stack.push({
        control,
        startUtf16: index,
        contentStartUtf16: index + 1,
        depth: stack.length,
        ordinal: ordinal += 1,
        parentOrdinal,
        siblingOrdinal,
        openingEmbeddedInWord: controlEmbeddedInWord(value, index),
      });
    } else if (control === "\u2069") {
      const open = stack.pop();
      if (!open) return null;
      const content = value.slice(open.contentStartUtf16, index);
      records.push({
        ...open,
        endUtf16: index + 1,
        content,
        empty: content.replace(BIDI_ISOLATE_CONTROL, "").trim().length === 0,
        closingEmbeddedInWord: controlEmbeddedInWord(value, index),
        outer: open.startUtf16 === 0 && index + 1 === value.length,
      });
    }
  }
  if (stack.length > 0) return null;
  return records.sort((left, right) => left.startUtf16 - right.startUtf16);
}

function wholeDocumentIsolateFrameControls(value, records) {
  const topLevel = records.filter(({ depth }) => depth === 0);
  if (topLevel.length !== 1) return Object.freeze([]);
  const [outer] = topLevel;
  if (value.slice(0, outer.startUtf16).trim() || value.slice(outer.endUtf16).trim()) {
    return Object.freeze([]);
  }

  const controls = [];
  let startUtf16 = outer.startUtf16;
  let endUtf16 = outer.endUtf16;
  for (;;) {
    const frame = records.find((record) => (
      record.startUtf16 === startUtf16 && record.endUtf16 === endUtf16
    ));
    if (!frame) break;
    controls.push(frame.control);
    startUtf16 += 1;
    endUtf16 -= 1;
  }
  return Object.freeze(controls);
}

function exactOccurrenceOrdinalAt(value, item, index) {
  if (!item) return null;
  let cursor = 0;
  let ordinal = 0;
  for (;;) {
    const found = value.indexOf(item, cursor);
    if (found < 0 || found > index) return null;
    ordinal += 1;
    if (found === index) return ordinal;
    cursor = found + item.length;
  }
}

function sameBidiIsolateStructure(source, candidate) {
  const sourceRecords = bidiIsolateStructure(source);
  const candidateRecords = bidiIsolateStructure(candidate);
  if (!sourceRecords || !candidateRecords || sourceRecords.length !== candidateRecords.length) return false;
  const sourceHostFrames = wholeDocumentIsolateFrameControls(source, sourceRecords);
  const candidateHostFrames = wholeDocumentIsolateFrameControls(candidate, candidateRecords);
  const sourceLineOrdinals = lineBreakOrdinalTable(source);
  const candidateLineOrdinals = lineBreakOrdinalTable(candidate);
  if (sourceHostFrames.length !== candidateHostFrames.length
    || sourceHostFrames.some((control, index) => control !== candidateHostFrames[index])) return false;
  return sourceRecords.every((record, index) => {
    const compared = candidateRecords[index];
    const stableExactContent = record.content.length > 0
      && record.content === compared.content
      && literalCount(source, record.content) === literalCount(candidate, record.content);
    return record.control === compared.control
      && record.depth === compared.depth
      && record.ordinal === compared.ordinal
      && record.parentOrdinal === compared.parentOrdinal
      && record.siblingOrdinal === compared.siblingOrdinal
      && record.outer === compared.outer
      && record.empty === compared.empty
      && sourceLineOrdinals[record.startUtf16] === candidateLineOrdinals[compared.startUtf16]
      && sourceLineOrdinals[record.endUtf16 - 1] === candidateLineOrdinals[compared.endUtf16 - 1]
      && record.openingEmbeddedInWord === compared.openingEmbeddedInWord
      && record.closingEmbeddedInWord === compared.closingEmbeddedInWord
      && (!stableExactContent || exactOccurrenceOrdinalAt(source, record.content, record.contentStartUtf16)
        === exactOccurrenceOrdinalAt(candidate, compared.content, compared.contentStartUtf16));
  });
}

function lineBreakSignature(value) {
  return value.match(/\r\n|\r|\n|\u2028|\u2029/gu) ?? [];
}

function sameLineBreakStructure(source, candidate) {
  const sourceBreaks = lineBreakSignature(source);
  const candidateBreaks = lineBreakSignature(candidate);
  return sourceBreaks.length === candidateBreaks.length
    && sourceBreaks.every((lineBreak, index) => lineBreak === candidateBreaks[index]);
}

function questionTerminalRecords(value) {
  const lineOrdinals = lineBreakOrdinalTable(value);
  const records = [];
  for (const match of value.matchAll(/[?؟？](?=(?:[!！"']|\p{Pe}|\p{Pf})*(?:\s|$))/gu)) {
    const tokenStart = Math.max(
      value.lastIndexOf(" ", match.index - 1),
      value.lastIndexOf("\t", match.index - 1),
      value.lastIndexOf("\n", match.index - 1),
      value.lastIndexOf("\r", match.index - 1),
      value.lastIndexOf("\u2028", match.index - 1),
      value.lastIndexOf("\u2029", match.index - 1),
    ) + 1;
    if (value.slice(tokenStart, match.index).includes("://")) continue;
    records.push(`question\u241f${lineOrdinals[match.index]}`);
  }
  return records;
}

const REPORTED_COMMITMENT = /\b(?:had|have|has)[ \t]+(?:(?:already|previously|formally|just|also)[ \t]+)*(?:promised|pledged|committed|agreed|undertaken|vowed)\b/iu;
const REPORTED_ACTION = /\b[\p{L}'’-]+[ \t]+had[ \t]+(?:(?:already|previously|just|also|personally)[ \t]+)*(?:[\p{L}]+(?:ed|en)|built|made|done|bought|brought|sent|set|put|cut|run|read|held|written)\b/iu;
const REPORTED_CAPABILITY = /\b(?:could|(?:was|were)[ \t]+able[ \t]+to)[ \t]+[a-z]+\b/iu;
const EXPLICIT_DIRECTION = /\b(?:please|must|shall|should|(?:is|are|was|were)[ \t]+(?:required|instructed|directed|ordered|asked|authorized|authorised|permitted|allowed)[ \t]+to|(?:have|has|had|need|needs)[ \t]+to|(?:you|we)[ \t]+(?:ought[ \t]+to|may))\b/iu;
// A stated prerequisite may legitimately become an instruction. Leave a
// mixed report/requirement to semantic review even when both are paraphrased.
const STATED_REQUIREMENT = /\b(?:(?:is|are|remains?)[ \t]+(?:necessary|mandatory|compulsory|required|essential|(?:an?[ \t]+)?(?:prerequisite|requirement|condition)(?:[ \t]+(?:of|for|to))?)|(?:requires?|depends[ \t]+on|is[ \t]+conditional[ \t]+on)[ \t]+[\p{L}]+ing\b)\b/iu;
const COMMITMENT_COMMAND = /(?:^|[.;!?:]\s*)[“"]?(?:(?:please|now|then|next|first|finally)[ \t]+)?(?:commit|pledge|agree|promise|undertake|vow)[ \t]+to[ \t]+[a-z]/imu;
const AUTHORITY_COMMAND = /(?:^|[.;!?:]\s*)[“"]?(?:(?:please|now|then|next|first|finally)[ \t]+)?(?:authori[sz]e|permit|allow|direct|instruct|order|assign|ask|tell)[ \t]+(?:[\p{L}'’-]+[ \t]+){1,6}to[ \t]+[a-z]/imu;

export function reportedCapabilityEditWindow(sentence) {
  if (!REPORTED_ACTION.test(sentence) || EXPLICIT_DIRECTION.test(sentence)) return null;
  const join = /,[ \t]+(?:and|but|while|whereas)[ \t]+(?:[\p{L}'’-]+[ \t]+){1,6}(?:could|(?:was|were)[ \t]+able[ \t]+to)[ \t]+/iu.exec(sentence);
  if (!join || !REPORTED_ACTION.test(sentence.slice(0, join.index)) || !sentence.endsWith(".")) return null;
  const start = join.index + join[0].length;
  const end = sentence.length - 1;
  return countLatticeWords(sentence.slice(start, end)) >= 3 ? [start, end] : null;
}

// A technical register can still report past events. Do not turn an
// established commitment or a demonstrated capability into a new directive.
function turnsReportIntoCommand(source, candidate) {
  if (source === candidate || !(COMMITMENT_COMMAND.test(candidate) || AUTHORITY_COMMAND.test(candidate))) return false;
  // A character's quoted instruction belongs to that speaker. Evaluate only
  // the narrator's own wording here; the independent review still sees both.
  const quotation = /“[^”\n]*”|"[^"\n]*"|«[^»\n]*»|‘[^’\n]*(?:’(?=\p{L})[^’\n]*)*’|(?<![\p{L}\p{N}])'[^'\n]*(?:'(?=\p{L})[^'\n]*)*'(?![\p{L}\p{N}])/gu;
  source = source.replace(quotation, " ");
  candidate = candidate.replace(quotation, " ");
  const records = source.split(/[\r\n\u2028\u2029]+/u).map(s => s.trim()).filter(Boolean);
  for (const target of candidate.split(/[\r\n\u2028\u2029]+/u)) {
    const commitment = COMMITMENT_COMMAND.test(target);
    const authority = AUTHORITY_COMMAND.test(target);
    if (!commitment && !authority) continue;
    let report = records[0] ?? "";
    if (records.length > 1) {
      // Paragraphs can legitimately move. Require an unambiguous source
      // counterpart before drawing a document-level conclusion.
      const words = new Set(target.toLowerCase().match(/\p{L}{4,}/gu) ?? []);
      let best = 2;
      report = "";
      for (const record of records) {
        const sourceWords = new Set(record.toLowerCase().match(/\p{L}{4,}/gu) ?? []);
        let shared = 0;
        for (const word of sourceWords) if (words.has(word)) shared++;
        if (shared === best) report = "";
        if (shared > best) { best = shared; report = record; }
      }
    }
    if (!report || EXPLICIT_DIRECTION.test(report) || STATED_REQUIREMENT.test(report)) continue;
    // A retained historical statement cannot establish that a separate
    // instruction replaced it. Match only changed clauses in a mixed passage.
    const clauses = text => text.toLowerCase().split(/[.;!?]+/u).map(part => part.trim().replace(/\s+/gu, " ")).filter(Boolean);
    const retained = new Set(clauses(target));
    const changedReport = clauses(report).filter(part => !retained.has(part)).join(". ");
    if (commitment && !COMMITMENT_COMMAND.test(report) && REPORTED_COMMITMENT.test(changedReport)) return true;
    if (authority && !AUTHORITY_COMMAND.test(report) && REPORTED_ACTION.test(changedReport) && REPORTED_CAPABILITY.test(changedReport)) return true;
  }
  return false;
}

function sameQuestionStructure(source, candidate) {
  return sameMultiset(questionTerminalRecords(source), questionTerminalRecords(candidate));
}

function lineBreakOrdinalTable(value) {
  const ordinals = new Uint32Array(value.length + 1);
  let ordinal = 0;
  let index = 0;
  while (index < value.length) {
    ordinals[index] = ordinal;
    if (value[index] === "\r" && value[index + 1] === "\n") {
      ordinals[index + 1] = ordinal;
      index += 2;
      ordinal += 1;
      ordinals[index] = ordinal;
      continue;
    }
    if (/[\r\n\u2028\u2029]/u.test(value[index])) ordinal += 1;
    index += 1;
    ordinals[index] = ordinal;
  }
  return ordinals;
}

function bidiFrameOrdinalTable(value) {
  if (!bidiIsolateStructure(value)) return null;
  const frames = new Array(value.length + 1);
  const stack = [];
  let ordinal = 0;
  for (let index = 0; index < value.length; index += 1) {
    frames[index] = stack.join("/");
    const control = value[index];
    if (BIDI_OPEN_ISOLATE.test(control)) {
      stack.push(`${ordinal += 1}:${control.codePointAt(0).toString(16)}`);
    } else if (control === "\u2069") {
      stack.pop();
    }
    frames[index + 1] = stack.join("/");
  }
  return frames;
}

const DEFAULT_IGNORABLE_CODE_POINT = /\p{Default_Ignorable_Code_Point}/gu;
const DIRECTIONAL_FORMAT_CONTROL = /[\u061C\u200E\u200F]/gu;
const LATIN_WORD_SCALAR = /[\p{Script=Latin}\p{N}]/u;
const LATIN_JOINER_CONTROL = /[\u200C\u200D]/gu;
const INVISIBLE_FILLER = /[\u115F\u1160\u3164\uFFA0]/gu;

function defaultIgnorableRecords(value) {
  const structural = [...value.matchAll(DIRECTIONAL_FORMAT_CONTROL), ...value.matchAll(INVISIBLE_FILLER)];
  const latinJoiners = [...value.matchAll(LATIN_JOINER_CONTROL)].filter((match) => (
    LATIN_WORD_SCALAR.test(scalarBefore(value, match.index))
      && LATIN_WORD_SCALAR.test(scalarAfter(value, match.index))
  ));
  if (structural.length === 0 && latinJoiners.length === 0) return [];
  const lineOrdinals = lineBreakOrdinalTable(value);
  const frameOrdinals = bidiFrameOrdinalTable(value);
  return [...structural, ...latinJoiners].map((match) => (
    `${match[0]}\u241f${scalarBefore(value, match.index)}\u241f${scalarAfter(value, match.index)}`
      + `\u241f${lineOrdinals[match.index]}\u241f${frameOrdinals?.[match.index] ?? ""}`
  ));
}

function sameDefaultIgnorableStructure(source, candidate) {
  return sameMultiset(defaultIgnorableRecords(source), defaultIgnorableRecords(candidate));
}

function withoutDefaultIgnorables(value) {
  return value.replace(DEFAULT_IGNORABLE_CODE_POINT, "");
}

const PRESENTATION_SMALL_CAPS = Object.freeze(new Map([
  ...[..."ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘꞯʀꜱᴛᴜᴠᴡʏᴢ"].map((character, index) => (
    [character, "abcdefghijklmnopqrstuvwxyz"[index < 23 ? index : index + 1]]
  )),
]));

export function foldLatticePresentationLetters(value) {
  return [...value].map((character) => PRESENTATION_SMALL_CAPS.get(character) ?? character).join("");
}

function materialCharactersBeforeCompatibilityFold(value, { stripPresentationMarks = false } = {}) {
  // Remove default-ignorables before normalization. A combining grapheme
  // joiner can otherwise prevent two canonically equivalent spellings from
  // composing, then disappear later while leaving unequal byte sequences.
  const characters = [...withoutDefaultIgnorables(value)];
  return characters.map((character, index) => {
    if (/[⁰¹²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉]/u.test(character)) {
      return ` superscript${character.codePointAt(0).toString(16)} `;
    }
    if (/[‘’‛＇ʼ']/u.test(character)) {
      if (stripPresentationMarks) return "";
      const wordCharacter = /[\p{L}\p{M}\p{N}]/u;
      return wordCharacter.test(characters[index - 1] ?? "")
        && wordCharacter.test(characters[index + 1] ?? "") ? "'" : " ";
    }
    if (/[-‐‑‒–—―−]/u.test(character)) return stripPresentationMarks ? "" : "-";
    if (character === "_") return stripPresentationMarks ? "" : " ";
    // Strip presentation punctuation and symbols before compatibility
    // normalization. Otherwise ornaments such as ™ or spacing accents fold
    // into letters/marks and can falsely earn positive rewrite credit.
    if (/[\p{P}\p{S}]/u.test(character)) return stripPresentationMarks ? "" : " ";
    return character;
  }).join("");
}

function normalizedMaterialRepresentation(value, options) {
  // Bare ASCII words and digits pass through every subsequent fold unchanged
  // except for case. Boundary checks normalize these individual words often.
  if (typeof value === "string" && !/[^A-Za-z0-9]/u.test(value)) return value.toLowerCase();
  const compatibilityProtected = foldLatticePresentationLetters(
    materialCharactersBeforeCompatibilityFold(value, options),
  );
  return compatibilityProtected.normalize("NFKC")
    .replace(DEFAULT_IGNORABLE_CODE_POINT, "")
    // Text/emoji presentation selectors do not change the underlying token.
    // Normalize both the BMP selectors (including VS16) and their supplementary
    // counterparts so a font-presentation change cannot earn rewrite credit.
    .replace(/[\uFE00-\uFE0F\u{E0100}-\u{E01EF}]/gu, "")
    .replace(/\p{Cf}/gu, "")
    .toLocaleLowerCase("und")
    .replace(/i\u0307/gu, "i")
    .replaceAll("ß", "ss")
    .replaceAll("ς", "σ")
    // Co- before a vowel has a narrow, conventional optional-hyphen form;
    // unlike re-sign/resign, joining it does not create a different base word.
    .replace(/\bco-(?=[aeiou])/gu, "co")
    // An internal stylistic hyphen and a word boundary compare alike, while a
    // deletion still changes the representation (x-y ≠ xy).
    .replace(/(?<=[\p{L}\p{M}\p{N}])-(?=[\p{L}\p{M}\p{N}])/gu, " ")
    // Materiality is lexical/syntactic: punctuation, Markdown decoration,
    // and mathematical glyph variants remain fidelity obligations elsewhere,
    // but cannot by themselves earn positive rewrite credit. Underscores are
    // treated as token boundaries rather than joining unchanged words.
    // Remove any combining mark that has no base character. Compatibility
    // folding must not turn a free-standing accent into apparent wording.
    .replace(/(?<![\p{L}\p{N}])\p{M}+/gu, " ")
    .replace(/[^\p{L}\p{M}\p{N}'\s]/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

const BOUNDARY_ANCHOR_WORD = /[\p{L}\p{M}\p{N}]+(?:[’'_-][\p{L}\p{M}\p{N}]+)*/gu;

function uniqueStructuralAnchors(value, signatureAt) {
  const anchors = new Map();
  for (const match of value.matchAll(BOUNDARY_ANCHOR_WORD)) {
    const normalized = normalizedMaterialRepresentation(match[0]);
    if (!normalized) continue;
    if (anchors.has(normalized)) anchors.set(normalized, null);
    else anchors.set(normalized, signatureAt(match.index));
  }
  return anchors;
}

// Offsets stay private to the request. The document gate and its repair
// locations use the identical definition of a unique word on a different line.
export function relocatedLatticeBoundaryWords(source, candidate, limit = Infinity) {
  if (!sameLineBreakStructure(source, candidate) || lineBreakSignature(source).length === 0) return [];
  const sourceOrdinals = lineBreakOrdinalTable(source);
  const candidateOrdinals = lineBreakOrdinalTable(candidate);
  const sourceAnchors = uniqueStructuralAnchors(source, index => index);
  const candidateAnchors = uniqueStructuralAnchors(candidate, index => index);
  const moves = [];
  for (const [word, sourceOffset] of sourceAnchors) {
    const candidateOffset = candidateAnchors.get(word);
    if (sourceOffset == null || candidateOffset == null || sourceOrdinals[sourceOffset] === candidateOrdinals[candidateOffset]) continue;
    moves.push({ word, sourceOffset, candidateOffset });
    if (moves.length >= limit) break;
  }
  return moves;
}

export function containsLatticeBoundaryWord(text, word) {
  for (const match of text.matchAll(BOUNDARY_ANCHOR_WORD)) {
    if (normalizedMaterialRepresentation(match[0]) === word) return true;
  }
  return false;
}

// Positions belong to the exact assembled draft and use the document check's
// Unicode normalization. A non-unique match cannot authorize a local edit.
export function latticeBoundaryWordRanges(text, words) {
  if (!words.length || words.length > 12) return null;
  const requested = new Set(words);
  const ranges = [];
  for (const match of text.matchAll(BOUNDARY_ANCHOR_WORD)) {
    const word = normalizedMaterialRepresentation(match[0]);
    if (requested.has(word)) ranges.push({ word, text: match[0], start: match.index, end: match.index + match[0].length });
  }
  return ranges.length === requested.size && new Set(ranges.map(r => r.word)).size === requested.size ? ranges : null;
}

function hasRelocatedUniqueBoundaryAnchor(source, candidate) {
  return relocatedLatticeBoundaryWords(source, candidate, 1).length > 0;
}

// Restore the source phrase around one misplaced word only when both ends
// match unambiguously. The caller still checks the complete draft and sends
// a changed group for independent review.
export function restoreLatticeBoundaryPhrase(source, draft, word) {
  const range = latticeBoundaryWordRanges(draft, [word])?.[0];
  if (!range || containsLatticeBoundaryWord(source, word)) return null;
  const original = [...source.matchAll(BOUNDARY_ANCHOR_WORD)];
  const written = [...draft.matchAll(BOUNDARY_ANCHOR_WORD)];
  const at = written.findIndex(match => match.index === range.start);
  const uniqueIndex = (tokens, value) => {
    const index = tokens.findIndex(match => match[0] === value);
    return index >= 0 && tokens.findLastIndex(match => match[0] === value) === index ? index : -1;
  };
  const anchor = direction => {
    for (let distance = 1; distance <= 5; distance++) {
      const index = at + direction * distance;
      const token = written[index];
      if (!token) break;
      if (uniqueIndex(written, token[0]) !== index) continue;
      const home = uniqueIndex(original, token[0]);
      if (home >= 0) return { index, home };
    }
    return null;
  };
  const left = anchor(-1), right = anchor(1);
  if (!left || !right || right.home <= left.home || right.home - left.home > 7 || right.index - left.index > 7) return null;
  const after = match => match.index + match[0].length;
  const start = after(written[left.index]), end = written[right.index].index;
  const replacement = source.slice(after(original[left.home]), original[right.home].index);
  const phrase = /^[\p{L}\p{M}\p{N}’'_,\p{Pd}\t ]{0,100}$/u;
  if (!phrase.test(replacement) || !phrase.test(draft.slice(start, end))) return null;
  const restored = draft.slice(0, start) + replacement + draft.slice(end);
  return materiallyDifferent(source, restored) ? restored : null;
}

// Prefer a locally valid alternative that keeps distinctive words on their
// source lines. Only the exact assembled-document check decides a violation.
export function latticeBoundaryChoiceCost(source, passages) {
  const sourceLines = lineBreakOrdinalTable(source);
  const home = uniqueStructuralAnchors(source, index => sourceLines[index]);
  const starts = new Map(passages.map(p => [p.id, sourceLines[p.startUtf16]]));
  return (id, wording) => {
    const firstLine = starts.get(id);
    if (firstLine === undefined) return 0;
    const lines = lineBreakOrdinalTable(wording);
    let cost = 0;
    for (const match of wording.matchAll(BOUNDARY_ANCHOR_WORD)) {
      const original = home.get(normalizedMaterialRepresentation(match[0]));
      if (original != null && original !== firstLine + lines[match.index]) cost++;
    }
    return cost;
  };
}

function questionScopeTable(value) {
  const scopes = new Uint8Array(value.length + 1);
  if (QUESTION_SENTENCE_SEGMENTER) {
    for (const part of QUESTION_SENTENCE_SEGMENTER.segment(value)) {
      const question = questionTerminalRecords(part.segment).length > 0 ? 1 : 0;
      scopes.fill(question, part.index, part.index + part.segment.length);
    }
    return scopes;
  }
  let start = 0;
  for (const match of value.matchAll(/[.!?。！？]+(?:\s|$)/gu)) {
    const end = match.index + match[0].length;
    const question = questionTerminalRecords(value.slice(start, end)).length > 0 ? 1 : 0;
    scopes.fill(question, start, end);
    start = end;
  }
  return scopes;
}

function hasRelocatedUniqueQuestionAnchor(source, candidate) {
  if (!sameQuestionStructure(source, candidate) || questionTerminalRecords(source).length === 0) return false;
  const sourceScopes = questionScopeTable(source);
  const candidateScopes = questionScopeTable(candidate);
  const sourceAnchors = uniqueStructuralAnchors(source, (index) => sourceScopes[index]);
  const candidateAnchors = uniqueStructuralAnchors(candidate, (index) => candidateScopes[index]);
  for (const [anchor, sourceScope] of sourceAnchors) {
    if (sourceScope === null || !candidateAnchors.has(anchor)) continue;
    const candidateScope = candidateAnchors.get(anchor);
    if (candidateScope !== null && candidateScope !== sourceScope) return true;
  }
  return false;
}

function hasRelocatedUniqueIsolateAnchor(source, candidate) {
  if (!/[\u2066-\u2069]/u.test(source) || !sameBidiIsolateStructure(source, candidate)) return false;
  const sourceFrames = bidiFrameOrdinalTable(source);
  const candidateFrames = bidiFrameOrdinalTable(candidate);
  if (!sourceFrames || !candidateFrames) return false;
  const sourceAnchors = uniqueStructuralAnchors(source, (index) => sourceFrames[index]);
  const candidateAnchors = uniqueStructuralAnchors(candidate, (index) => candidateFrames[index]);
  for (const [anchor, sourceFrame] of sourceAnchors) {
    if (sourceFrame === null || !candidateAnchors.has(anchor)) continue;
    const candidateFrame = candidateAnchors.get(anchor);
    if (candidateFrame !== null && candidateFrame !== sourceFrame) return true;
  }
  return false;
}

const TYPOGRAPHIC_COMBINING_MARK = /[\p{Me}\u0305\u0332-\u0338\u033F\u035C-\u0362\u1DCD\u20D2\u20D3\u20E5\u20E6\u20EB\uFE20-\uFE2F]/gu;

function normalizedWithoutPresentationCharacters(value) {
  // Remove punctuation and symbols before compatibility folding as well as
  // after it. The first pass prevents decorative compatibility symbols such
  // as ™ from folding into apparent letters; the second handles punctuation
  // introduced by compatibility normalization. This comparison is symmetric:
  // adding or removing presentation alone cannot earn rewrite credit.
  const protectedQuantities = [...withoutDefaultIgnorables(value)].map((character) => {
    if (/[⁰¹²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉]/u.test(character)) {
      return ` superscript${character.codePointAt(0).toString(16)} `;
    }
    if (/[\p{P}\p{S}]/u.test(character)) return "";
    return character;
  }).join("");
  return foldLatticePresentationLetters(protectedQuantities).normalize("NFKC")
    .replace(DEFAULT_IGNORABLE_CODE_POINT, "")
    .replace(TYPOGRAPHIC_COMBINING_MARK, "")
    .replace(/[\p{P}\p{S}]/gu, "")
    .replace(/\p{Cf}/gu, "")
    .toLocaleLowerCase("und")
    .replace(/i\u0307/gu, "i")
    .replaceAll("ß", "ss")
    .replaceAll("ς", "σ")
    .replace(/\s+/gu, " ")
    .trim();
}

function normalizedTypographyRepresentation(value) {
  const protectedQuantities = [...withoutDefaultIgnorables(value)].map((character) => (
    /[⁰¹²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉]/u.test(character)
      ? ` superscript${character.codePointAt(0).toString(16)} `
      : character
  )).join("");
  return foldLatticePresentationLetters(protectedQuantities).normalize("NFKC")
    .replace(DEFAULT_IGNORABLE_CODE_POINT, "")
    .replace(TYPOGRAPHIC_COMBINING_MARK, "")
    .replace(/[\p{P}\p{S}]/gu, " ")
    .replace(/\p{Cf}/gu, "")
    .toLocaleLowerCase("und")
    .replace(/i\u0307/gu, "i")
    .replaceAll("ß", "ss")
    .replaceAll("ς", "σ")
    .replace(/\s+/gu, " ")
    .trim();
}

export function materiallyDifferent(source, candidate) {
  // Whether a material lexical/syntactic/operator change serves the source's
  // realization plan remains an independent semantic-verifier decision. This
  // host gate only prevents case, spacing, and decorative punctuation from
  // being presented as a rewrite.
  if (typeof source === "string" && source === candidate) return false;
  return normalizedMaterialRepresentation(source) !== normalizedMaterialRepresentation(candidate)
    && normalizedTypographyRepresentation(source) !== normalizedTypographyRepresentation(candidate)
    && normalizedWithoutPresentationCharacters(source) !== normalizedWithoutPresentationCharacters(candidate);
}

const D14_COMPARISONS = new WeakMap();
const BATCH_D14_COMPARISONS = new WeakMap();

function nonmaterialComparison(source, candidate) {
  // Refine exact equality first, then preserve the materiality predicate's
  // existing comparison order. No normalized text leaves this function.
  if (source === candidate) return "exact-source";
  if (normalizedMaterialRepresentation(source) === normalizedMaterialRepresentation(candidate)) return "material-form-equal";
  if (normalizedTypographyRepresentation(source) === normalizedTypographyRepresentation(candidate)) return "typography-form-equal";
  if (normalizedWithoutPresentationCharacters(source) === normalizedWithoutPresentationCharacters(candidate)) return "presentation-stripped-equal";
  return null;
}

function frozenData(value, key) {
  if (!value || typeof value !== "object" || !Object.isFrozen(value)) return undefined;
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  return descriptor && Object.hasOwn(descriptor, "value") ? descriptor.value : undefined;
}

function frozenPassages(value) {
  const passages = frozenData(value, "passages");
  if (!Array.isArray(passages) || !Object.isFrozen(passages)) return null;
  const result = [];
  for (let index = 0; index < passages.length; index += 1) {
    const passage = frozenData(passages, index);
    if (!passage || typeof passage !== "object" || !Object.isFrozen(passage)) return null;
    result.push(passage);
  }
  return result;
}

function frozenDataFields(value, keys) {
  return keys.every((key) => {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    return descriptor && Object.hasOwn(descriptor, "value");
  });
}

function rememberBatchD14Comparison(batch, analysis, candidate, findings) {
  const sources = frozenPassages(batch);
  const plans = frozenPassages(analysis);
  const outputs = frozenPassages(candidate);
  if (!sources || !plans || !outputs) return;
  // A negative observation needs the same immutable input premise as a D14
  // observation. Frozen accessors and inherited fields are not stable data.
  // Explicit undefined/null candidate text remains a valid immutable D02 case.
  if (sources.some((source) => !frozenDataFields(source, ["id", "text"]))
    || plans.some((plan) => !frozenDataFields(plan, ["passageId", "disposition"]))
    || outputs.some((output) => !frozenDataFields(output, ["passageId", "text"]))) return;
  const values = new Set();
  for (const finding of findings) {
    if (deterministicFindingRule(finding) !== "D14") continue;
    const origin = D14_COMPARISONS.get(finding);
    if (!origin || !sources.includes(origin.sourcePassage) || !plans.includes(origin.plan)
      || !outputs.includes(origin.candidate)
      || frozenData(origin.sourcePassage, "id") !== finding.passageId
      || frozenData(origin.plan, "passageId") !== finding.passageId
      || frozenData(origin.candidate, "passageId") !== finding.passageId
      || typeof frozenData(origin.sourcePassage, "text") !== "string"
      || typeof frozenData(origin.candidate, "text") !== "string"
      || frozenData(origin.plan, "disposition") !== "rewrite"
      || origin.comparison === null) return;
    values.add(origin.comparison);
  }
  BATCH_D14_COMPARISONS.set(findings, Object.freeze({
    batch, analysis, candidate,
    comparison: values.size === 0 ? "not-applicable" : values.size === 1 ? [...values][0] : "mixed",
  }));
}

export function getLatticeBatchD14Comparison(batch, analysis, candidate, findings) {
  // Object identity, including the authentic immutable review array, binds the
  // observation to the exact surviving source, plan and normalized candidate.
  const origin = BATCH_D14_COMPARISONS.get(findings);
  return origin && origin.batch === batch && origin.analysis === analysis && origin.candidate === candidate
    ? origin.comparison : null;
}

const DETERMINISTIC_FINDING_RULES = Object.freeze({
  "deterministic-protected-literal": "D00",
  "deterministic-protected-literal-order": "D01",
  "candidate-empty": "D02",
  "candidate-expanded": "D03",
  "candidate-controls": "D04",
  "candidate-bidi-isolates": "D05",
  "candidate-invisible-structure": "D06",
  "candidate-bidi-sequence": "D07",
  "candidate-boundaries": "D08",
  "candidate-boundary-anchor": "D09",
  "candidate-speech-act": "D10",
  "candidate-word-growth": "D11",
  "candidate-layer": "D12",
  "candidate-atom-claim": "D13",
  "candidate-not-material": "D14",
  "candidate-retained-changed": "D15",
  "candidate-coverage": "D16",
  "candidate-passage-missing": "D17",
  "candidate-document-size": "D18",
  "document-empty": "D19",
  "document-size": "D20",
  "document-unicode": "D21",
  "document-unicode-bounds": "D22",
  "document-bidi-isolates": "D23",
  "document-invisible-structure": "D24",
  "document-bidi-sequence": "D25",
  "document-boundaries": "D26",
  "document-boundary-anchor": "D27",
  "document-speech-act": "D28",
  "document-word-growth": "D29",
  "candidate-exact-atom": "D30",
  "deterministic-url": "D31",
  "deterministic-url-boundary": "D32",
  "deterministic-email": "D33",
  "deterministic-email-boundary": "D34",
  "deterministic-phone": "D35",
  "deterministic-phone-boundary": "D36",
  "deterministic-markdown-link": "D37",
  "deterministic-markdown-link-boundary": "D38",
  "deterministic-inline-code": "D39",
  "deterministic-inline-code-boundary": "D40",
  "deterministic-markup": "D41",
  "deterministic-markup-boundary": "D42",
  "deterministic-quantity": "D43",
  "deterministic-quantity-boundary": "D44",
  "deterministic-formal-identifier": "D45",
  "deterministic-formal-identifier-boundary": "D46",
  "candidate-clause-syntax": "D47",
  "candidate-duplicated-clause": "D48",
  "candidate-editorial-fit": "D49",
});

function finding(id, passageId, message, atomIds = []) {
  const result = Object.freeze({ id, passageId, message, atomIds: Object.freeze(atomIds) });
  return rememberDeterministicFinding(result, DETERMINISTIC_FINDING_RULES[id] ?? "unknown");
}

function literalCount(value, literal) {
  if (!literal) return 0;
  let count = 0;
  let cursor = 0;
  while (cursor <= value.length - literal.length) {
    const index = value.indexOf(literal, cursor);
    if (index < 0) break;
    count += 1;
    cursor = index + literal.length;
  }
  return count;
}

function exactOccurrenceFindings(source, candidate, passageId) {
  // Keep this gate to literal formats with a surface-identity contract. Names
  // and lexical semantic markers are modeled as atoms and checked relationally
  // by the independent verifier; their counts cannot prove semantic fidelity.
  const checks = [
    ["url", URL, "A URL changed or its occurrence count differs.", trimmedUrl],
    ["email", EMAIL, "An email address changed or its occurrence count differs."],
    ["phone", PHONE, "A phone number changed or its occurrence count differs.", canonicalPhone],
    ["markdown-link", MARKDOWN_LINK, "A Markdown link changed or its occurrence count differs."],
    ["inline-code", INLINE_CODE, "Inline code changed or its occurrence count differs."],
    ["markup", MARKUP, "Markup changed or its occurrence count differs."],
    ["quantity", QUANTITY, "A number, comparator, range, or unit changed or its occurrence count differs.", canonicalQuantity],
    ["formal-identifier", FORMAL_IDENTIFIER, "A formal identifier changed or its occurrence count differs."],
  ];
  const findings = [];
  const compareBoundaryOrdinals = sameLineBreakStructure(source, candidate)
    && lineBreakSignature(source).length > 0;
  const compareFrameOrdinals = /[\u2066-\u2069]/u.test(source)
    && sameBidiIsolateStructure(source, candidate);
  const sourceOrdinals = compareBoundaryOrdinals ? lineBreakOrdinalTable(source) : null;
  const candidateOrdinals = compareBoundaryOrdinals ? lineBreakOrdinalTable(candidate) : null;
  const sourceFrames = compareFrameOrdinals ? bidiFrameOrdinalTable(source) : null;
  const candidateFrames = compareFrameOrdinals ? bidiFrameOrdinalTable(candidate) : null;
  for (const [id, pattern, message, transform] of checks) {
    const sourceRecords = occurrenceRecords(source, pattern, transform);
    const candidateRecords = occurrenceRecords(candidate, pattern, transform);
    const sourceOccurrences = sourceRecords.map(({ item }) => item);
    const candidateOccurrences = candidateRecords.map(({ item }) => item);
    if (!sameMultiset(sourceOccurrences, candidateOccurrences)) {
      findings.push(finding(`deterministic-${id}`, passageId, message));
      continue;
    }
    if (compareBoundaryOrdinals || compareFrameOrdinals) {
      if (!sameMultiset(
        sourceRecords.map(({ item, index }) => (
          `${sourceOrdinals?.[index] ?? ""}\u241f${sourceFrames?.[index] ?? ""}\u241f${item}`
        )),
        candidateRecords.map(({ item, index }) => (
          `${candidateOrdinals?.[index] ?? ""}\u241f${candidateFrames?.[index] ?? ""}\u241f${item}`
        )),
      )) {
        findings.push(finding(
          `deterministic-${id}-boundary`,
          passageId,
          "An exact source item moved across a line, paragraph, stanza, or direction-isolate boundary.",
        ));
      }
    }
  }
  return findings;
}

function protectedLiteralFindings(source, candidate, passageId) {
  const sourceProtected = latticeProtectedLiteralMatches(source);
  if (sourceProtected.length === 0) return [];
  const sourceOrdinals = lineBreakOrdinalTable(source);
  const candidateOrdinals = lineBreakOrdinalTable(candidate);
  const sourceFrames = bidiFrameOrdinalTable(source);
  const candidateFrames = bidiFrameOrdinalTable(candidate);
  const counts = new Map();
  for (const { text } of sourceProtected) counts.set(text, (counts.get(text) ?? 0) + 1);
  for (const [text, count] of counts) {
    if (literalCount(candidate, text) !== count) {
      return [finding("deterministic-protected-literal", passageId, "Protected dialogue or direct instruction text changed or disappeared.")];
    }
  }
  let cursor = 0;
  for (const span of sourceProtected) {
    const candidateIndex = candidate.indexOf(span.text, cursor);
    if (candidateIndex < 0
      || sourceOrdinals[span.startUtf16] !== candidateOrdinals[candidateIndex]
      || (sourceFrames?.[span.startUtf16] ?? "") !== (candidateFrames?.[candidateIndex] ?? "")) {
      return [finding("deterministic-protected-literal-order", passageId, "Protected dialogue or direct instructions changed order or structural scope.")];
    }
    cursor = candidateIndex + span.text.length;
  }
  return [];
}

function requiredAtomIds(plan) {
  return plan.atoms.map((atom) => atom.id);
}

function sameIdSet(expected, actual) {
  if (new Set(actual).size !== actual.length) return false;
  if (expected.length !== actual.length) return false;
  const actualSet = new Set(actual);
  return expected.every((id) => actualSet.has(id));
}

// Ordinary prose can preserve the facts while still burying the work a reader
// must do. Use complete, source-owned sentences, wherever they occur.
const editorialSentences = typeof Intl.Segmenter === "function" ? new Intl.Segmenter("und", { granularity: "sentence" }) : null;
const RECAP = /^(?:(?:the (?:fact|point|observation) that )?(.+?) (?:is worth repeating|bears repeating|deserves repeating|merits restating)(?: (?:here|again))?|(?:to repeat|to reiterate|to put it another way), (.+?)),? (?:because|since) (.+)[.!]$/iu;
const DEFERRED_DUTY = /^(?:as (?:for|to)|with (?:respect|regard) to|regarding) (?:the )?(?:task|duty|job|responsibility|work) of (.+?), (?:this|that|it|the (?:task|duty|job)) (?:falls to|rests with|belongs to|is (?:assigned to|the responsibility of)) (.+?)(?:,? (?:and|but) |, )(.+\b(?:only (?:after|when|once|if)|not until|provided that)\b.+)[.!]$/iu;
const INTERRUPTED_DECISION = /^([^,;:!?]{3,100}\b(?:decision|choice|recommendation|conclusion|proposal|policy|plan)), ((?:(?:for|in|under|to) which|which) [^,;:!?]+\b(?:in the event (?:of|that)|provided that|unless|if|should)\b[^,;:!?]+), ((?:is|are|was|were|remains?|remained|would be) .+)[.!]$/iu;
const INTERRUPTED_FOCUS = /^(what [^,;:!?]{6,95}), ((?:when|if|provided that|whenever) [^,;:!?]{12,120}), (?:is|are|was|were) (.{4,80})[.!]$/iu;
const RECAP_FUNCTION_WORDS = new Set("a an the as at by for from in into of on or to with who that which what where this there their then they them those these shall must should would could have has had been being were was does did only fact point goes went going given handed sent".split(" "));
const recapTerms = text => [...new Set((text.toLowerCase().match(/\p{L}{3,}/gu) ?? []).filter(word => !RECAP_FUNCTION_WORDS.has(word)))];

// The closed edit removes a second assertion. Only offer it for an exact
// earlier assertion, or a direct transfer of the named item to the named person.
function directTransferMatches(claim, earlier) {
  const transfer = /^(?:the|an?) (\p{L}+) (?:is what )?(?:goes|went|is (?:sent|given|handed)) to (?:the|an?) (\p{L}+)$/iu.exec(claim);
  if (!transfer) return false;
  const indirect = /^(?:give|hand|send) (?:the|an?) (\p{L}+) ((?:the|an?) [\p{L} -]+)\.$/iu.exec(earlier);
  const focused = /^what (?:the|an?) (\p{L}+)(?: (?:at|in|near|by) (?:the|an?) \p{L}+)? (?:is|was) to be (?:given|handed|sent)(?:, when [^,;!?]+,)? (?:is|was) ((?:the|an?) [\p{L} -]+)\.$/iu.exec(earlier);
  const direct = /^(?:give|hand|send) ((?:the|an?) [\p{L} -]+) to (?:the|an?) (\p{L}+)\.$/iu.exec(earlier);
  const recipient = indirect?.[1] ?? focused?.[1] ?? direct?.[2];
  const item = indirect?.[2] ?? focused?.[2] ?? direct?.[1];
  if (recipient?.toLowerCase() !== transfer[2].toLowerCase() || !item) return false;
  const words = item.toLowerCase().split(/\s+/u).slice(1);
  return words.length <= 3 && words.at(-1) === transfer[1].toLowerCase()
    && !/\b(?:of|from|for|to|with|without|or|and|the|a|an|no|only|either|neither)\b/u.test(words.join(" "));
}

function editorialStructure(sentence, prior) {
  const recap = RECAP.exec(sentence);
  if (recap) {
    const claim = recap[1] ?? recap[2];
    const terms = recapTerms(claim);
    // Lexical overlap locates a comparison, never authority to erase a fact.
    // Preserve a different condition, actor or explicit second warning.
    if (terms.length < 2 || /\b(?:again at|each time|every time|second|third|next stage|next step|each crossing|verbatim|aloud|refrain|warning|emergency)\b/iu.test(sentence)) return null;
    const normalized = text => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    const antecedent = prior.findLast(line => {
      const words = new Set(recapTerms(line));
      if (!terms.every(word => words.has(word))) return false;
      if ((" " + normalized(line) + " ").includes(" " + normalized(claim) + " ")) return true;
      // An inverse transfer can express the same proposition. Require the
      // earlier transfer to identify the same recipient, in the recipient role.
      const transfer = /^(?:(?:the|an?) )?(?:\p{L}+ ){0,3}?(\p{L}+) (?:is what )?(?:goes|went|is (?:sent|given|handed)) to (?:the |a |an )?(\p{L}+)\b/iu.exec(claim);
      if (!transfer) return false;
      const [, object, recipient] = transfer.map(word => word.toLowerCase());
      const verb = /\b(?:give|gave|given|hand|handed|send|sent)\b/iu.exec(line);
      if (!verb) return false;
      const afterVerb = normalized(line.slice(verb.index + verb[0].length));
      // The transferred object has to occur in the earlier action's
      // complement. A courier delivering an item is not the item delivered.
      if (!(" " + afterVerb + " ").includes(" " + object + " ")) return false;
      return (" " + afterVerb + " ").includes(" to the " + recipient + " ")
        || new RegExp("^(?:the |a |an )?" + recipient + "\\b", "u").test(afterVerb)
        || new RegExp("\\b" + recipient + "\\b[^,;]{0,50}\\b(?:is|was|will be) (?:to be )?$", "iu").test(line.slice(0, verb.index));
    });
    if (!antecedent) return null;
    const reason = recap[3];
    // A reason beginning "of ..." or depending on another clause cannot stand
    // as a sentence. Offer the exact source clause only when it has its own
    // subject and finite verb and the earlier assertion can carry the claim.
    const standalone = /^(?:(?:the|a|an|both|each|these|those|their|our|this|that) (?:[\p{L}’'-]+ ){1,4}|(?:they|we|he|she|it) )(?:is|are|was|were|has|have|had|can|could|must|may|might|will|would|should|does|do|did|[\p{L}]{2,}(?:s|ed))\b/iu;
    const affirmative = normalized(antecedent) === normalized(claim) || directTransferMatches(claim, antecedent);
    const standaloneReason = affirmative && sentence.endsWith(".") && antecedent.endsWith(".") && standalone.test(reason)
      && !/["“”«»‘]|\b(?:not|never|if|unless|except|instead|without|or|either|neither|might|could|perhaps|suppose|supposedly)\b/iu.test(claim + " " + antecedent)
      ? reason[0].toUpperCase() + reason.slice(1) + "." : null;
    return { kind: "restatement", antecedent, parts: [claim, reason], ...(standaloneReason ? { standaloneReason } : {}) };
  }
  const duty = DEFERRED_DUTY.exec(sentence);
  if (duty) return { kind: "responsibility", parts: duty.slice(1) };
  const decision = INTERRUPTED_DECISION.exec(sentence);
  if (decision) return { kind: "qualified-decision", parts: [decision[1] + " " + decision[3] + ".", decision[2]] };
  const focus = INTERRUPTED_FOCUS.exec(sentence);
  return focus && /\b(?:is|was|are|were) to be \p{L}+/iu.test(focus[1]) && focus[2].length >= 35
    ? { kind: "delayed-focus", parts: focus.slice(1) } : null;
}

export function latticeEditorialTargets(source, passages) {
  const targets = new Map();
  if (!editorialSentences) return targets;
  for (const paragraph of source.matchAll(/[^\r\n\u2028\u2029]+/gu)) {
    const prior = [];
    for (const row of editorialSentences.segment(paragraph[0])) {
      const sentence = row.segment.trim();
      const start = paragraph.index + row.index + row.segment.length - row.segment.trimStart().length;
      const end = start + sentence.length;
      const unit = passages.find(p => !p.protected && !p.directionFrames?.length && p.startUtf16 <= start && p.endUtf16 >= end);
      // Quotes, literal-bearing work units and fragments retain their dedicated contracts.
      if (unit && sentence.length <= 240 && !/["“”«»‘]|(?:^|\s)'[^']+'/u.test(sentence)
        && !latticeProtectedLiteralMatches(unit.text).length && !targets.has(unit.id)) {
        const shape = editorialStructure(sentence, prior);
        if (shape) {
          // Keep the local comparison bounded even in one very long paragraph.
          const paragraphContext = paragraph[0].length <= 1100 ? paragraph[0] : [...prior.slice(-2), sentence].join(" ").slice(-1100);
          targets.set(unit.id, Object.freeze({ ...shape, parts: Object.freeze(shape.parts), sentence, paragraph: paragraphContext,
            start: start - unit.startUtf16, end: end - unit.startUtf16 }));
        }
      }
      prior.push(sentence);
    }
  }
  return targets;
}

function unresolvedEditorialFit(source, candidate, target) {
  if (!target || source.slice(target.start, target.end) !== target.sentence) return false;
  if (candidate.includes(target.sentence)) return true;
  const sentences = text => Array.from(editorialSentences.segment(text), row => row.segment.trim());
  const candidateSentences = sentences(candidate);
  if (target.standaloneReason) {
    // Confirm the marked edit locally. Other sentences may still need a
    // separate, independently checked revision in the same work unit.
    const neighbors = sentences(source.slice(0, target.start) + source.slice(target.end));
    const reasonCount = lines => lines.filter(line => line === target.standaloneReason).length;
    if (reasonCount(candidateSentences) !== reasonCount(neighbors) + 1) return true;
    const anchors = recapTerms(target.parts[0]);
    const repeatedClaimCount = lines => lines.filter(line => /\b(?:reiterat(?:e|es|ed|ing)|repeat(?:s|ed|ing)?|restat(?:e|es|ed|ing)|once (?:more|again))\b/iu.test(line)
      && anchors.every(term => recapTerms(line).includes(term))).length;
    if (repeatedClaimCount(candidateSentences) > repeatedClaimCount(neighbors)) return true;
  }
  const prior = target.antecedent ? [target.antecedent] : [];
  return candidateSentences.some(line => editorialStructure(line, prior)?.kind === target.kind);
}

export function deterministicPassageReview(sourcePassage, plan, candidate, observeD14Comparison = false) {
  const findings = [];
  const passageId = sourcePassage.id;
  if (typeof candidate?.text !== "string" || candidate.text.length === 0) {
    return Object.freeze([finding("candidate-empty", passageId, "The candidate passage is empty.")]);
  }
  if (candidate.text.length > Math.max(1_400, sourcePassage.text.length * 4 + 400)) {
    findings.push(finding("candidate-expanded", passageId, "The candidate expanded beyond the bounded passage limit."));
  }
  if (containsDisallowedLatticeControls(candidate.text) || containsUnpairedSurrogate(candidate.text)) {
    findings.push(finding("candidate-controls", passageId, "The candidate contains unsupported control characters."));
  }
  if (hasInvalidLatticeBidiIsolates(candidate.text)) {
    findings.push(finding("candidate-bidi-isolates", passageId, "The candidate contains unbalanced or overly nested direction isolates."));
  }
  if (!sameDefaultIgnorableStructure(sourcePassage.text, candidate.text)) {
    findings.push(finding("candidate-invisible-structure", passageId, "The candidate changed protected invisible directional, filler, or Latin-joiner structure."));
  }
  const bidiStructureMatches = sameBidiIsolateStructure(sourcePassage.text, candidate.text);
  if (!bidiStructureMatches || hasRelocatedUniqueIsolateAnchor(sourcePassage.text, candidate.text)) {
    findings.push(finding("candidate-bidi-sequence", passageId, "The candidate changed a source direction-isolate structure or moved unchanged language across its scope."));
  }
  if (!sameLineBreakStructure(sourcePassage.text, candidate.text)) {
    findings.push(finding("candidate-boundaries", passageId, "The candidate changed a source line, paragraph, or stanza boundary."));
  } else if (hasRelocatedUniqueBoundaryAnchor(sourcePassage.text, candidate.text)) {
    findings.push(finding("candidate-boundary-anchor", passageId, "Unchanged source language moved across a line, paragraph, or stanza boundary."));
  }
  if (!sameQuestionStructure(sourcePassage.text, candidate.text)
    || hasRelocatedUniqueQuestionAnchor(sourcePassage.text, candidate.text)) {
    findings.push(finding("candidate-speech-act", passageId, "The candidate changed a source question into a different speech act, or introduced one."));
  } else if (turnsReportIntoCommand(sourcePassage.text, candidate.text)) {
    findings.push(finding("candidate-speech-act", passageId, "Keep the reported commitment, credited actor and ability. The source describes what happened without directing the reader to act."));
  }
  if (introducesBrokenClause(sourcePassage.text, candidate.text)) {
    findings.push(finding("candidate-clause-syntax", passageId, "The rewrite introduced a broken clause or doubled article. Recast the complete sentence with its surrounding text."));
  }
  if (duplicatesSourcePhrase(sourcePassage.text, candidate.text)) {
    findings.push(finding("candidate-duplicated-clause", passageId, "The rewrite repeats a substantial source phrase in the surrounding sentences. Express the idea once, including the text left outside the edit."));
  }
  if (countLatticeWords(candidate.text) > Math.max(120, sourcePassage.wordCount * 3 + 24)) {
    findings.push(finding("candidate-word-growth", passageId, "The candidate added too much unsupported language."));
  }
  if (candidate.layer !== plan.layer) {
    findings.push(finding("candidate-layer", passageId, "The candidate did not use the planned passage layer."));
  }

  const expectedAtomIds = requiredAtomIds(plan);
  if (!Array.isArray(candidate.preservedAtomIds)
    || !sameIdSet(expectedAtomIds, candidate.preservedAtomIds)) {
    findings.push(finding("candidate-atom-claim", passageId, "The candidate did not account for every planned atom exactly once.", expectedAtomIds));
  }

  for (const atom of plan.atoms) {
    if (atom.preservation !== "exact") continue;
    const exactEvidence = atom.evidence.map((item) => item.text).filter(Boolean);
    if (exactEvidence.some((evidence) => literalCount(sourcePassage.text, evidence) !== literalCount(candidate.text, evidence))) {
      findings.push(finding(
        "candidate-exact-atom",
        passageId,
        "Content marked for exact preservation changed or disappeared.",
        [atom.id],
      ));
    }
  }

  findings.push(...exactOccurrenceFindings(sourcePassage.text, candidate.text, passageId));
  findings.push(...protectedLiteralFindings(sourcePassage.text, candidate.text, passageId));

  if (plan.disposition === "rewrite" && !materiallyDifferent(sourcePassage.text, candidate.text)) {
    const nonmaterial = finding("candidate-not-material", passageId, "The planned rewrite copied the source or changed only presentation, not language.");
    findings.push(nonmaterial);
    if (observeD14Comparison === true) {
      try {
        D14_COMPARISONS.set(nonmaterial, Object.freeze({
          sourcePassage, plan, candidate,
          comparison: nonmaterialComparison(sourcePassage.text, candidate.text),
        }));
      } catch {
        // Optional qualification observation cannot affect acceptance.
      }
    }
  }
  if (plan.disposition === "rewrite" && materiallyDifferent(sourcePassage.text, candidate.text)
    && unresolvedEditorialFit(sourcePassage.text, candidate.text, plan.editorialTarget)) {
    findings.push(finding("candidate-editorial-fit", passageId, "Recast the marked source construction in its paragraph. A change elsewhere leaves the original clarity problem in place."));
  }
  if (plan.disposition === "retain-if-conformant" && candidate.text !== sourcePassage.text) {
    findings.push(finding("candidate-retained-changed", passageId, "A passage asserted to be positively conformant was changed."));
  }

  return Object.freeze(findings);
}

export function deterministicBatchReview(batch, analysis, candidate, observeD14Comparison = false) {
  const analysisById = new Map(analysis.passages.map((passage) => [passage.passageId, passage]));
  const candidateById = new Map(candidate.passages.map((passage) => [passage.passageId, passage]));
  const findings = [];
  if (analysisById.size !== batch.passages.length || candidateById.size !== batch.passages.length) {
    findings.push(finding("candidate-coverage", "", "The batch does not account for every passage exactly once."));
  }
  for (const sourcePassage of batch.passages) {
    const plan = analysisById.get(sourcePassage.id);
    const output = candidateById.get(sourcePassage.id);
    if (!plan || !output) {
      findings.push(finding("candidate-passage-missing", sourcePassage.id, "A source passage was omitted."));
      continue;
    }
    findings.push(...deterministicPassageReview(sourcePassage, plan, output, observeD14Comparison));
  }
  const totalLength = candidate.passages.reduce((sum, passage) => sum + String(passage.text ?? "").length, 0);
  if (totalLength > LATTICE_INPUT_SAFETY_LIMIT + 8_000) {
    findings.push(finding("candidate-document-size", "", "The candidate exceeds the document safety boundary."));
  }
  const result = Object.freeze(findings);
  if (observeD14Comparison === true) {
    try {
      rememberBatchD14Comparison(batch, analysis, candidate, result);
    } catch {
      // Missing diagnostic provenance suppresses observation, not review.
    }
  }
  return result;
}

export function deterministicDocumentReview(source, candidate, sentenceJoins = [], candidateById = new Map()) {
  const findings = [];
  if (typeof candidate !== "string" || candidate.length === 0) {
    return Object.freeze([finding("document-empty", "", "The assembled candidate is empty.")]);
  }
  if (candidate.length > LATTICE_INPUT_SAFETY_LIMIT + 8_000) {
    findings.push(finding("document-size", "", "The assembled candidate exceeds the document safety boundary."));
  }
  if (containsDisallowedLatticeControls(candidate) || containsUnpairedSurrogate(candidate)) {
    findings.push(finding("document-unicode", "", "The assembled candidate contains an unsupported or incomplete character."));
  }
  if (containsLatticeNoncharacter(candidate)
    || containsOversizedLatticeGrapheme(candidate)
    || containsOversizedLatticeToken(candidate)
    || countLatticeFormatControls(candidate) > LATTICE_FORMAT_CONTROL_LIMIT) {
    findings.push(finding("document-unicode-bounds", "", "The assembled candidate exceeds a Unicode safety boundary."));
  }
  if (hasInvalidLatticeBidiIsolates(candidate)) {
    findings.push(finding("document-bidi-isolates", "", "The assembled candidate contains unbalanced or overly nested direction isolates."));
  }
  if (!sameDefaultIgnorableStructure(source, candidate)) {
    findings.push(finding("document-invisible-structure", "", "The assembled candidate changed protected invisible directional, filler, or Latin-joiner structure."));
  }
  const bidiStructureMatches = sameBidiIsolateStructure(source, candidate);
  if (!bidiStructureMatches || hasRelocatedUniqueIsolateAnchor(source, candidate)) {
    findings.push(finding("document-bidi-sequence", "", "The assembled candidate changed a source direction-isolate structure or moved unchanged language across its scope."));
  }
  if (!sameLineBreakStructure(source, candidate)) {
    findings.push(finding("document-boundaries", "", "The assembled candidate changed a source line, paragraph, or stanza boundary."));
  } else if (hasRelocatedUniqueBoundaryAnchor(source, candidate)) {
    findings.push(finding("document-boundary-anchor", "", "Unchanged source language moved across a line, paragraph, or stanza boundary."));
  }
  if (!sameQuestionStructure(source, candidate) || hasRelocatedUniqueQuestionAnchor(source, candidate)) {
    findings.push(finding("document-speech-act", "", "The assembled candidate changed a source question into a different speech act, or introduced one."));
  } else if (turnsReportIntoCommand(source, candidate)) {
    findings.push(finding("document-speech-act", "", "Keep the reported commitment, credited actor and ability. The source describes what happened without directing the reader to act."));
  }
  for (const join of sentenceJoins) {
    const left = candidateById.get(join.left), right = candidateById.get(join.right);
    if (left && right && breaksLatticeSentenceJoin(join, left.text, right.text)) {
      findings.push(finding("candidate-clause-syntax", join.right, "Restore the dependent phrase across this sentence boundary. Read the governing words and their complement together."));
    }
  }
  if (introducesBrokenClause(source, candidate)) {
    findings.push(finding("candidate-clause-syntax", "", "The assembled sentence contains a broken clause or doubled article."));
  }
  if (duplicatesSourcePhrase(source, candidate)) {
    findings.push(finding("candidate-duplicated-clause", "", "The assembled wording repeats a source phrase or adjacent proposition."));
  }
  if (countLatticeWords(candidate) > Math.max(1_400, countLatticeWords(source) * 2 + 100)) {
    findings.push(finding("document-word-growth", "", "The assembled candidate added too much unsupported language."));
  }
  findings.push(...exactOccurrenceFindings(source, candidate, ""));
  findings.push(...protectedLiteralFindings(source, candidate, ""));
  return Object.freeze(findings);
}
