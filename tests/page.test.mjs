// Opens the page in real browsers and checks it the way a visitor would use it.
// Runs in Chrome, Firefox and Safari's engine. To run fewer: BROWSERS=chromium npm test
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import * as playwright from "playwright";
import { startServer } from "./server.mjs";
import { load } from "./load.mjs";

const WIDTHS = [320, 375, 414, 768, 1024, 1280, 1440];
const browserNames = (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",");
const axeSource = await readFile(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const Savings = load("savings.js", "Savings");

for (const browserName of browserNames) {
  describe(browserName, () => {
    let site;
    let browser;

    before(async () => {
      site = await startServer();
      const executablePath = browserName === "chromium" ? process.env.CHROME_PATH : undefined;
      browser = await playwright[browserName].launch({ executablePath });
    });
    after(async () => {
      await browser?.close();
      site?.close();
    });

    // Opens the page, runs the check, then fails if the browser reported any
    // problem or if the page talked to another server.
    async function withPage(check, { width = 375, height = 800, query = "", ...options } = {}) {
      const context = await browser.newContext({ viewport: { width, height }, reducedMotion: "reduce", ...options });
      const page = await context.newPage();
      const problems = [];
      page.on("console", (message) => {
        if (["error", "warning"].includes(message.type())) problems.push(message.text());
      });
      page.on("pageerror", (error) => problems.push(error.message));
      page.on("request", (request) => {
        if (!request.url().startsWith(site.url)) problems.push(`Request to ${request.url()}`);
      });
      page.on("response", (response) => {
        if (response.status() >= 400) problems.push(`${response.status()} for ${response.url()}`);
      });
      await page.goto(site.url + query);
      await page.locator("#tally-rows li").first().waitFor();
      await check(page);
      assert.deepEqual(problems, []);
      await context.close();
    }

    const read = (page, name) => page.locator(`[data-out="${name}"]`).textContent();
    const send = (page) => page.getByRole("button", { name: "Send answer" }).click();
    const choose = (page, label) => page.getByRole("radio", { name: label }).check();

    for (const width of WIDTHS) {
      test(`fits a screen ${width}px wide, even with the biggest numbers`, () => withPage(async (page) => {
        for (const [box, value] of Object.entries({ technicians: 100, jobsPerDay: 10, minutesPerJob: 15, minutesPerCard: 30, hourlyCost: 100, dispatchCut: 90, cardsCut: 90 })) {
          await page.locator(`#${box}`).fill(String(value));
        }
        await page.locator("summary").click();
        await choose(page, "Something else");
        await send(page);

        assert.equal(await read(page, "moneySaved"), "$6,750,000");
        const result = await page.evaluate(() => {
          const outside = [...document.querySelectorAll("main *, footer *, .demo-note")]
            .filter((element) => !element.closest(".visually-hidden") && element.getClientRects().length)
            .filter((element) => {
              const box = element.getBoundingClientRect();
              return box.left < -0.5 || box.right > document.documentElement.clientWidth + 0.5;
            });
          return { page: document.documentElement.scrollWidth, screen: document.documentElement.clientWidth, outside: outside.map((element) => element.outerHTML.slice(0, 80)) };
        });
        assert.ok(result.page <= result.screen, `the page is ${result.page}px wide`);
        assert.deepEqual(result.outside, []);
      }, { width }));
    }

    test("the numbers written in the HTML are the ones the sums give", () => withPage(async (page) => {
      const outputs = await page.locator("[data-out]").evaluateAll((elements) => elements.map((element) => [element.dataset.out, element.textContent]));
      assert.equal(outputs.length, 12);
      for (const [name, text] of outputs) {
        const written = html.match(new RegExp(`data-out="${name}">([^<]*)<`))[1];
        assert.equal(text, written, name);
      }
    }));

    test("number boxes and sliders change the sign", () => withPage(async (page) => {
      await page.locator("#technicians").fill("20");
      assert.equal(await read(page, "totalSaved"), "32");
      assert.equal(await read(page, "moneySaved"), "$56,000");
      assert.equal(await page.getByRole("slider", { name: "Technicians" }).inputValue(), "20");

      const slider = page.getByRole("slider", { name: "Minutes to plan one job" });
      await slider.focus();
      await page.keyboard.press("ArrowRight");
      assert.equal(await page.locator("#minutesPerJob").inputValue(), "7");
      const expected = Savings.calculate({ technicians: 20, jobsPerDay: 4, minutesPerJob: 7, minutesPerCard: 10, hourlyCost: 35, dispatchCut: 50, cardsCut: 70 });
      assert.equal(await read(page, "totalSaved"), String(expected.totalSaved));
    }));

    test("a bad number shows what to fix and leaves the sign alone", () => withPage(async (page) => {
      const error = page.locator("#hourlyCost-error");
      for (const bad of ["", "5", "101", "20.5", "-30"]) {
        await page.locator("#hourlyCost").fill(bad);
        await page.locator("#hourlyCost").blur();
        await error.waitFor();
        assert.equal(await error.textContent(), "Enter a whole number from 15 to 100. The sign still uses 35.");
        assert.equal(await page.locator("#hourlyCost").getAttribute("aria-invalid"), "true");
        assert.equal(await read(page, "moneySaved"), "$33,250");
        await page.locator("#hourlyCost").fill("35");
        await error.waitFor({ state: "hidden" });
      }
    }));

    test("the question refuses an empty or unfinished answer", () => withPage(async (page) => {
      await send(page);
      assert.equal(await page.locator("#choice-error").textContent(), "Choose one answer before sending.");
      assert.equal(await page.evaluate(() => document.activeElement.value), "dispatch");

      await choose(page, "Something else");
      assert.equal(await page.locator("#choice-error").isVisible(), false);
      for (const [text, message] of [["", "Write what you would want help with."], ["    ", "Write what you would want help with."], ["x".repeat(81), "Shorten this to 80 characters. It has 81."]]) {
        await page.locator("#other").fill(text);
        await send(page);
        assert.equal(await page.locator("#other-error").textContent(), message);
        assert.equal(await page.evaluate(() => document.activeElement.id), "other");
      }
      assert.match(await page.locator("#tally-total").textContent(), /^23 sample answers\. /);

      // One press is enough once the answer is fixed. A long word must not widen the page.
      await page.locator("#other").fill("x".repeat(80));
      await send(page);
      await page.getByRole("heading", { name: "Answer sent" }).waitFor();
      await page.locator("#written-rows li").nth(2).waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 375);
    }));

    test("an answer reaches the tally, survives a reload and can be removed", () => withPage(async (page) => {
      const row = page.locator("#tally-rows li", { hasText: "Filling in time cards" });
      assert.match(await row.textContent(), /6 \(26%\)/);
      await choose(page, "Filling in time cards");
      await send(page);
      await page.getByRole("heading", { name: "Answer sent" }).waitFor();
      await row.getByText("Your answer").waitFor();
      assert.match(await row.textContent(), /7 \(29%\)/);

      await page.reload();
      await row.getByText("Your answer").waitFor();
      assert.equal(await page.locator("#tally-total").textContent(), "23 sample answers and 1 from this browser.");

      await page.getByRole("button", { name: "Remove my answers" }).click();
      await row.getByText("Your answer").waitFor({ state: "hidden" });
      assert.match(await row.textContent(), /6 \(26%\)/);
    }));

    test("a written answer is shown as text and never runs as code", () => withPage(async (page) => {
      const attack = '<img src=x onerror="document.title=1">';
      await choose(page, "Something else");
      await page.locator("#other").fill(attack);
      await send(page);
      await page.locator("#written-rows li").first().getByText(attack).waitFor();
      assert.equal(await page.locator("#written-rows img, #sent img").count(), 0);
    }));

    test("a failed send says so and keeps the answer", () => withPage(async (page) => {
      await choose(page, "Both equally");
      await send(page);
      await page.getByRole("alert").getByText("The answer was not sent.").waitFor();
      assert.equal(await page.getByRole("radio", { name: "Both equally" }).isChecked(), true);
      assert.equal(await page.getByRole("button", { name: "Send answer" }).isVisible(), true);
      assert.match(await page.locator("#tally-total").textContent(), /^23 sample answers\. /);
    }, { query: "?collector=down" }));

    test("the question works with the keyboard alone", () => withPage(async (page) => {
      await page.getByRole("radio", { name: "Planning who goes where" }).focus();
      await page.keyboard.press("Space");
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
      await page.getByRole("heading", { name: "Answer sent" }).waitFor();
      assert.equal(await page.locator("#sent-choice").textContent(), "Filling in time cards");
      assert.equal(await page.evaluate(() => document.activeElement.id), "sent-title");
    }));

    test("on a phone, the total stays in view and never covers the box in use", () => withPage(async (page) => {
      for (const id of ["hourlyCost", "minutesPerCard", "minutesPerJob", "jobsPerDay", "technicians"]) {
        await page.locator(`#${id}`).focus();
        await page.waitForTimeout(50);
        const place = await page.evaluate((id) => {
          const box = document.getElementById(id).getBoundingClientRect();
          const sign = document.querySelector(".sign").getBoundingClientRect();
          const total = document.querySelector(".sign-total").getBoundingClientRect();
          return { box: box.top, sign: sign.bottom, total: total.top };
        }, id);
        assert.ok(place.box >= place.sign, `the sign covers ${id}`);
        assert.ok(place.total >= -4, `the total is out of view at ${id}`);
      }
    }, { width: 375, height: 667 }));

    test("no thin line around the sign on phones with an uneven pixel density", () => withPage(async (page) => {
      // Reads one column of pixels, from 40px above the sign to 40px below it, in the page's empty left margin.
      await page.evaluate(() => document.fonts.ready);
      const sign = await page.locator(".sign").boundingBox();
      const picture = await page.screenshot();
      const pixels = await page.evaluate(async ({ bytes, top, height }) => {
        const image = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
        const context = new OffscreenCanvas(image.width, image.height).getContext("2d");
        context.drawImage(image, 0, 0);
        const scale = image.width / window.innerWidth;
        return [...context.getImageData(Math.round(4 * scale), Math.round(top * scale), 1, Math.round(height * scale)).data];
      }, { bytes: [...picture], top: sign.y - 40, height: sign.height + 80 });
      assert.ok(pixels.length > 2000);
      const different = pixels.filter((value, index) => Math.abs(value - pixels[index % 4]) > 3);
      assert.equal(different.length, 0, "some rows have another color");
      // bypassCSP: in WebKit, the test tool adds a style of its own to take the picture.
    }, { width: 384, height: 832, deviceScaleFactor: 2.8125, bypassCSP: true }));

    test("no accessibility problems before, during or after answering", () => withPage(async (page) => {
      const scan = async (moment) => {
        const { violations } = await page.evaluate((source) => {
          if (!window.axe) (0, eval)(source);
          return window.axe.run(document, { resultTypes: ["violations"] });
        }, axeSource);
        assert.deepEqual(violations.map((problem) => `${moment}: ${problem.id} on ${problem.nodes[0].target}`), []);
      };
      await scan("start");
      await page.locator("summary").click();
      await page.locator("#technicians").fill("999");
      await choose(page, "Something else");
      await send(page);
      await scan("errors");
      await page.locator("#other").fill("Finding the right spare parts");
      await send(page);
      await page.getByRole("button", { name: "Remove my answers" }).waitFor();
      await scan("sent");
    }, { bypassCSP: true, width: 1280 }));

    test("the browser blocks any attempt to send data to another server", async () => {
      const page = await browser.newPage();
      await page.goto(site.url);
      const blockedBy = await page.evaluate(() => new Promise((resolve) => {
        document.addEventListener("securitypolicyviolation", (event) => resolve(event.effectiveDirective), { once: true });
        fetch("https://example.com/collect", { method: "POST", body: "answer" }).catch(() => {});
        setTimeout(() => resolve("nothing"), 3000);
      }));
      assert.equal(blockedBy, "connect-src");
      await page.close();
    });

    test("no broken links or missing files", () => withPage(async (page) => {
      const links = await page.evaluate(() => [...document.querySelectorAll("[href], [src]")].map((element) => element.getAttribute("href") ?? element.getAttribute("src")));
      assert.ok(links.length >= 8);
      for (const link of links) {
        if (link.startsWith("#")) assert.equal(await page.locator(link).count(), 1, link);
        else assert.equal((await page.request.get(new URL(link, site.url).href)).status(), 200, link);
      }
      const image = html.match(/og:image" content="[^"]*\/(images\/[^"]+)"/)[1];
      assert.equal((await page.request.get(site.url + image)).status(), 200, image);
    }));
  });
}

test("no secrets or outside addresses in the code", async () => {
  const files = ["index.html", "styles.css", "js/app.js", "js/collector.js", "js/sample-answers.js", "js/savings.js"];
  for (const file of files) {
    const code = await readFile(new URL(`../${file}`, import.meta.url), "utf8");
    assert.doesNotMatch(code, /AIza|AKIA|ghp_|github_pat_|sk-[A-Za-z0-9]{8}|BEGIN [A-Z ]*PRIVATE KEY|(password|secret|api[_-]?key|token)\s*[:=]/i, file);
    const addresses = (code.match(/https?:\/\/[^\s"')]+/g) ?? []).filter((address) => !address.startsWith("https://eshaq95.github.io/field-service-demo/"));
    assert.deepEqual(addresses, [], file);
  }
});
