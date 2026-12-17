import { expect, test } from "@playwright/test";
import type { Recommendation } from "../lib/types";
import {
  longNameRecommendations,
  recommendationResultVariants,
} from "./fixtures/recommendations";
import { openRecommendWithFixtures } from "./helpers/recommendation-fixtures";

// Each card exposes a single accessible navigation link.
const ACTION_TEXT = /View [Mm]appings/;

const zeroCount: Recommendation = {
  university: "Zero Count University",
  country: "New Zealand",
  distinct_nus_module_count: 0,
  partner_module_count: 0,
  mapping_count: 0,
};

const oneCount: Recommendation = {
  university: "Single Count University",
  country: "Japan",
  distinct_nus_module_count: 1,
  partner_module_count: 1,
  mapping_count: 7,
};

test("each tier shows real details, two counts and one encoded action", async ({ page }) => {
  await openRecommendWithFixtures(page, {
    recommendations: recommendationResultVariants.six,
  });

  const cards = page.getByRole("article");
  await expect(cards).toHaveCount(6);

  // Index order controls the tier without changing API order.
  const tiers = ["featured", "secondary", "secondary", "compact", "compact", "compact"];
  for (const [index, tier] of tiers.entries()) {
    await expect(cards.nth(index)).toHaveAttribute("data-tier", tier);
    await expect(cards.nth(index)).toContainText(`#${index + 1}`);
  }

  const first = cards.first();
  await expect(first.getByRole("heading", { level: 2 })).toHaveText(
    "University of Aurora Bay",
  );
  await expect(first.getByText("Canada", { exact: true })).toBeVisible();
  await expect(first).toContainText("6 NUS Modules");
  await expect(first).toContainText("9 Partner University Modules");

  // mapping_count is retained in data but never rendered as a card metric.
  await expect(cards.nth(3)).not.toContainText("22");
  await expect(first).not.toContainText("distinct");
  await expect(first).not.toContainText("mappable");

  const action = first.getByRole("link", { name: ACTION_TEXT, exact: true });
  await expect(action).toHaveCount(1);
  await expect(action).toHaveAccessibleName("View mappings for University of Aurora Bay");
  await expect(first).not.toContainText("View Mappings");
  await expect(action).toHaveAttribute(
    "href",
    "/mappings?degree=Computer%20Science&uni=University%20of%20Aurora%20Bay",
  );

  // The action is the card's only control and is not nested in another control.
  await expect(first.locator("a, button, input, select, textarea, [tabindex]")).toHaveCount(1);
  await expect(first.locator("a button, a [role=button]")).toHaveCount(0);
  for (const card of await cards.all()) {
    await expect(card.getByRole("link", { name: ACTION_TEXT, exact: true })).toHaveCount(1);
  }
});

test("universities with zero mappable modules are hidden and remaining ranks start at one", async ({ page }) => {
  await openRecommendWithFixtures(page, { recommendations: [zeroCount, oneCount] });

  const cards = page.getByRole("article");
  await expect(cards).toHaveCount(1);
  await expect(page.getByText(zeroCount.university)).toHaveCount(0);
  await expect(cards.first()).toContainText("#1");
  await expect(cards.first()).toContainText("1 NUS Modules");
  await expect(cards.first()).toContainText("1 Partner University Modules");
  await expect(cards.first()).not.toContainText("7");
});

test("long names and countries stay complete above the action", async ({ page }) => {
  await openRecommendWithFixtures(page, { recommendations: longNameRecommendations });

  const cards = page.getByRole("article");
  await expect(cards).toHaveCount(2);

  const first = cards.first();
  await expect(first.getByRole("heading", { level: 2 })).toHaveText(
    longNameRecommendations[0].university,
  );
  await expect(
    first.getByText(longNameRecommendations[0].country, { exact: true }),
  ).toBeVisible();

  const countBox = await first.locator("p").first().boundingBox();
  const actionBox = await first.getByRole("link", { name: ACTION_TEXT, exact: true }).boundingBox();
  expect(countBox).not.toBeNull();
  expect(actionBox).not.toBeNull();
  expect(actionBox!.y).toBeLessThanOrEqual(countBox!.y);
  expect(actionBox!.y + actionBox!.height).toBeGreaterThanOrEqual(countBox!.y + countBox!.height - 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await expect(first).toContainText(`${longNameRecommendations[0].distinct_nus_module_count} NUS Modules`);
});

test("the isolated preview reuses real cards with repeated fixture copy", async ({ page }) => {
  await page.goto("http://127.0.0.1:18767/");

  const cards = page.getByRole("article");
  await expect(cards).toHaveCount(6);
  for (let index = 0; index < 6; index += 1) {
    await expect(cards.nth(index)).toContainText("#1");
    await expect(cards.nth(index).getByRole("heading", { level: 2 })).toHaveText(
      "University Name",
    );
    await expect(cards.nth(index)).toContainText("10 NUS Modules");
    await expect(cards.nth(index)).toContainText("12 Partner University Modules");
  }

  // Fixture links stay in the harness instead of opening a fake live pair.
  await cards.first().getByRole("link", { name: ACTION_TEXT, exact: true }).click();
  await expect(page).toHaveURL("http://127.0.0.1:18767/");
  await expect(page.locator("html")).toHaveAttribute(
    "data-harness-link",
    "/mappings?degree=Computer%20Science&uni=University%20Name",
  );
});

test("card padding opens mappings", async ({ page }) => {
  await openRecommendWithFixtures(page, {
    recommendations: recommendationResultVariants.six,
  });
  await page.getByRole("article").first().click({ position: { x: 4, y: 4 } });
  await expect(page).toHaveURL(/\/mappings\?degree=Computer%20Science&uni=University%20of%20Aurora%20Bay/);
});

test("card link supports keyboard navigation", async ({ page }) => {
  await openRecommendWithFixtures(page, {
    recommendations: recommendationResultVariants.six,
  });
  const link = page.getByRole("article").first().getByRole("link");
  await link.focus();
  await link.press("Enter");
  await expect(page).toHaveURL(/\/mappings\?degree=Computer%20Science&uni=University%20of%20Aurora%20Bay/);
});

test("a degree with only zero-mapping universities shows no recommendation cards", async ({ page }) => {
  await openRecommendWithFixtures(page, { recommendations: [zeroCount] });

  await expect(page.getByRole("article")).toHaveCount(0);
  await expect(page.getByText(zeroCount.university)).toHaveCount(0);
  await expect(page.getByText("No universities match the selected geography.")).toHaveCount(0);
  await expect(page.getByRole("status")).toHaveText(
    "Sorry, there is no university you can map your degree modules to.",
  );
  await expect(page.getByTestId("404-animation").locator("svg")).toBeVisible();
});

test("an empty recommendation response shows the shared animation with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openRecommendWithFixtures(page, { recommendations: [] });

  await expect(page.getByTestId("404-animation").locator("svg")).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(0);
});
