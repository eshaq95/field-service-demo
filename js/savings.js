/*
 * The sums behind the sign.
 * There is no page code in here, so the sums can be tested on their own.
 *
 * Every step uses the rounded number from the step before. That way anyone can
 * check the result on a calculator from the numbers they see on the page.
 */
const Savings = (() => {
  "use strict";

  const DAYS_A_WEEK = 5;
  const WEEKS_A_YEAR = 50;

  // Small companies get one decimal. Bigger totals are whole hours, because
  // an estimate should not look more exact than it is.
  const WHOLE_HOURS_FROM = 20;

  function round(value, decimals) {
    const factor = 10 ** decimals;
    return Math.round(value * factor) / factor;
  }

  function calculate(numbers) {
    const { technicians, jobsPerDay, minutesPerJob, minutesPerCard, hourlyCost, dispatchCut, cardsCut } = numbers;

    const dispatchExact = (technicians * jobsPerDay * DAYS_A_WEEK * minutesPerJob) / 60;
    const cardsExact = (technicians * DAYS_A_WEEK * minutesPerCard) / 60;
    const decimals = dispatchExact + cardsExact < WHOLE_HOURS_FROM ? 1 : 0;

    const dispatchNow = round(dispatchExact, decimals);
    const cardsNow = round(cardsExact, decimals);
    const dispatchSaved = round((dispatchNow * dispatchCut) / 100, decimals);
    const cardsSaved = round((cardsNow * cardsCut) / 100, decimals);
    const totalSaved = round(dispatchSaved + cardsSaved, decimals);

    return {
      dispatchNow,
      cardsNow,
      dispatchSaved,
      cardsSaved,
      totalSaved,
      dispatchAfter: round(dispatchNow - dispatchSaved, decimals),
      cardsAfter: round(cardsNow - cardsSaved, decimals),
      moneySaved: Math.round(totalSaved * hourlyCost * WEEKS_A_YEAR)
    };
  }

  return { calculate, DAYS_A_WEEK, WEEKS_A_YEAR };
})();
