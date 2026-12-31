/*
 * Stub collector.
 *
 * It stands in for a real answer service and behaves like one: it takes a
 * moment, it checks every answer again, and it can fail. It never uses the
 * network. Answers stay in this browser.
 *
 * To go live, write a collector with the same three functions that calls your
 * own service, and create it in app.js instead of this one:
 *   send(answer)   saves { choice, text }, or throws an error
 *   list()         returns { sample: [answers], own: [answers] }
 *   removeOwn()    removes the answers saved in this browser
 */
const createStubCollector = (options) => {
  "use strict";

  const { choices, maxTextLength, sampleAnswers, storage, delay = 400, isDown = false } = options;
  const KEY = "field-service-demo.answers";
  let own = load();

  function isValid(answer) {
    if (!answer || !choices.includes(answer.choice) || typeof answer.text !== "string") return false;
    if (answer.choice !== "other") return answer.text === "";
    return answer.text.trim() !== "" && answer.text.length <= maxTextLength;
  }

  // Some browsers block storage in private windows. The page then keeps
  // answers in memory until it is closed.
  function load() {
    try {
      const saved = JSON.parse(storage.getItem(KEY));
      return Array.isArray(saved) ? saved.filter(isValid) : [];
    } catch {
      return [];
    }
  }

  function save() {
    try {
      storage.setItem(KEY, JSON.stringify(own));
    } catch {
      // Kept in memory only.
    }
  }

  const pause = () => new Promise((resolve) => setTimeout(resolve, delay));

  return {
    async send(answer) {
      await pause();
      if (isDown) throw new Error("The collector is switched off.");
      if (!isValid(answer)) throw new Error("The collector refused this answer.");
      own = [...own, { choice: answer.choice, text: answer.text }];
      save();
    },

    async list() {
      return { sample: sampleAnswers.filter(isValid), own: [...own] };
    },

    async removeOwn() {
      own = [];
      save();
    }
  };
};
