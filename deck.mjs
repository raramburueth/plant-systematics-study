export function normalize(text) {
  return text.normalize("NFKD").replace(/\p{Mark}/gu, "").toLowerCase().trim().replace(/\s+/g, " ");
}

export function acceptsScientificName(row, guess) {
  const given = normalize(guess);
  return Boolean(given) && [row.scientific_name, row.biofotoquiz_name]
    .filter(Boolean).some(name => normalize(name) === given);
}

export function letterHint(name, level) {
  const words = name.trim().split(/\s+/u);
  return words.map((word, index) => {
    const letters = Array.from(word);
    const count = Math.min(index === 0 ? 1 : index === 1 ? level : 0, Math.max(0, letters.length - 1));
    return letters.slice(0, count).join("") + "·".repeat(letters.length - count);
  }).join(" ");
}

const labels = {
  aril: "Aril", bark: "Bark", bud: "Bud", catkin: "Catkin", cone: "Cone",
  dormant_bud: "Dormant bud", flower: "Flower", fruit: "Fruit", habit: "Habit",
  leaf: "Leaf", needle: "Needle", spine: "Spine", twig: "Twig",
};

export function partLabel(part) {
  return labels[part] ?? part.replaceAll("_", " ");
}

export function visibleParts(photo) {
  return photo.visual_review?.visible_parts ?? [];
}

export function filterSpecies(rows, { search = "", family = "", part = "" } = {}) {
  const words = normalize(search).split(" ").filter(Boolean);
  return rows.filter(row => {
    const label = normalize([row.scientific_name, row.biofotoquiz_name, row.name_as_supplied, row.family].filter(Boolean).join(" "));
    return words.every(word => label.includes(word))
      && (!family || row.family === family)
      && (!part || row.photos.some(photo => visibleParts(photo).includes(part)));
  });
}

export function referencePhoto(row, part = "") {
  const photos = row.photos;
  if (part) return photos.find(photo => visibleParts(photo).includes(part)) ?? null;
  return photos.find(photo => visibleParts(photo).some(view => view === "leaf" || view === "needle")) ?? photos[0];
}

function hash(text) {
  let value = 2166136261;
  for (const char of text) value = Math.imul(value ^ char.codePointAt(0), 16777619);
  return value >>> 0;
}

function randomFrom(seed) {
  let state = hash(seed);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let number = Math.imul(state ^ (state >>> 15), state | 1);
    number ^= number + Math.imul(number ^ (number >>> 7), number | 61);
    return ((number ^ (number >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffled(items, random) {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [copy[index], copy[other]] = [copy[other], copy[index]];
  }
  return copy;
}

export function createStudy(data) {
  const rows = [...data.species].sort((a, b) => a.roster_number - b.roster_number);
  const byNumber = new Map(rows.map(row => [row.roster_number, row]));
  const groupRows = data.identification_deck.scored_comparison_groups;
  const photo = (number, url) => byNumber.get(number)?.photos.find(item => item.url === url);
  const evidence = (number, selectedPhoto) => {
    const row = byNumber.get(number);
    return row.study_clues.find(clue => clue.evidence_photo_url === selectedPhoto.url)?.text
      ?? selectedPhoto.visual_review.observation;
  };
  const duelQuestions = groupRows.flatMap(group => group.questions.map(question => ({
    id: question.id,
    group: group.id,
    answer: question.answer_roster_number,
    choices: group.choice_roster_numbers,
    prompt: question.prompt,
    photo: photo(question.answer_roster_number, question.evidence_photo_url),
    explanation: question.explanation,
  })));
  const eligible = rows.filter(row => row.photos.some(item => item.visual_review));
  const fingerprint = JSON.stringify([
    eligible.map(row => [
      row.roster_number, row.scientific_name, row.family,
      row.photos.map(item => [item.url, visibleParts(item)]),
    ]),
    duelQuestions.map(question => [question.id, question.answer, question.choices, question.photo?.url, question.prompt]),
  ]);
  const version = `PS1-${hash(fingerprint).toString(36).padStart(7, "0").toUpperCase()}`;

  function photoQuestion(row, random) {
    const number = row.roster_number;
    const reviewed = row.photos.filter(item => item.visual_review);
    const specimens = reviewed.filter(item => visibleParts(item).some(part => part === "leaf" || part === "needle"));
    const selectedPhoto = shuffled(specimens.length ? specimens : reviewed, random)[0];
    const others = eligible.filter(item => item.roster_number !== number);
    const relatives = shuffled(others.filter(item => item.family === row.family), random);
    const rest = shuffled(others.filter(item => item.family !== row.family), random);
    return {
      id: `photo-${number}`,
      answer: number,
      choices: shuffled([number, ...[...relatives, ...rest].slice(0, 3).map(item => item.roster_number)], random),
      prompt: "Which species is shown?",
      photo: selectedPhoto,
      explanation: evidence(number, selectedPhoto),
    };
  }

  function detective(seed, count = 10) {
    const random = randomFrom(`photo:${seed}`);
    return shuffled(eligible, random).slice(0, count).map(row => photoQuestion(row, random));
  }

  function duel(seed, group = "") {
    const random = randomFrom(`duel:${seed}`);
    const pool = group ? duelQuestions.filter(question => question.group === group) : duelQuestions;
    return shuffled(pool, random).map(question => ({ ...question, choices: shuffled(question.choices, random) }));
  }

  function match(seed, count = 3) {
    const random = randomFrom(`match:${seed}`);
    const candidates = shuffled(eligible.filter(row => referencePhoto(row)), random).slice(0, count * 3);
    const boards = [];
    for (let index = 0; index + 2 < candidates.length; index += 3) {
      const group = candidates.slice(index, index + 3);
      boards.push({
        choices: shuffled(group.map(row => row.roster_number), random),
        specimens: group.map(row => ({
          answer: row.roster_number,
          photo: referencePhoto(row),
          explanation: evidence(row.roster_number, referencePhoto(row)),
        })),
      });
    }
    return boards;
  }

  function challengeCode(seed) {
    return `${version}-${seed.toUpperCase()}`;
  }

  function parseChallenge(code) {
    const prefix = `${version}-`;
    const value = code.trim().toUpperCase();
    if (!value.startsWith(prefix)) return null;
    const seed = value.slice(prefix.length);
    return /^[A-Z0-9]{4,12}$/.test(seed) ? seed : null;
  }

  return { rows, byNumber, groupRows, photo, evidence, version, detective, duel, match, challengeCode, parseChallenge };
}
