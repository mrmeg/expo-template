/** The demo's prices: "/year" must stand beside what a year costs, not a monthly share of it. */
import { PLAN_DISPLAY } from "../demo";

const dollars = (price: string) => Number(price.replace("$", ""));

it.each(["pro", "enterprise"])("%s: a year's price is the whole year's, with the saving its badge names", (plan) => {
  const { month, year } = PLAN_DISPLAY[plan];
  const saving = 1 - dollars(year.price) / (dollars(month.price) * 12);
  expect(year.badge).toBe("Save 20%");
  expect(saving).toBeGreaterThanOrEqual(0.2);
  expect(saving).toBeLessThan(0.22);
});
