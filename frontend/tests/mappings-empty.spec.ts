import { expect, test } from "@playwright/test";
import { fixtureDegree, apiRecommendations } from "./fixtures/recommendations";
import { mockCatalog } from "./helpers/recommendation-fixtures";

test("empty mappings show the shared animation and a link to Recommend", async ({ page }) => {
  await mockCatalog(page);
  await page.route("**/api/v1/mappings?**", route => route.fulfill({
    json: {
      degree: fixtureDegree.name,
      university: apiRecommendations[0].university,
      partner_module_count: 0,
      distinct_nus_module_count: 0,
      mappings: [],
    },
  }));
  const query = new URLSearchParams({
    degree: fixtureDegree.name,
    uni: apiRecommendations[0].university,
  });
  await page.goto(`/mappings?${query}`);

  const emptyState = page.getByRole("status");
  await expect(emptyState).toHaveText(
    "No qualifying mappings for this degree and partner university. back to recommend",
  );
  await expect(emptyState.getByTestId("404-animation").locator("svg")).toBeVisible();
  await expect(page.locator(".mapping-row")).toHaveCount(0);
  const link = emptyState.getByRole("link", { name: "back to recommend", exact: true });
  await expect(link).toHaveAttribute("href", "/");
  await link.click();
  await expect(page).toHaveURL("/");
});

test("partner-only selection displays mappings across degree programmes", async ({ page }) => {
  await mockCatalog(page);
  await page.route("**/api/v1/mappings?**", route => {
    const query = new URL(route.request().url()).searchParams;
    expect(query.get("degree")).toBe("");
    return route.fulfill({ json: {
      degree: "",
      university: apiRecommendations[0].university,
      partner_module_count: 2,
      distinct_nus_module_count: 2,
      mappings: [
        { nus_course: { code: "CS2102" }, partner_course: { code: "P1" } },
        { nus_course: { code: "BT2102" }, partner_course: { code: "P2" } },
      ],
    } });
  });
  const query = new URLSearchParams({ degree: "", uni: apiRecommendations[0].university });
  await page.goto(`/mappings?${query}`);
  await expect(page.locator(".mapping-row")).toHaveCount(2);
  await expect(page.getByText("CS2102", { exact: true })).toBeVisible();
  await expect(page.getByText("BT2102", { exact: true })).toBeVisible();
});
