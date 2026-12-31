import { test } from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const createStubCollector = load("collector.js", "createStubCollector");
const sampleAnswers = load("sample-answers.js", "SAMPLE_ANSWERS");
const choices = ["dispatch", "cards", "both", "other", "none"];

function fakeStorage(start = {}) {
  const data = { ...start };
  return { data, getItem: (key) => data[key] ?? null, setItem: (key, value) => { data[key] = value; } };
}
const create = (more = {}) => createStubCollector({ choices, maxTextLength: 80, sampleAnswers, storage: fakeStorage(), delay: 0, ...more });

test("saves an answer and keeps it for the next visit", async () => {
  const storage = fakeStorage();
  await create({ storage }).send({ choice: "cards", text: "" });
  const { own, sample } = await create({ storage }).list();
  assert.deepEqual(own, [{ choice: "cards", text: "" }]);
  assert.equal(sample.length, 23);
});

test("refuses answers the form should never send", async () => {
  const collector = create();
  const bad = [
    null,
    {},
    { choice: "pizza", text: "" },
    { choice: "cards", text: "extra words" },
    { choice: "other", text: "" },
    { choice: "other", text: "   " },
    { choice: "other", text: "x".repeat(81) },
    { choice: "other", text: 5 }
  ];
  for (const answer of bad) await assert.rejects(collector.send(answer), /refused/, JSON.stringify(answer));
  assert.deepEqual((await collector.list()).own, []);
});

test("ignores damaged data in the browser", async () => {
  const key = "field-service-demo.answers";
  for (const saved of ["not json", "{}", '[{"choice":"pizza"},{"choice":"none","text":""}]']) {
    const { own } = await create({ storage: fakeStorage({ [key]: saved }) }).list();
    assert.ok(own.length <= 1 && own.every((answer) => answer.choice === "none"), saved);
  }
});

test("still works when the browser blocks storage", async () => {
  const collector = create({ storage: null });
  await collector.send({ choice: "both", text: "" });
  assert.equal((await collector.list()).own.length, 1);
});

test("fails when it is switched off, and saves nothing", async () => {
  const collector = create({ isDown: true });
  await assert.rejects(collector.send({ choice: "both", text: "" }), /switched off/);
  assert.equal((await collector.list()).own.length, 0);
});

test("removes only the answers from this browser", async () => {
  const collector = create();
  await collector.send({ choice: "none", text: "" });
  await collector.removeOwn();
  const { own, sample } = await collector.list();
  assert.equal(own.length, 0);
  assert.equal(sample.length, 23);
});

test("every sample answer is one the collector would accept", async () => {
  const collector = create({ sampleAnswers: [] });
  for (const answer of sampleAnswers) await collector.send(answer);
  assert.equal((await collector.list()).own.length, sampleAnswers.length);
});
