/*
 * Connects the page to the sums (savings.js) and the stub collector (collector.js).
 * Words, ranges and choices live in index.html. This file reads them from there.
 */
(() => {
  "use strict";

  const MAX_TEXT_LENGTH = 80;
  const MESSAGE_DELAY = 200;

  const byId = (id) => document.getElementById(id);
  const hoursFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
  const dollarFormat = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  const count = (value, word) => `${hoursFormat.format(value)} ${word}${value === 1 ? "" : "s"}`;

  function setError(element, input, message) {
    element.textContent = message;
    element.hidden = message === "";
    if (input) {
      if (message) input.setAttribute("aria-invalid", "true");
      else input.removeAttribute("aria-invalid");
    }
  }

  /* 1. Savings preview ----------------------------------------------------- */

  const numbers = {}; // the last valid number from each box
  let statusTimer = 0;

  function show(name, text) {
    document.querySelector(`[data-out="${name}"]`).textContent = text;
  }

  function updateSavings() {
    const n = numbers;
    const s = Savings.calculate(n);

    show("dispatchSaved", hoursFormat.format(s.dispatchSaved));
    show("cardsSaved", hoursFormat.format(s.cardsSaved));
    show("totalSaved", hoursFormat.format(s.totalSaved));
    show("moneySaved", dollarFormat.format(s.moneySaved));

    const longest = Math.max(s.dispatchNow, s.cardsNow, 0.1);
    for (const name of ["dispatchNow", "dispatchAfter", "cardsNow", "cardsAfter"]) {
      show(name, count(s[name], "hour"));
      document.querySelector(`[data-bar="${name}"]`).style.width = `${(s[name] / longest) * 100}%`;
    }

    const people = count(n.technicians, "technician");
    const days = count(Savings.DAYS_A_WEEK, "day");
    show("dispatchSum", `${people} × ${count(n.jobsPerDay, "job")} × ${days} × ${count(n.minutesPerJob, "minute")} = ${count(s.dispatchNow, "hour")} a week`);
    show("cardsSum", `${people} × ${days} × ${count(n.minutesPerCard, "minute")} = ${count(s.cardsNow, "hour")} a week`);
    show("savedSum", `${n.dispatchCut}% of ${count(s.dispatchNow, "hour")} is ${hoursFormat.format(s.dispatchSaved)}. ${n.cardsCut}% of ${count(s.cardsNow, "hour")} is ${hoursFormat.format(s.cardsSaved)}. Together: ${count(s.totalSaved, "hour")} a week`);
    show("moneySum", `${count(s.totalSaved, "hour")} × ${dollarFormat.format(n.hourlyCost)} × ${Savings.WEEKS_A_YEAR} weeks = ${dollarFormat.format(s.moneySaved)} a year`);

    return `${count(s.totalSaved, "hour")} saved a week, worth about ${dollarFormat.format(s.moneySaved)} a year.`;
  }

  // Screen readers hear the result once the person stops moving the slider.
  function announceSavings(sentence) {
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => { byId("savings-status").textContent = sentence; }, 700);
  }

  function setUpField(field) {
    const name = field.dataset.field;
    const box = field.querySelector('input[type="number"]');
    const slider = field.querySelector(".slider");
    const error = field.querySelector(".error");
    const min = Number(box.min);
    const max = Number(box.max);

    const isValid = () => Number.isInteger(box.valueAsNumber) && box.valueAsNumber >= min && box.valueAsNumber <= max;

    function accept(value) {
      numbers[name] = value;
      slider.value = value;
      slider.style.setProperty("--at", (value - min) / (max - min));
      setError(error, box, "");
    }

    slider.min = box.min;
    slider.max = box.max;
    accept(Number(box.defaultValue));
    box.value = box.defaultValue;

    slider.addEventListener("input", () => {
      box.value = slider.value;
      accept(slider.valueAsNumber);
      announceSavings(updateSavings());
    });

    function checkBox() {
      if (!isValid()) setError(error, box, `Enter a whole number from ${min} to ${max}. The sign still uses ${numbers[name]}.`);
    }

    // Only valid numbers change the sign. A number that is too big shows its
    // message at once. Anything else may be half typed, so it waits until the
    // person leaves the box.
    box.addEventListener("input", () => {
      if (box.valueAsNumber > max) {
        checkBox();
      } else if (isValid()) {
        accept(box.valueAsNumber);
        announceSavings(updateSavings());
      }
    });
    // The short wait lets a click finish first. Without it, the message could
    // push a button away from under the mouse.
    box.addEventListener("change", () => setTimeout(checkBox, MESSAGE_DELAY));

    // Scrolling the page with the mouse over a number box must not change it.
    box.addEventListener("wheel", () => box.blur(), { passive: true });
  }

  document.querySelectorAll(".field").forEach(setUpField);
  updateSavings();

  /* 2. Question -------------------------------------------------------------- */

  const form = byId("question");
  const radios = [...form.querySelectorAll('input[name="choice"]')];
  const choices = radios.map((radio) => ({ value: radio.value, label: radio.nextElementSibling.textContent.trim() }));
  const otherBox = byId("other");
  const sendButton = byId("send");

  function browserStorage() {
    try { return window.localStorage; } catch { return null; }
  }

  const collector = createStubCollector({
    choices: choices.map((choice) => choice.value),
    maxTextLength: MAX_TEXT_LENGTH,
    sampleAnswers: SAMPLE_ANSWERS,
    storage: browserStorage(),
    // Add ?collector=down to the address to see what happens when sending fails.
    isDown: new URLSearchParams(window.location.search).get("collector") === "down"
  });

  const chosenValue = () => radios.find((radio) => radio.checked)?.value ?? null;

  function showOtherField() {
    byId("other-field").hidden = chosenValue() !== "other";
  }

  function clearErrors() {
    setError(byId("choice-error"), null, "");
    setError(byId("other-error"), otherBox, "");
    setError(byId("send-error"), null, "");
  }

  // Returns the answer, or shows what to fix and returns null.
  function readAnswer() {
    clearErrors();
    const choice = chosenValue();
    if (!choice) {
      setError(byId("choice-error"), null, "Choose one answer before sending.");
      radios[0].focus();
      return null;
    }
    if (choice !== "other") return { choice, text: "" };

    const text = otherBox.value.trim();
    if (text === "" || text.length > MAX_TEXT_LENGTH) {
      setError(byId("other-error"), otherBox, text === ""
        ? "Write what you would want help with."
        : `Shorten this to ${MAX_TEXT_LENGTH} characters. It has ${text.length}.`);
      otherBox.focus();
      return null;
    }
    return { choice, text };
  }

  let isSending = false;

  function setSending(value) {
    isSending = value;
    sendButton.textContent = value ? "Sending…" : "Send answer";
    if (value) sendButton.setAttribute("aria-disabled", "true");
    else sendButton.removeAttribute("aria-disabled");
  }

  async function sendAnswer(event) {
    event.preventDefault();
    if (isSending) return;
    const answer = readAnswer();
    if (!answer) return;

    setSending(true);
    try {
      await collector.send(answer);
    } catch {
      setError(byId("send-error"), null, "The answer was not sent. Your choice is still here: press Send answer to try again.");
      return;
    } finally {
      setSending(false);
    }

    byId("sent-choice").textContent = answer.text || choices.find((choice) => choice.value === answer.choice).label;
    form.hidden = true;
    byId("sent").hidden = false;
    byId("sent-title").focus({ preventScroll: true });
    byId("sent").scrollIntoView({ block: "nearest" });
    await updateTally();
  }

  function startAgain() {
    form.reset();
    clearErrors();
    showOtherField();
    byId("sent").hidden = true;
    form.hidden = false;
    radios[0].focus();
  }

  form.addEventListener("change", (event) => {
    if (event.target.name !== "choice") return;
    clearErrors();
    showOtherField();
  });
  // The message goes away while the person types, not when they press the button.
  otherBox.addEventListener("input", () => setError(byId("other-error"), otherBox, ""));
  form.addEventListener("submit", sendAnswer);
  byId("again").addEventListener("click", startAgain);
  showOtherField(); // some browsers keep the old choice after a reload

  /* 3. Tally ----------------------------------------------------------------- */

  function make(tag, className, text = "") {
    const element = document.createElement(tag);
    element.className = className;
    element.textContent = text;
    return element;
  }

  const rows = choices.map(({ value, label }) => {
    const item = document.createElement("li");
    const line = make("div", "tally-line");
    const name = make("span", "tally-name", label);
    const tag = make("span", "tag", "Your answer");
    const number = make("span", "tally-count");
    const bar = make("div", "tally-bar");
    const fill = make("div", "tally-fill");
    name.append(" ", tag);
    line.append(name, number);
    bar.append(fill);
    item.append(line, bar);
    byId("tally-rows").append(item);
    return { value, tag, number, fill };
  });

  async function updateTally() {
    const { sample, own } = await collector.list();
    const all = [...sample, ...own];
    const latest = own.at(-1)?.choice;

    for (const row of rows) {
      const answers = all.filter((answer) => answer.choice === row.value).length;
      const share = all.length ? Math.round((answers / all.length) * 100) : 0;
      row.number.textContent = `${answers} (${share}%)`;
      row.fill.style.width = `${share}%`;
      row.tag.hidden = row.value !== latest;
    }

    const parts = [];
    if (sample.length) parts.push(count(sample.length, "sample answer"));
    if (own.length) parts.push(`${sample.length ? own.length : count(own.length, "answer")} from this browser`);
    byId("tally-total").textContent = `${parts.join(" and ") || "No answers yet"}.${own.length ? "" : " Yours will be added here."}`;

    // Written answers go in as plain text, so nobody can add code to the page.
    const written = [...own].reverse().concat(sample).filter((answer) => answer.text).slice(0, 5);
    byId("written").hidden = written.length === 0;
    byId("written-rows").replaceChildren(...written.map((answer) => make("li", "", `“${answer.text}”`)));

    byId("remove").hidden = own.length === 0;
  }

  byId("remove").addEventListener("click", async () => {
    await collector.removeOwn();
    await updateTally();
    byId("tally").focus({ preventScroll: true });
    byId("tally-status").textContent = "Your answers were removed.";
  });

  updateTally();
})();
