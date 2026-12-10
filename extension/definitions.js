(() => {
  const shortForm = String.raw`[A-Za-z0-9]+(?:[-–][A-Za-z0-9]+)*\.?`;
  const validForm = new RegExp(`^${shortForm}$`, "u");
  const word = String.raw`[\p{L}\p{N}]+(?:[’'][\p{L}]+)?`;
  const join = String.raw`[\s\-\u2010-\u2013]+`;
  const phraseAtStart = new RegExp(`^\\s*(${word}(?:${join}${word})*)`, "u");
  const phraseAtEnd = new RegExp(`(${word}(?:${join}${word})*)\\s*$`, "u");
  const wordsInPhrase = new RegExp(word, "gu");
  const leftBoundary = String.raw`(?<!(?!Δ)[\p{L}\p{N}_])`;
  const rightBoundary = String.raw`(?![\p{L}\p{N}_])`;
  const afterExpansion = new RegExp(`\\(\\s*(${shortForm})\\s*(?=[),;])`, "gu");
  const beforeExpansion = new RegExp(`${leftBoundary}(${shortForm})\\s*\\(([^()]{1,180})\\)`, "dgu");
  const glossaryEntry = new RegExp(`(?:^|[.;])\\s*(${shortForm})[,:]\\s+([^;.]{1,180})`, "dgu");
  const connectors = new Set(["a", "an", "and", "at", "by", "for", "in", "of", "on", "or", "the", "to", "with"]);
  const proseWords = new Set([...connectors, "am", "as", "be", "do", "he", "if", "is", "it", "me", "no", "so", "up", "us", "we"]);
  const normalize = (text) => text.replace(/\s+/gu, " ").trim();

  function isShortForm(text) {
    const core = text.replace(/[-–.]/g, "");
    return validForm.test(text) && core.length >= 2 && core.length <= 15 &&
      /[a-z]/i.test(core) && (text.endsWith(".") || !/^[A-Z]?[a-z]{4,}$/.test(core));
  }

  function matchExpansion(acronym, text, flexible = false) {
    const letters = acronym.replace(/[-–.]/g, "").toLowerCase();
    const startsWithNumber = /^\d/.test(letters);
    const phrase = text.match(phraseAtEnd)?.[1] ?? "";
    const words = [...phrase.matchAll(wordsInPhrase)];
    let remaining = new Set([letters.length - 1]);
    for (let index = words.length - 1; index >= 0 && remaining.size; index -= 1) {
      const [part] = words[index];
      const lower = part.toLowerCase();
      const digit = startsWithNumber ? lower.search(/\d/) : -1;
      const segment = digit > 0 ? lower.slice(digit) : lower;
      // A connector can count as an initial or be skipped.
      const next = index < words.length - 1 && connectors.has(lower) ? new Set(remaining) : new Set();
      for (const letter of remaining) {
        if (lower[0] === letters[letter]) next.add(letter - 1);
        if (!flexible) continue;
        let cursor = segment.length - 1;
        for (let first = letter; first >= 0 && cursor >= 0; first -= 1) {
          // The first character used from each word must be its initial.
          if (segment[0] === letters[first]) next.add(first - 1);
          cursor = segment.lastIndexOf(letters[first], cursor);
          if (cursor <= 0) break;
          cursor -= 1;
        }
      }
      if (next.has(-1)) return phrase.slice(words[index].index);
      remaining = next;
    }
    return null;
  }

  function findDefinitions(blocks) {
    const definitions = new Map();
    for (const block of blocks) {
      const { text, titled = [] } = block;
      const candidates = [...titled];
      for (const match of text.matchAll(afterExpansion)) {
        const [, acronym] = match;
        if (!isShortForm(acronym)) continue;
        const tail = text.slice(Math.max(0, match.index - 180), match.index);
        const expansion = matchExpansion(acronym, tail) ?? matchExpansion(acronym, tail, true);
        if (expansion) {
          const source = match.index - (tail.length - tail.trimEnd().length) - expansion.length;
          candidates.push({ offset: match.index, acronym, expansion: normalize(expansion), source });
        }
      }
      for (const pattern of [beforeExpansion, glossaryEntry]) {
        for (const { 1: acronym, 2: description, index: offset, indices } of text.matchAll(pattern)) {
          if (!isShortForm(acronym)) continue;
          const phrase = normalize(description.match(phraseAtStart)?.[1] ?? "");
          const words = [...phrase.matchAll(wordsInPhrase)];
          const ends = pattern === glossaryEntry ? words.map(({ 0: part, index }) => index + part.length) : [phrase.length];
          const matches = (end, flexible) => {
            const prefix = phrase.slice(0, end);
            return prefix && matchExpansion(acronym, prefix, flexible) === prefix;
          };
          if (ends.some(end => matches(end, false)) || ends.some(end => matches(end, true))) {
            const source = indices[2][0] + (description.length - description.trimStart().length);
            const expansion = pattern === glossaryEntry ? normalize(description) : phrase;
            candidates.push({ offset, acronym, expansion, source });
          }
        }
      }
      candidates.sort((left, right) => left.offset - right.offset);
      for (const { acronym, expansion, offset, source = offset } of candidates) {
        if (expansion && !definitions.has(acronym)) definitions.set(acronym, { expansion, block, source });
      }
    }
    return definitions;
  }

  function createMentionPattern(definitions) {
    const acronyms = [...definitions.keys()].sort((left, right) => right.length - left.length);
    const alternatives = acronyms.map(acronym => proseWords.has(acronym)
      ? `${acronym}(?=[-–])`
      : acronym.replaceAll(".", "\\."));
    return alternatives.length
      ? new RegExp(`${leftBoundary}(${alternatives.join("|")})(?:s)?${rightBoundary}`, "gu")
      : null;
  }

  globalThis.acronymReaderDefinitions = { findDefinitions, createMentionPattern, isShortForm };
})();
