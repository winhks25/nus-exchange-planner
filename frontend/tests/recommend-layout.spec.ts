import { expect, test } from "@playwright/test";
import { fixtureCatalog } from "./fixtures/recommendations";
import { installRecommendationFixtures } from "./helpers/recommendation-fixtures";

for (const width of [320, 768, 1888]) {
  test(`academic selectors share a row at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await installRecommendationFixtures(page, {
      catalog: { ...fixtureCatalog, faculties: [{ id: 1, name: "School of Computing" }] },
    });
    await page.goto("/");
    const faculty = page.getByRole("combobox", { name: "Faculty", exact: true });
    const degree = page.getByRole("combobox", { name: "Degree Programme", exact: true });
    await expect(degree).toBeVisible();
    const facultyBox = (await faculty.boundingBox())!;
    const degreeBox = (await degree.boundingBox())!;
    expect(Math.abs(facultyBox.y - degreeBox.y)).toBeLessThan(1);
    expect(facultyBox.x + facultyBox.width).toBeLessThan(degreeBox.x);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    const filters = page.getByRole("group", { name: "Geographic filters", exact: true });
    for (const label of ["Country", "Continent", "City"]) {
      await expect(filters.getByRole("button", { name: label, exact: true })).toBeVisible();
      const heading = filters.locator(".label-text").filter({ hasText: label });
      expect(await heading.evaluate(el => el.getBoundingClientRect().height)).toBe(1);
    }
  });
}

for (const method of ["keyboard", "mouse"] as const) {
  test(`selecting a degree with ${method} scrolls to its field`, async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 600 });
    await page.emulateMedia({ reducedMotion: method === "keyboard" ? "reduce" : "no-preference" });
    await installRecommendationFixtures(page);
    await page.goto("/");
    const degree = page.getByRole("combobox", { name: "Degree Programme", exact: true });
    await degree.fill("Computer Science");
    if (method === "keyboard") await degree.press("Enter");
    else await page.getByRole("option").click();
    await expect(page.getByRole("article")).toHaveCount(8);
    const field = degree.locator("../..");
    await expect.poll(async () => Math.abs((await field.boundingBox())!.y)).toBeLessThan(2);
    // Selecting again after scrolling also returns to the same anchor.
    await page.evaluate(() => window.scrollTo(0, 100));
    await degree.click();
    await degree.press("Enter");
    await expect.poll(async () => Math.abs((await field.boundingBox())!.y)).toBeLessThan(2);
  });
}
