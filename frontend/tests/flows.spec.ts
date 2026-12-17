import { expect, test } from "@playwright/test";

// Verified repairs are included in the PostgreSQL test catalog.
const CS_TORONTO_MAPPINGS = 7;
const CS_TORONTO_PARTNER_MODULES = 7;
const AI_TORONTO_MAPPINGS = 10;
const AI_TORONTO_PARTNER_MODULES = 10;

// Count only completed (status 200) mappings responses, keyed by the effective
// degree/university pair. Aborted StrictMode attempts are not delivered, so they
// are ignored; this isolates genuine duplicate requests from mount re-entry.
function trackCompletedMappings(page: import("@playwright/test").Page): Map<string, number> {
  const completed = new Map<string, number>();
  page.on("response", res => {
    if (!res.url().includes("/api/v1/mappings")) return;
    if (res.status() !== 200) return;
    const url = new URL(res.url());
    completed.set(
      `${url.searchParams.get("degree")}|${url.searchParams.get("uni")}`,
      (completed.get(`${url.searchParams.get("degree")}|${url.searchParams.get("uni")}`) ?? 0) + 1
    );
  });
  return completed;
}

test("old Compare links redirect to Mappings and preserve selections", async ({ page, request }) => {
  const query = "?degree=Computer%20Science&uni=University%20of%20Toronto";
  const response = await request.get(`/compare${query}`, { maxRedirects: 0 });
  expect(response.status()).toBe(308);
  const destination = new URL(response.headers().location, response.url());
  expect(destination.pathname).toBe("/mappings");
  expect(destination.searchParams.get("degree")).toBe("Computer Science");
  expect(destination.searchParams.get("uni")).toBe("University of Toronto");

  await page.goto(`/compare${query}`);
  await expect(page).toHaveURL(/\/mappings\?/);
  await expect(page.getByRole("combobox", { name: "Degree programme" })).toHaveValue("Computer Science");
  await expect(page.getByLabel("Partner university")).toHaveValue("University of Toronto");
  await expect(page.locator(".mapping-row")).toHaveCount(CS_TORONTO_MAPPINGS);
  await expect(page.getByRole("navigation").getByRole("link", { name: "Mappings" })).toHaveAttribute("aria-current", "page");
});

test("old Compare links without selections open the Mappings page", async ({ page }) => {
  await page.goto("/compare");
  await expect(page).toHaveURL(/\/mappings$/);
  await expect(page.getByRole("heading", { name: "Module mappings." })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Degree programme" })).toHaveValue("");
  await expect(page.getByLabel("Partner university")).toHaveValue("");
});

test("Recommend keyboard search, ranking, zero card, and Mappings deep link", async ({ page }) => {
  await page.goto("/");
  const picker = page.getByRole("combobox", { name: "Degree Programme" });
  await expect(picker).toBeVisible();
  await expect(page.getByRole("region", { name: "Ranked partner universities" })).toHaveCount(0);
  await picker.click();
  await expect(page.getByRole("option")).toHaveCount(6);
  await picker.fill("computer science");
  await picker.press("ArrowDown");
  await expect(picker).toHaveAttribute("aria-activedescendant", /option-0/);
  await picker.press("Enter");
  await expect(picker).toHaveValue("Computer Science");
  const cards = page.getByRole("article");
  await expect(cards).toHaveCount(5);
  await expect(cards.first()).toContainText("University of Toronto");
  await expect(cards.first()).toContainText("3 NUS Modules");
  await expect(cards.first()).toContainText(`${CS_TORONTO_PARTNER_MODULES} Partner University Modules`);
  const zeroCards = cards.filter({ hasText: "0 NUS Modules" });
  await expect(zeroCards).toHaveCount(2);
  for (const card of await zeroCards.all()) {
    await expect(card).toContainText("0 Partner University Modules");
  }
  await cards.first().getByRole("link", { name: /View [Mm]appings/ }).click();
  await expect(page).toHaveURL(/mappings\?degree=Computer%20Science&uni=University%20of%20Toronto/);
  await expect(page.getByRole("combobox", { name: "Degree programme" })).toHaveValue("Computer Science");
  await expect(page.getByLabel("Partner university")).toHaveValue("University of Toronto");
  await expect(page.getByText("3 distinct NUS modules")).toBeVisible();
  await expect(page.locator(".mapping-row")).toHaveCount(CS_TORONTO_MAPPINGS);
});

test("Artificial Intelligence counts reconcile from Recommend to Mappings", async ({ page }) => {
  await page.goto("/");
  const picker = page.getByRole("combobox", { name: "Degree Programme" });
  await picker.click();
  await picker.fill("Artificial Intelligence");
  await picker.press("Enter");
  const cards = page.getByRole("article");
  await expect(cards).toHaveCount(5);
  const toronto = cards.first();
  await expect(toronto).toContainText("#1");
  await expect(toronto).toContainText("University of Toronto");
  await expect(toronto).toContainText("6 NUS Modules");
  await expect(toronto).toContainText(`${AI_TORONTO_PARTNER_MODULES} Partner University Modules`);
  await toronto.getByRole("link", { name: /View [Mm]appings/ }).click();
  await expect(page).toHaveURL(/degree=Artificial%20Intelligence&uni=University%20of%20Toronto/);
  const summary = page.locator(".result-count");
  await expect(summary).toContainText(`${AI_TORONTO_PARTNER_MODULES} mappable partner modules`);
  await expect(summary).toContainText("6 distinct NUS modules");
  await expect(summary).toContainText(`${AI_TORONTO_MAPPINGS} mappings`);
  await expect(page.getByText(/One NUS module can have several partner mappings/)).toBeVisible();
  await expect(page.locator(".mapping-row")).toHaveCount(AI_TORONTO_MAPPINGS);
  await page.getByRole("combobox", { name: "Partner university" }).fill("Western Australia");
  await page.getByRole("combobox", { name: "Partner university" }).press("Enter");
  await expect(summary).toContainText("0 mappable partner modules");
  await expect(summary).toContainText("0 distinct NUS modules");
  await expect(summary).toContainText("0 mappings");
  await expect(page.locator(".mapping-row")).toHaveCount(0);
  await expect(page.getByText(/No qualifying mappings/)).toBeVisible();
});

test("Recommend ranks by NUS modules and sizes cards by rank", async ({ page }) => {
  await page.goto("/");
  const picker = page.getByRole("combobox", { name: "Degree Programme" });
  await picker.click();
  await picker.fill("Business Analytics");
  await picker.press("Enter");
  const cards = page.getByRole("article");
  await expect(cards).toHaveCount(5);
  await expect(cards.nth(0)).toContainText("Korea University");
  await expect(cards.nth(1)).toContainText("University of Western Australia");
  await expect(cards.nth(2)).toContainText("University of Toronto");
  await expect(cards.nth(3)).toContainText("Yonsei University");
  await expect(cards.nth(4)).toContainText("Kyoto University");
  await expect(cards.nth(0)).toContainText("#1");
  await expect(cards.nth(1)).toContainText("#2");
  await expect(cards.nth(0)).toContainText("11 NUS Modules");
  await expect(cards.nth(0)).toContainText("17 Partner University Modules");
  await expect(cards.nth(0).getByRole("link", { name: /View [Mm]appings/ })).toHaveAttribute(
    "href", "/mappings?degree=Business%20Analytics&uni=Korea%20University"
  );
  const boxes = await Promise.all([0, 1, 2, 3, 4].map(index => cards.nth(index).boundingBox()));
  const [first, second, third, fourth, fifth] = boxes;
  if (!first || !second || !third || !fourth || !fifth) throw new Error("Expected card boxes");
  // At 1280 the featured card stays narrow and lower tiers continue in pairs.
  expect(second.width).toBeLessThan(first.width);
  expect(second.width / first.width).toBeGreaterThan(0.62);
  expect(second.width / first.width).toBeLessThan(0.78);
  expect(third.width).toBeCloseTo(second.width, 0);
  expect(fourth.width / first.width).toBeGreaterThan(0.48);
  expect(fourth.width / first.width).toBeLessThan(0.62);
  expect(Math.abs(second.y - third.y)).toBeLessThan(1);
  expect(Math.abs(second.y - fourth.y)).toBeGreaterThan(1);
  expect(Math.abs(fourth.y - fifth.y)).toBeLessThan(1);

  await page.setViewportSize({ width: 390, height: 844 });
  const narrowBoxes = await Promise.all([0, 1, 2, 3, 4].map(index => cards.nth(index).boundingBox()));
  const narrow = narrowBoxes.filter((box): box is NonNullable<typeof box> => box !== null);
  expect(narrow).toHaveLength(5);
  for (const box of narrow.slice(1)) {
    expect(Math.abs(box.x - narrow[0].x)).toBeLessThan(1);
    expect(Math.abs(box.width - narrow[0].width)).toBeLessThan(1);
    expect(box.y).toBeGreaterThan(narrow[0].y);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(cards.nth(0)).toContainText("Korea University");
  await expect(cards.nth(0).getByRole("link", { name: /View [Mm]appings/ })).toBeVisible();
});

test("clearing selection, invalid link, and zero match", async ({ page }) => {
  await page.goto("/mappings?degree=bad&uni=University%20of%20Toronto");
  await expect(page.getByText(/unknown degree or partner university/)).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Degree programme" })).toHaveValue("");
  await expect(page.getByLabel("Partner university")).toHaveValue("University of Toronto");
  const picker = page.getByRole("combobox", { name: "Degree programme" });
  await picker.fill("Computer Science"); await picker.press("Enter");
  await expect(page.locator(".mapping-row")).toHaveCount(CS_TORONTO_MAPPINGS);
  await picker.fill("");
  await expect(page.locator(".mapping-row")).toHaveCount(0);
  await picker.fill("Computer Science"); await picker.press("Enter");
  const partner = page.getByRole("combobox", { name: "Partner university" });
  await partner.click();
  await page.getByRole("option", { name: /Yonsei University/ }).click();
  await expect(page.getByText(/No qualifying mappings/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to Recommend" })).toBeVisible();
});

test("no match and service error have clear states", async ({ page }) => {
  await page.goto("/");
  const picker = page.getByRole("combobox", { name: "Degree Programme" });
  await picker.fill("impossible programme");
  await expect(page.getByText("Program not available. Check the degree list.")).toBeVisible();
  await expect(page.getByText("Choose a degree to see results.")).toBeVisible();
  await page.route("**/api/v1/catalog", route => route.fulfill({ status: 503, contentType: "application/json", body: '{"detail":"Catalog data is unavailable"}' }));
  await page.reload();
  await expect(page.locator("main [role=alert]")).toContainText("mapping service is unavailable");
  await expect(page.getByRole("article")).toHaveCount(0);
});

test("keyboard boundaries, Escape, and zero-count navigation", async ({ page }) => {
  await page.goto("/");
  const picker = page.getByRole("combobox", { name: "Degree Programme" });
  await picker.fill("Computer Science"); await picker.press("Enter");
  await expect(page.getByRole("article")).toHaveCount(5);
  await picker.click();
  await picker.press("End");
  await expect(picker).toHaveAttribute("aria-activedescendant", /option-5/);
  await picker.press("Home");
  await expect(picker).toHaveAttribute("aria-activedescendant", /option-0/);
  await picker.press("Escape");
  await expect(picker).toHaveValue("Computer Science");
  await expect(picker).toHaveAttribute("aria-expanded", "false");
  const zero = page.getByRole("article").filter({ hasText: "Yonsei University" });
  await expect(zero).toContainText("0 NUS Modules");
  await expect(zero).toContainText("0 Partner University Modules");
  await zero.getByRole("link", { name: /View [Mm]appings/ }).click();
  await expect(page.getByText(/No qualifying mappings/)).toBeVisible();
});

test("Mappings ignores a delayed response for an old pair", async ({ page }) => {
  await page.route("**/api/v1/mappings?**", async route => {
    if (route.request().url().includes("University%20of%20Toronto")) await new Promise(resolve => setTimeout(resolve, 800));
    try { await route.continue(); } catch { /* The old request may be aborted. */ }
  });
  await page.goto("/mappings?degree=Computer%20Science&uni=University%20of%20Toronto");
  await expect(page.getByLabel("Partner university")).toHaveValue("University of Toronto");
  const partner = page.getByRole("combobox", { name: "Partner university" });
  await partner.fill("Kyoto");
  await partner.press("ArrowDown");
  await partner.press("Enter");
  await expect(page.getByText("1 distinct NUS modules")).toBeVisible();
  await page.waitForTimeout(1000);
  await expect(page.getByText("1 distinct NUS modules")).toBeVisible();
  await expect(page.locator(".mapping-row")).toHaveCount(1);
});

test("Mappings starts its request in parallel with the catalog", async ({ page }) => {
  let catalogResolved = false;
  let mappingsStartedBeforeCatalog = false;
  await page.route("**/api/v1/catalog", async route => {
    await new Promise(resolve => setTimeout(resolve, 400));
    catalogResolved = true;
    await route.continue();
  });
  await page.route("**/api/v1/mappings?**", async route => {
    if (!catalogResolved) mappingsStartedBeforeCatalog = true;
    await route.continue();
  });
  await page.goto("/mappings?degree=Computer%20Science&uni=University%20of%20Toronto");
  await expect(page.locator(".mapping-row")).toHaveCount(CS_TORONTO_MAPPINGS);
  // The mappings request was dispatched while the catalog was still loading.
  expect(mappingsStartedBeforeCatalog).toBe(true);
});

test("Mappings never duplicates the request for the same selection during hydration", async ({ page }) => {
  const completed = trackCompletedMappings(page);
  await page.route("**/api/v1/catalog", async route => {
    // Slow catalog so the parallel mappings response arrives first and is applied
    // once the catalog validates the selection on hydration.
    await new Promise(resolve => setTimeout(resolve, 400));
    await route.continue();
  });
  await page.route("**/api/v1/mappings?**", async route => {
    await route.continue();
  });
  await page.goto("/mappings?degree=Computer%20Science&uni=University%20of%20Toronto");
  await expect(page.locator(".mapping-row")).toHaveCount(CS_TORONTO_MAPPINGS);
  const key = "Computer Science|University of Toronto";
  await expect.poll(() => completed.get(key) ?? 0).toBe(1);
  // No additional completed response after catalog hydration for the unchanged pair.
  await page.waitForTimeout(600);
  expect(completed.get(key)).toBe(1);
});

test("Mappings renders when the catalog answers before mappings", async ({ page }) => {
  const completed = trackCompletedMappings(page);
  await page.route("**/api/v1/catalog", async route => {
    await route.continue();
  });
  await page.route("**/api/v1/mappings?**", async route => {
    await new Promise(resolve => setTimeout(resolve, 500));
    await route.continue();
  });
  await page.goto("/mappings?degree=Computer%20Science&uni=University%20of%20Toronto");
  await expect(page.locator(".mapping-row")).toHaveCount(CS_TORONTO_MAPPINGS);
  const key = "Computer Science|University of Toronto";
  await expect.poll(() => completed.get(key) ?? 0).toBe(1);
  await page.waitForTimeout(600);
  expect(completed.get(key)).toBe(1);
});

test("Mappings renders when mappings answers before the catalog", async ({ page }) => {
  const completed = trackCompletedMappings(page);
  await page.route("**/api/v1/catalog", async route => {
    await new Promise(resolve => setTimeout(resolve, 500));
    await route.continue();
  });
  await page.route("**/api/v1/mappings?**", async route => {
    await route.continue();
  });
  await page.goto("/mappings?degree=Computer%20Science&uni=University%20of%20Toronto");
  await expect(page.locator(".mapping-row")).toHaveCount(CS_TORONTO_MAPPINGS);
  const key = "Computer Science|University of Toronto";
  await expect.poll(() => completed.get(key) ?? 0).toBe(1);
  // Catalog hydration must not reset the already-arranged result nor duplicate the request.
  await page.waitForTimeout(600);
  expect(completed.get(key)).toBe(1);
});

test("Mappings shows the unavailable state for an early mappings error", async ({ page }) => {
  await page.route("**/api/v1/mappings?**", route =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: '{"detail":"Mappings data is unavailable"}',
    }),
  );
  await page.goto("/mappings?degree=Computer%20Science&uni=University%20of%20Toronto");
  await expect(page.locator("main [role=alert]")).toContainText("mapping service is unavailable");
  await expect(page.locator(".mapping-row")).toHaveCount(0);
});


test("warmed Recommend result renders within one second", async ({ page }) => {
  await page.goto("/");
  const picker = page.getByRole("combobox", { name: "Degree Programme" });
  await expect(picker).toBeVisible();
  await picker.fill("Computer Science");
  const start = await page.evaluate(() => performance.now());
  await picker.press("Enter");
  await expect(page.getByRole("article")).toHaveCount(5);
  const elapsed = await page.evaluate(startTime => performance.now() - startTime, start);
  console.log(`WARM_RENDER_MS=${elapsed.toFixed(1)}`);
  expect(elapsed).toBeLessThan(1000);
});

test("Mappings leaves absent partner units blank and keeps source titles", async ({ page }) => {
  await page.route("**/api/v1/mappings?**", route => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
    degree: "Computer Science", university: "University of Toronto", distinct_nus_module_count: 1,
    mappings: [{ nus_course: { code: "CS2106", title: "Introduction to Operating", units: 4 }, partner_course: { code: "ECE344H1", title: "Operating Systems" } }],
  }) }));
  await page.goto("/mappings?degree=Computer%20Science&uni=University%20of%20Toronto");
  await expect(page.getByText("Introduction to Operating")).toBeVisible();
  const sides = page.locator(".mapping-row .course");
  await expect(sides.first()).toContainText("4 units");
  await expect(sides.last()).not.toContainText("units");
});

for (const university of ["University of Toronto", "Yonsei University"]) {
  test(`Mappings reuses fresh results and refreshes expired results for ${university}`, async ({ page }) => {
    const now = new Date("2026-12-16T00:00:00Z");
    await page.clock.setFixedTime(now);
    await page.goto(`/mappings?degree=Computer%20Science&uni=${encodeURIComponent(university)}`);
    const rows = university === "Yonsei University" ? 0 : CS_TORONTO_MAPPINGS;
    await expect(page.locator(".result-count")).toContainText(`${rows} mappings`);
    const partner = page.getByRole("combobox", { name: "Partner university" });
    async function select(name: string) {
      await partner.fill(name);
      await partner.press("Enter");
      await expect(partner).toHaveValue(name);
      await expect(page).toHaveURL(url => url.searchParams.get("uni") === name);
    }

    // Count attempts after the initial load, including any redundant revalidation.
    let requests = 0;
    page.on("request", request => {
      const url = new URL(request.url());
      if (url.pathname === "/api/v1/mappings" && url.searchParams.get("uni") === university) requests++;
    });
    await select("Kyoto University");
    await expect(page.locator(".mapping-row")).toHaveCount(1);
    await page.clock.setFixedTime(new Date(now.getTime() + 5 * 60 * 1000 - 1));
    await select(university);
    await expect(page.locator(".result-count")).toContainText(`${rows} mappings`);
    // Allow a wrongly issued asynchronous request to reach the observer.
    await page.waitForTimeout(300);
    expect(requests).toBe(0);

    await select("Kyoto University");
    await expect(page.locator(".mapping-row")).toHaveCount(1);
    await page.clock.setFixedTime(new Date(now.getTime() + 5 * 60 * 1000));
    const refreshed = page.waitForResponse(response => {
      const url = new URL(response.url());
      return url.pathname === "/api/v1/mappings" && url.searchParams.get("uni") === university && response.ok();
    });
    await select(university);
    await refreshed;
    await expect(page.locator(".result-count")).toContainText(`${rows} mappings`);
    expect(requests).toBe(1);
  });
}

test("Mappings retries a failed pair when revisited", async ({ page }) => {
  let fail = true;
  await page.route("**/api/v1/mappings?**", route => {
    if (fail && new URL(route.request().url()).searchParams.get("uni") === "University of Toronto") {
      return route.fulfill({ status: 503, contentType: "application/json", body: "{}" });
    }
    return route.continue();
  });
  await page.goto("/mappings?degree=Computer%20Science&uni=University%20of%20Toronto");
  await expect(page.locator("main [role=alert]")).toBeVisible();
  fail = false;
  const partner = page.getByRole("combobox", { name: "Partner university" });
  await partner.fill("Kyoto University");
  await partner.press("Enter");
  await expect(page.locator(".mapping-row")).toHaveCount(1);
  await partner.fill("University of Toronto");
  await partner.press("Enter");
  await expect(page.locator(".mapping-row")).toHaveCount(CS_TORONTO_MAPPINGS);
  await expect(page.locator("main [role=alert]")).toHaveCount(0);
});

test("query cache reuses catalog and results across page navigation", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/");
  const picker = page.getByRole("combobox", { name: "Degree Programme" });
  await picker.fill("Computer Science");
  await picker.press("Enter");
  await expect(page.getByRole("article")).toHaveCount(5);
  await page.getByRole("article").first().getByRole("link", { name: /View [Mm]appings/ }).click();
  await expect(page.locator(".mapping-row")).toHaveCount(CS_TORONTO_MAPPINGS);

  // Once warmed, navigation must work without another API request.
  const requests: string[] = [];
  page.on("request", request => {
    if (request.url().includes("/api/v1/")) requests.push(request.url());
  });
  const nav = page.getByRole("navigation", { name: "Primary" });
  await nav.getByRole("link", { name: "Universities", exact: true }).click();
  await expect(page).toHaveURL(/\/universities$/);
  await expect(page.getByRole("article")).toHaveCount(5);
  await nav.getByRole("link", { name: "Mappings", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Module mappings." })).toBeVisible();
  await expect(page.locator(".mapping-row")).toHaveCount(CS_TORONTO_MAPPINGS);
  await nav.getByRole("link", { name: "Recommend", exact: true }).click();
  await expect(page.getByTestId("recommend-hero")).toBeVisible();
  await picker.fill("Computer Science");
  await picker.press("Enter");
  await expect(page.getByRole("article")).toHaveCount(5);
  await page.waitForTimeout(300);
  expect(requests).toEqual([]);
  expect(errors).toEqual([]);
});
