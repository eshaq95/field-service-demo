# Dispatch and time-card savings preview

[![Checks](https://github.com/eshaq95/field-service-demo/actions/workflows/checks.yml/badge.svg)](https://github.com/eshaq95/field-service-demo/actions/workflows/checks.yml)

A mobile-first demo page for a field service business. Visitors set a few numbers, see the hours they could save each week, and answer one question.

**Live page: https://eshaq95.github.io/field-service-demo/**

All data on the page is made up.

![The page on a computer and on a phone](images/screenshots.png)

## What is on the page

- **Savings preview.** Number boxes and sliders update a road sign that shows the hours and dollars saved.
- **Before and after.** The hours spent now and with the tool. The two assumptions are shown, and visitors can change them.
- **Question.** One multiple-choice question. The form checks the answer before it is sent.
- **Tally.** A count of every answer. It updates straight away.

![The savings preview, the question and the tally on a phone](images/phone.png)

[See the whole page in one picture](images/computer.png)

## What is tested

| Requirement | How it is tested |
| --- | --- |
| Works from 375px to 1440px | Seven screen widths, from 320px to 1440px, with the biggest numbers |
| No console errors or broken links | The page tests fail if the browser reports any warning, error or missing file |
| The form checks its input | No choice, empty text, only spaces and text that is too long are all refused |
| No secrets in the code | The code is searched for keys and passwords. The page does not need any |
| Made-up data only | Sample answers come from one file, and the page cannot contact another server |

The tests also cover accessibility, keyboard use, a failed send, blocked storage and 20,000 combinations of numbers. They run in the engines behind Chrome, Firefox and Safari after every change.

## Open it on your computer

Download the files and open `index.html`. There is nothing to build or install.

To run the tests, you need [Node.js](https://nodejs.org):

```
npm install
npx playwright install
npm test
```

## How to change it

| To change | Edit |
| --- | --- |
| Words, starting numbers, ranges, the question and its choices | `index.html` |
| Colors and layout | `styles.css` |
| How the savings are worked out | `js/savings.js` |
| The made-up answers in the tally | `js/sample-answers.js` |
| Where answers go | `js/collector.js` |

The page asks search engines not to list it, because its numbers are made up. To change that, remove the `robots` line in `index.html`.

## The stub collector

`js/collector.js` stands in for a real answer service. It takes a moment, checks each answer again, and can fail, but it never uses the network. Answers stay in the visitor's own browser.

To collect real answers, replace it with a version that calls your own service. It needs three functions: `send`, `list` and `removeOwn`. The page also blocks connections to other servers, so add your service's address as a `connect-src` in the security line at the top of `index.html`.

To see what happens when sending fails, open the page with [`?collector=down`](https://eshaq95.github.io/field-service-demo/?collector=down) at the end of its address.

## About the code

Built by Eshaq Rahmani with Claude, an AI coding tool. The code is public so that it can be reviewed. Please ask before you reuse it.

The typeface is [Overpass](https://github.com/RedHatOfficial/Overpass), which is based on the lettering of US road signs. It is free to use under the [SIL Open Font License](fonts/OFL.txt).
