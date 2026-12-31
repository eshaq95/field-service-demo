import { test } from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const { calculate } = load("savings.js", "Savings");
const example = { technicians: 12, jobsPerDay: 4, minutesPerJob: 6, minutesPerCard: 10, hourlyCost: 35, dispatchCut: 50, cardsCut: 70 };

test("the example on the page matches sums done by hand", () => {
  // Dispatch: 12 x 4 x 5 x 6 = 1,440 minutes = 24 hours. Half of that is 12.
  // Time cards: 12 x 5 x 10 = 600 minutes = 10 hours. 70% of that is 7.
  // Worth: 19 x $35 x 50 weeks = $33,250.
  assert.deepEqual(calculate(example), {
    dispatchNow: 24, cardsNow: 10,
    dispatchSaved: 12, cardsSaved: 7, totalSaved: 19,
    dispatchAfter: 12, cardsAfter: 3,
    moneySaved: 33250
  });
});

test("a small company gets one decimal", () => {
  // Dispatch: 3 x 4 x 5 x 6 = 360 minutes = 6 hours. Time cards: 3 x 5 x 10 = 150 minutes = 2.5 hours.
  const result = calculate({ ...example, technicians: 3 });
  assert.equal(result.cardsNow, 2.5);
  assert.equal(result.cardsSaved, 1.8);
  assert.equal(result.totalSaved, 4.8);
  assert.equal(result.moneySaved, 8400);
});

test("no saving gives zero hours and zero dollars", () => {
  const result = calculate({ ...example, dispatchCut: 0, cardsCut: 0 });
  assert.equal(result.totalSaved, 0);
  assert.equal(result.moneySaved, 0);
  assert.equal(result.dispatchAfter, result.dispatchNow);
});

test("every number on the page adds up, across the whole range", () => {
  let checked = 0;
  for (const technicians of [1, 2, 3, 5, 7, 12, 33, 64, 99, 100])
    for (const jobsPerDay of [1, 3, 4, 7, 10])
      for (const minutesPerJob of [1, 4, 6, 11, 15])
        for (const minutesPerCard of [1, 7, 10, 23, 30])
          for (const dispatchCut of [0, 13, 50, 90])
            for (const cardsCut of [0, 37, 70, 90]) {
              const input = { technicians, jobsPerDay, minutesPerJob, minutesPerCard, hourlyCost: 35, dispatchCut, cardsCut };
              const r = calculate(input);
              const near = (a, b) => Math.abs(a - b) < 1e-9;
              const label = JSON.stringify(input);

              assert.ok(near(r.dispatchSaved + r.cardsSaved, r.totalSaved), `total: ${label}`);
              assert.ok(near(r.dispatchNow - r.dispatchSaved, r.dispatchAfter), `dispatch: ${label}`);
              assert.ok(near(r.cardsNow - r.cardsSaved, r.cardsAfter), `time cards: ${label}`);
              assert.ok(near(r.totalSaved * 35 * 50, r.moneySaved), `money: ${label}`);
              assert.ok(r.dispatchAfter >= 0 && r.cardsAfter >= 0, `below zero: ${label}`);

              // Rounding may move the total by a little, never by more than 2 hours.
              const exact = (technicians * 5 * (jobsPerDay * minutesPerJob * dispatchCut + minutesPerCard * cardsCut)) / 6000;
              assert.ok(Math.abs(exact - r.totalSaved) <= 2, `rounding: ${label}`);
              checked += 1;
            }
  assert.equal(checked, 20000);
});
