/*
 * Made-up answers, so the tally is not empty when the page opens.
 * No real person gave any of these. For a real page, make this list empty: []
 */
const SAMPLE_ANSWERS = (() => {
  "use strict";

  const repeat = (count, choice) => Array.from({ length: count }, () => ({ choice, text: "" }));

  return [
    ...repeat(9, "dispatch"),
    ...repeat(6, "cards"),
    ...repeat(4, "both"),
    { choice: "other", text: "Ordering parts before the job" },
    { choice: "other", text: "Sending invoices the same day" },
    ...repeat(2, "none")
  ];
})();
