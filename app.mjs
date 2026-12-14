import { acceptsScientificName, createStudy, filterSpecies, letterHint, partLabel, referencePhoto, visibleParts } from "./deck.mjs";

const main = document.querySelector("main");
const photoDialog = document.querySelector("#photo-dialog");
const maximumHints = 3;
let photoOpener;
photoDialog.addEventListener("close", () => {
  photoDialog.querySelector("#enlarged-photo").replaceChildren();
  photoOpener?.focus({ preventScroll: true });
});
document.querySelector(".skip-link").addEventListener("click", event => {
  event.preventDefault();
  main.focus();
});
const state = {
  filters: { search: "", family: "", part: "" },
  species: null,
  photoIndex: 0,
  activity: null,
  challengeInput: "",
};

let data;
let study;

function escape(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
}

function sourceLink(url, label = "Biofotoquiz") {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || !["biofotoquiz.ch", "www.biofotoquiz.ch", "image.biofotoquiz.ch"].includes(parsed.hostname)) return "";
    return `<a href="${escape(parsed.href)}" target="_blank" rel="noopener noreferrer">${escape(label)}</a>`;
  } catch {
    return "";
  }
}

function picture(photo, alt, classes = "", eager = false) {
  if (!photo) return '<div class="image-placeholder">Image unavailable</div>';
  const name = encodeURIComponent(new URL(photo.url).pathname.split("/").at(-1));
  const localServer = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
  const alternatives = location.protocol === "file:"
    ? ["./photos/", "../tmp/Biofotoquiz_Pilot_Photos/", "../tmp/Biofotoquiz_Pass2_Photos/", "../tmp/Biofotoquiz_Pass3_Photos/"]
      .map(folder => folder + name)
    : (localServer ? ["./media/" + name] : []);
  alternatives.push(photo.url);
  const first = alternatives.shift();
  return `<img class="${classes}" src="${escape(first)}"
    data-fallbacks="${escape(JSON.stringify(alternatives))}" alt="${escape(alt)}" ${eager ? "" : 'loading="lazy"'} decoding="async">`;
}

function imageError(event) {
  const img = event.target;
  if (!(img instanceof HTMLImageElement) || !("fallbacks" in img.dataset)) return;
  const alternatives = JSON.parse(img.dataset.fallbacks ?? "[]");
  if (alternatives.length) {
    img.src = alternatives.shift();
    img.dataset.fallbacks = JSON.stringify(alternatives);
    return;
  }
  const replacement = document.createElement("div");
  replacement.className = "image-placeholder";
  replacement.textContent = "Image unavailable";
  img.replaceWith(replacement);
}

main.addEventListener("error", imageError, true);
photoDialog.addEventListener("error", imageError, true);

function zoomablePicture(photo, alt, classes) {
  return `<button type="button" class="photo-zoom ${classes}" data-action="enlarge-photo" aria-label="Enlarge photo">
    ${picture(photo, alt, "", true)}
    <span class="photo-zoom-label" aria-hidden="true">Enlarge</span>
  </button>`;
}

function option(value, label, current = "") {
  return `<option value="${escape(value)}" ${value === current ? "selected" : ""}>${escape(label)}</option>`;
}

function title(heading, description) {
  return `<div class="page-title"><h1 data-focus tabindex="-1">${heading}</h1><p>${description}</p></div>`;
}

function route() {
  const [section, detail] = location.hash.slice(1).split("/");
  return { section: ["browse", "practice", "challenge"].includes(section) ? section : "browse", detail };
}

function focusHeading() {
  main.querySelector("[data-focus]")?.focus({ preventScroll: true });
}

function render({ focus = false } = {}) {
  if (!study) return;
  const current = route();
  document.querySelectorAll("[data-tab]").forEach(link => {
    if (link.dataset.tab === current.section) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  if (current.section === "practice") renderPractice();
  else if (current.section === "challenge") renderChallenge(current.detail);
  else {
    const row = study.byNumber.get(Number(current.detail));
    if (row) renderSpecies(row);
    else renderBrowse();
  }
  if (focus) focusHeading();
}

function renderBrowse() {
  const families = [...new Set(study.rows.map(row => row.family).filter(Boolean))].sort();
  const parts = [...new Set(study.rows.flatMap(row => row.photos.flatMap(visibleParts)))].sort();
  const specimens = [14, 3, 44].map(number => study.byNumber.get(number)).filter(Boolean);
  main.innerHTML = `
    <section class="hero">
      <div class="hero-copy">
        <h1 data-focus tabindex="-1">Tree &amp; shrub<br>identification</h1>
        <p>Study the 50 assigned species using reviewed photos, visible traits, and look-alike comparisons.</p>
        <a class="button button-accent" href="#practice">Start practice</a>
      </div>
      <div class="hero-specimens">
        ${specimens.map(row => `
          <a href="#browse/${row.roster_number}" class="hero-specimen">
            ${picture(referencePhoto(row), row.scientific_name, "", true)}
            <i>${escape(row.scientific_name)}</i>
          </a>`).join("")}
      </div>
    </section>
    <section class="index" aria-labelledby="index-title">
      <div class="section-title"><h2 id="index-title">Species index</h2><p id="result-count" role="status"></p></div>
      <form id="filters" class="filters" role="search">
        <label>Search species or family
          <input type="search" name="search" value="${escape(state.filters.search)}" placeholder="e.g. Quercus or Fagaceae" autocomplete="off">
        </label>
        <label>Family
          <select name="family">${option("", "All families", state.filters.family)}${families.map(family => option(family, family, state.filters.family)).join("")}</select>
        </label>
        <label>Visible part
          <select name="part">${option("", "All parts", state.filters.part)}${parts.map(part => option(part, partLabel(part), state.filters.part)).join("")}</select>
        </label>
        <button type="reset" class="button button-text">Reset filters</button>
      </form>
      <div id="species-grid" class="species-grid"></div>
    </section>`;
  const form = main.querySelector("#filters");
  form.addEventListener("submit", event => event.preventDefault());
  form.addEventListener("input", () => {
    state.filters = Object.fromEntries(new FormData(form));
    renderCards();
  });
  form.addEventListener("reset", event => {
    event.preventDefault();
    state.filters = { search: "", family: "", part: "" };
    for (const element of form.elements) if (element.name) element.value = "";
    renderCards();
  });
  renderCards();
}

function renderCards() {
  const rows = filterSpecies(study.rows, state.filters);
  main.querySelector("#result-count").textContent = `${rows.length} of ${study.rows.length} species`;
  main.querySelector("#species-grid").innerHTML = rows.length ? rows.map(row => `
    <a class="species-card" href="#browse/${row.roster_number}">
      <div class="card-image">${picture(referencePhoto(row, state.filters.part), "")}</div>
      <div class="card-copy">
        <h3><i>${escape(row.scientific_name)}</i></h3>
        <p>${escape(row.family)} <span aria-hidden="true">·</span> ${row.photos.length} ${row.photos.length === 1 ? "photo" : "photos"}</p>
      </div>
    </a>`).join("") : '<p class="empty">No species match these filters.</p>';
}

function renderSpecies(row, restorePhotoFocus = false) {
  if (state.species !== row.roster_number) {
    state.species = row.roster_number;
    state.photoIndex = Math.max(0, row.photos.indexOf(referencePhoto(row, state.filters.part) ?? referencePhoto(row)));
  }
  const selected = row.photos[state.photoIndex];
  const height = row.height_cm
    ? `${row.height_cm.min / 100}–${row.height_cm.max / 100} m` : "";
  const bloom = row.blooming_months;
  const period = bloom?.start && bloom?.end
    ? (bloom.start === bloom.end ? bloom.start : `${bloom.start}–${bloom.end}`)
    : (bloom?.start || bloom?.end ? `${bloom.start ? "From" : "Through"} ${bloom.start ?? bloom.end} (partial)` : "");
  const metadata = [["Family", row.family], ["Height", height], ["Blooming", period]];
  const flags = data.photo_gap_audit?.unresolved_views.filter(gap => gap.scientific_name === row.scientific_name) ?? [];
  main.innerHTML = `
    <a class="back-link" href="#browse">Species index</a>
    <div class="species-heading">
      <h1 data-focus tabindex="-1"><i>${escape(row.biofotoquiz_name || row.scientific_name)}</i></h1>
      <p>${escape(row.family)} <span aria-hidden="true">·</span> Course roster ${row.roster_number} of ${study.rows.length}</p>
    </div>
    <div class="detail-layout">
      <section class="photo-gallery" aria-label="Specimen photographs">
        <figure>
          ${zoomablePicture(selected, `${row.scientific_name} displaying ${visibleParts(selected).map(partLabel).join(", ")}`, "photo-stage")}
          <figcaption>
            <div class="part-list">${visibleParts(selected).map(part => `<span>${escape(partLabel(part))}</span>`).join("")}</div>
            <p>${escape(selected.visual_review?.observation ?? "")}</p>
            <p class="credit">${escape(selected.credit)} · ${sourceLink(selected.source_page)}</p>
          </figcaption>
        </figure>
        ${row.photos.length > 1 ? `<div class="photo-picker" aria-label="Choose a photograph">
          ${row.photos.map((photo, index) => `<button type="button" data-action="photo" data-index="${index}"
            aria-label="Photo ${index + 1}: ${escape(visibleParts(photo).map(partLabel).join(", "))}" aria-pressed="${index === state.photoIndex}">${picture(photo, "")}</button>`).join("")}
        </div>` : ""}
      </section>
      <aside class="detail-notes">
        <h2>Identification clues</h2>
        <ul class="clues">${row.study_clues.map(clue => `<li><button type="button" data-action="photo" data-index="${row.photos.findIndex(photo => photo.url === clue.evidence_photo_url)}">${escape(clue.text)} <span>View photo</span></button></li>`).join("")}</ul>
        ${flags.length ? `<div class="gap-note"><h3>Views still missing</h3><ul>${flags.map(gap => `<li>${escape(gap.view)}</li>`).join("")}</ul></div>` : ""}
        <h2>Source details</h2>
        <dl class="metadata">${metadata.filter(([, value]) => value).map(([key, value]) => `<div><dt>${key}</dt><dd>${escape(value)}</dd></div>`).join("")}</dl>
        ${sourceLink(row.source_url, "Species record on Biofotoquiz")}
      </aside>
    </div>`;
  if (restorePhotoFocus) main.querySelector(`.photo-picker [data-index="${state.photoIndex}"]`)?.focus();
}

const modes = [
  ["detective", "Tree Detective", "Name the species shown in each of 10 photographs."],
  ["duel", "Look-Alike Duel", "Compare visible features in one group or practice all 28 curated questions."],
  ["match", "Match the Specimen", "Pair three photographs with their names on each of three boards."],
];

function renderPractice() {
  const activity = state.activity;
  if (activity?.section === "practice") {
    if (activity.mode === "match") renderMatch(activity);
    else renderQuestions(activity);
    return;
  }
  main.innerHTML = `
    ${title("Practice", "Choose a way to study the reviewed specimens.")}
    <div class="mode-list">${modes.map(([id, name, description]) => `
      <section class="mode">
        <h2>${name}</h2><p>${description}</p>
        ${id === "detective" ? `<label>Answer style
          <select id="detective-format"><option value="choice">Multiple choice</option><option value="type">Type the scientific name</option></select>
        </label>` : ""}
        ${id === "duel" ? `<label>Comparison group
          <select id="duel-group">${option("", "All groups")}${study.groupRows.map(group => option(group.id, group.title)).join("")}</select>
        </label>` : ""}
        <button class="button button-primary" data-action="start" data-mode="${id}">Start ${name}</button>
      </section>`).join("")}
    </div>
    <section class="comparisons" aria-labelledby="comparison-title">
      <h2 id="comparison-title">Study comparisons</h2>
      <div class="comparison-list">${data.identification_deck.unscored_comparisons.map(item => `
        <details><summary>${escape(item.title)}</summary>
          <p>${escape(item.note)}</p>
          <div class="comparison-photos">${item.evidence.map(e => {
            const row = study.byNumber.get(e.roster_number);
            const photo = study.photo(e.roster_number, e.photo_url);
            return `<figure>${picture(photo, row.scientific_name)}<figcaption>
              <i>${escape(row.scientific_name)}</i> · ${escape(photo?.credit ?? "")} · ${sourceLink(photo?.source_page)}
            </figcaption></figure>`;
          }).join("")}</div>
        </details>`).join("")}</div>
    </section>`;
}

function randomSeed() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), byte => alphabet[byte % alphabet.length]).join("");
}

function startActivity(mode, seed, { group = "", format = "choice" } = {}) {
  const section = mode === "challenge" ? "challenge" : "practice";
  const pieces = mode === "match" ? study.match(seed)
    : mode === "duel" ? study.duel(seed, group)
      : study.detective(seed);
  state.activity = {
    mode, section, pieces, position: 0, score: 0, answered: false, selected: null,
    format: mode === "detective" ? format : "choice", hintCount: 0, helpedCorrect: 0, guess: "",
  };
  if (section === "challenge") {
    state.activity.code = study.challengeCode(seed);
    state.challengeInput = state.activity.code;
  }
  render({ focus: true });
}

function renderChallenge(detail) {
  const activity = state.activity;
  if (activity?.section === "challenge") {
    renderQuestions(activity);
    return;
  }
  const code = detail || state.challengeInput;
  main.innerHTML = `
    ${title("Same Deck Challenge", "Share a code to get the same ten specimens and answer order. Everyone plays without hints.")}
    <div class="challenge-panel">
      <section><h2>Create a deck</h2>
        <button class="button button-primary" data-action="create-challenge">Create challenge</button>
      </section>
      <form id="join-form">
        <h2>Join a deck</h2>
        <label for="join-code">Challenge code</label>
        <input id="join-code" name="code" type="text" autocomplete="off" spellcheck="false"
          value="${escape(code)}" placeholder="${escape(study.version)}-XXXXXX" required>
        <button class="button button-primary">Join challenge</button>
        <p class="form-error" id="challenge-message" role="status"></p>
      </form>
    </div>`;
  main.querySelector("#join-form").addEventListener("submit", event => {
    event.preventDefault();
    const input = new FormData(event.currentTarget).get("code");
    state.challengeInput = input;
    const seed = study.parseChallenge(input);
    if (seed) startActivity("challenge", seed);
    else main.querySelector("#challenge-message").textContent = `Enter a valid code for edition ${study.version}.`;
  });
}

function nameOf(number) {
  const row = study.byNumber.get(number);
  return row.biofotoquiz_name || row.scientific_name;
}

function scoreHeader(a, label) {
  return `<div class="session-bar"><button class="button button-text" data-action="exit">${a.section === "practice" ? "Practice modes" : "Challenge setup"}</button>
    <span>${label} ${a.position + 1} of ${a.pieces.length}</span></div>`;
}

function challengeBar(a) {
  if (!a.code) return "";
  return `<div class="challenge-code"><code>${escape(a.code)}</code>
    <button class="button button-outline" data-action="copy-code">Copy code</button>
    <span id="copy-status" role="status"></span>
  </div>`;
}

function hintAvailable(a) {
  return a.mode === "detective" || a.mode === "duel";
}

function answerQuestion(a, selected) {
  if (a.answered) return;
  a.selected = selected;
  if (selected === a.pieces[a.position].answer) {
    a.score++;
    if (a.hintCount) a.helpedCorrect++;
  }
  a.answered = true;
  render();
  main.querySelector('[data-action="next"]').focus();
}

function renderQuestions(a) {
  const question = a.pieces[a.position];
  if (!question) {
    renderResults(a, a.pieces.length);
    return;
  }
  const correct = a.selected === question.answer;
  const typed = a.format === "type";
  main.innerHTML = `${scoreHeader(a, "Question")}${challengeBar(a)}
    <section class="quiz-layout">
      ${zoomablePicture(question.photo, "Specimen to identify", "question-photo")}
      <div class="question-content">
        <h1 data-focus tabindex="-1">${escape(question.prompt)}</h1>
        ${typed ? `<form id="recall-form" class="recall-form">
          <label>Scientific name
            <input name="guess" type="text" autocapitalize="none" autocomplete="off" spellcheck="false"
              enterkeyhint="done" value="${escape(a.guess)}" required ${a.answered ? "disabled" : ""}>
          </label>
          ${a.answered ? "" : '<button class="button button-primary">Check name</button>'}
          <p id="recall-message" class="form-error" role="status"></p>
        </form>` : `<div class="answers">
          ${question.choices.map((number, index) => {
            const status = !a.answered ? "" : number === question.answer ? "correct" : number === a.selected ? "incorrect" : "";
            const label = status === "correct" ? '<span class="answer-status">Correct answer</span>'
              : status === "incorrect" ? '<span class="answer-status">Your answer</span>' : "";
            return `<button type="button" class="answer ${status}" data-action="answer" data-number="${number}" ${a.answered ? "disabled" : ""}>
              <span class="answer-key">${String.fromCharCode(65 + index)}</span>
              <i>${escape(nameOf(number))}</i>${label}
            </button>`;
          }).join("")}
        </div>`}
        ${hintAvailable(a) ? `<p id="letter-hint" class="letter-hint" role="status">${a.hintCount ? escape(letterHint(nameOf(question.answer), a.hintCount)) : ""}</p>` : ""}
        ${a.answered ? `<div class="feedback" role="status">
          <strong>${correct ? "Correct" : a.selected === null ? "Skipped" : "Review this one"}
            ${typed ? ` · <i>${escape(nameOf(question.answer))}</i>` : ""}</strong>
          <p>${escape(question.explanation)}</p>
          <p class="credit">${escape(question.photo.credit)} · ${sourceLink(question.photo.source_page)}</p>
        </div>
        <button class="button button-primary" data-action="next">${a.position + 1 === a.pieces.length ? "See results" : "Next question"}</button>`
          : `<div class="quiz-tools">
            ${hintAvailable(a) ? `<button class="button button-outline" data-action="hint" ${a.hintCount >= maximumHints ? "disabled" : ""}>Reveal a letter</button>` : ""}
            <button class="button button-text" data-action="skip">Skip question</button>
          </div>`}
      </div>
    </section>`;
  main.querySelector("#recall-form")?.addEventListener("submit", event => {
    event.preventDefault();
    if (a.answered) return;
    const guess = new FormData(event.currentTarget).get("guess").trim();
    if (!guess) {
      main.querySelector("#recall-message").textContent = "Enter a genus and species name.";
      return;
    }
    a.guess = guess;
    answerQuestion(a, acceptsScientificName(study.byNumber.get(question.answer), guess) ? question.answer : -1);
  });
}

function renderMatch(a) {
  const board = a.pieces[a.position];
  if (!board) {
    renderResults(a, a.pieces.flatMap(item => item.specimens).length);
    return;
  }
  main.innerHTML = `${scoreHeader(a, "Board")}
    ${title("Match the Specimen", "Choose one species name for each photograph.")}
    <form id="match-form">
      <div class="match-grid">${board.specimens.map((specimen, index) => {
        const selected = a.selected?.[index];
        const correct = selected === specimen.answer;
        return `<section class="match-card">
          ${zoomablePicture(specimen.photo, `Specimen ${index + 1}`, "match-photo")}
          <label for="specimen-${index}">Specimen ${index + 1}
            <select id="specimen-${index}" name="specimen-${index}" required ${a.answered ? "disabled" : ""}>
              ${option("", "Choose a species")}
              ${board.choices.map(number => option(String(number), nameOf(number), String(selected))).join("")}
            </select>
          </label>
          ${a.answered ? `<div class="feedback">
            <strong>${correct ? "Correct" : "Answer"} · <i>${escape(nameOf(specimen.answer))}</i></strong>
            <p>${escape(specimen.explanation)}</p>
            <p class="credit">${escape(specimen.photo.credit)} · ${sourceLink(specimen.photo.source_page)}</p>
          </div>` : ""}
        </section>`;
      }).join("")}</div>
      <div class="session-actions">
        ${a.answered ? `<button type="button" class="button button-primary" data-action="next">${a.position + 1 === a.pieces.length ? "See results" : "Next board"}</button>`
          : '<button class="button button-primary">Check matches</button><p class="form-error" id="match-message" role="status"></p>'}
      </div>
    </form>`;
  main.querySelector("#match-form").addEventListener("submit", event => {
    event.preventDefault();
    if (a.answered) return;
    const selected = [...new FormData(event.currentTarget).values()].map(Number);
    if (new Set(selected).size !== board.specimens.length) {
      main.querySelector("#match-message").textContent = "Use each species name once.";
      return;
    }
    a.selected = selected;
    a.score += selected.filter((number, index) => number === board.specimens[index].answer).length;
    a.answered = true;
    render();
    main.querySelector('[data-action="next"]').focus();
  });
}

function renderResults(a, total) {
  main.innerHTML = `<section class="result-panel">
    <h1 data-focus tabindex="-1">Round complete</h1>
    <p class="final-score"><strong>${a.score}</strong> / ${total}</p>
    <p>${a.mode === "match" ? "Specimens matched correctly" : "Questions answered correctly"}</p>
    ${a.helpedCorrect ? `<p class="credit">${a.score - a.helpedCorrect} unaided · ${a.helpedCorrect} with hints</p>` : ""}
    ${a.code ? `${challengeBar(a)}
      <button class="button button-outline" data-action="copy-result" data-total="${total}">Copy result</button>` : ""}
    <button class="button button-primary" data-action="exit">${a.code ? "Back to challenges" : "Back to practice"}</button>
  </section>`;
}

async function copyText(value) {
  const status = main.querySelector("#copy-status");
  try {
    await navigator.clipboard.writeText(value);
    status.textContent = "Copied.";
  } catch {
    status.textContent = value;
  }
}

main.addEventListener("click", event => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const a = state.activity;
  switch (button.dataset.action) {
    case "enlarge-photo": {
      const image = button.querySelector("img");
      if (!image) return;
      photoOpener = button;
      photoDialog.querySelector("#enlarged-photo").replaceChildren(image.cloneNode());
      photoDialog.showModal();
      break;
    }
    case "photo": {
      const row = study.byNumber.get(state.species);
      const index = Number(button.dataset.index);
      if (!row?.photos[index]) return;
      state.photoIndex = index;
      renderSpecies(row, true);
      break;
    }
    case "start":
      startActivity(button.dataset.mode, randomSeed(), {
        group: main.querySelector("#duel-group")?.value,
        format: main.querySelector("#detective-format")?.value,
      });
      break;
    case "create-challenge":
      startActivity("challenge", randomSeed());
      break;
    case "copy-code":
      copyText(a.code);
      break;
    case "copy-result":
      copyText(`Plant Systematics I · ${a.score}/${button.dataset.total} · ${a.code}`);
      break;
    case "hint":
      if (!a || a.answered || !hintAvailable(a) || a.hintCount >= maximumHints) return;
      a.hintCount++;
      main.querySelector("#letter-hint").textContent = letterHint(nameOf(a.pieces[a.position].answer), a.hintCount);
      if (a.hintCount >= maximumHints) {
        button.textContent = "All hints shown";
        button.disabled = true;
      } else {
        button.textContent = "Reveal another letter";
      }
      break;
    case "answer":
    case "skip":
      if (!a || a.answered) return;
      answerQuestion(a, button.dataset.action === "skip" ? null : Number(button.dataset.number));
      break;
    case "next":
      if (!a?.answered) return;
      a.position++;
      a.answered = false;
      a.selected = null;
      a.hintCount = 0;
      a.guess = "";
      render({ focus: true });
      break;
    case "exit":
      state.activity = null;
      if (route().detail) location.hash = route().section;
      else render({ focus: true });
      break;
  }
});

window.addEventListener("hashchange", () => {
  if (route().section !== state.activity?.section) state.activity = null;
  render({ focus: true });
  window.scrollTo(0, 0);
});

try {
  const included = document.querySelector("#field-guide-data");
  if (included) {
    data = JSON.parse(included.textContent);
  } else {
    const response = await fetch("./species.json");
    if (!response.ok) throw new Error("Dataset unavailable");
    data = await response.json();
  }
  study = createStudy(data);
  render();
} catch (error) {
  main.innerHTML = "<h1>The field guide could not load</h1><p>Open the site using Open_Plant_Systematics_Study.cmd, then reload this page.</p>";
  console.error(error);
} finally {
  main.removeAttribute("aria-busy");
}
