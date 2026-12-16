// Forgiving comparison for typed acronym answers.
export function normalize(text) {
  return String(text)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(and|the|of|a)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function editDistance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

// Small typos pass (about one per 12 letters, at most 2). Different words do not.
export function isMatch(typed, card) {
  const guess = normalize(typed);
  if (!guess) return false;
  return [card.correct, ...(card.accept || [])].some((answer) => {
    const target = normalize(answer);
    const allowed = Math.min(2, Math.floor(target.length / 12));
    return Math.abs(target.length - guess.length) <= allowed && editDistance(guess, target) <= allowed;
  });
}
