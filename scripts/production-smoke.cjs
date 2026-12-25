/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS smoke runner */
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

const origin = "https://meowdiet.com";
const foodName = "블랙라벨 닭고기와 당근 무스 80g";
const foodSlug = "cherie-black-label-chicken-carrot-mousse-80g";

function button(page, name) {
  return page.getByRole("button", { name, exact: true });
}

async function search(page, input, query) {
  await input.fill(query);
  await button(page, "검색").click();
}

async function checkCatalog(page) {
  await page.goto(`${origin}/feed-find`);
  await search(page, page.getByRole("searchbox"), "쉐리 당근 무스");
  const card = page.getByRole("button", { name: new RegExp(foodName) });
  assert.match(await card.innerText(), /81\s*kcal/u);
  await card.click();
  await page.waitForURL(`${origin}/foods/${foodSlug}`);
  await page.getByRole("heading", { name: foodName, exact: true }).waitFor();
  console.log("PASS: catalog search, energy and canonical detail page");
}

async function nextStep(page, imageName, path) {
  await page.locator("button").filter({
    has: page.locator(`img[src$="/${imageName}.svg"]`),
  }).click();
  await page.waitForURL(`${origin}${path}`);
}

async function checkResult(page) {
  await page.getByText("습식 65kcal", { exact: true }).waitFor();
  await page.getByText("간식 17kcal", { exact: true }).waitFor();
  const total = page.getByText("급여 칼로리", { exact: true }).locator("..");
  assert.match(await total.innerText(), /\b82\s*kcal/u);
}

async function checkCalculator(page) {
  await page.goto(`${origin}/step1`);
  await page.getByPlaceholder("예: 페퍼").fill("운영 테스트 고양이");
  const years = page.getByRole("textbox", { name: "만 나이", exact: true });
  const months = page.getByRole("textbox", { name: "개월 수", exact: true });
  await years.fill("2");
  await button(page, "개월 수로").click();
  await months.fill("24");
  await button(page, "태어난 날로").click();
  const date = page.getByLabel("생년월일 선택", { exact: true });
  await date.fill("2024-05-14");
  await button(page, "나이로").click();
  assert.equal(await years.inputValue(), "2");
  await button(page, "개월 수로").click();
  assert.equal(await months.inputValue(), "24");
  await button(page, "태어난 날로").click();
  assert.equal(await date.inputValue(), "2024-05-14");
  await button(page, "남(중성화)").click();
  await page.getByPlaceholder("0.0").fill("4");
  await nextStep(page, "text-button-2", "/step2");
  await nextStep(page, "text-button-4", "/step3");

  await button(page, "급여 종류 검색").click();
  await button(page, "간식").click();
  await page.getByRole("button", { name: /트윈컵 테린 참치&닭가슴살 35g×2/u }).click();
  await button(page, "추가").click();
  await page.getByRole("button", { name: /트윈컵 테린.*\/35g\/1회 급여량 수정/u }).waitFor();
  const resultButton = page.locator("button").filter({
    has: page.locator('img[src$="/text-button-4.svg"]'),
  });
  await resultButton.click();
  await page.getByText("주식 사료를 한 가지 이상 추가해 주세요.", { exact: true }).waitFor();
  assert.equal(new URL(page.url()).pathname, "/step3");

  await button(page, "급여 종류 검색").click();
  await search(page, page.getByPlaceholder("예: 아카나"), "쉐리 당근 무스");
  await page.getByRole("button", { name: new RegExp(foodName) }).click();
  await button(page, "추가").click();
  await page.getByRole("button", { name: /당근 무스.*\/80g\/1회 급여량 수정/u }).waitFor();
  await nextStep(page, "text-button-4", "/result");
  await checkResult(page);
  console.log("PASS: calculator selection, treat-only validation, 65 + 17 = 82 kcal");
}

async function checkSharing(browser, page) {
  // Reuse one synthetic payload so recurring checks reuse the same share record.
  const encoded = Buffer.from(JSON.stringify({
    v: 2,
    status: "balanced",
    recommendedCalories: 82,
    totalCalories: 82,
    foodCalories: 65,
    dryFoodCalories: 0,
    wetFoodCalories: 65,
    snackCalories: 17,
    diffPercent: 0,
  })).toString("base64url");
  const response = await page.request.post(`${origin}/api/share`, { data: { encoded } });
  assert.ok([200, 201].includes(response.status()), `Share write returned HTTP ${response.status()}`);
  const share = await response.json();
  assert.equal(share.success, true);
  assert.match(share.id, /^s2_[A-Za-z0-9_-]{16}$/u);
  assert.equal(share.shortUrl, `${origin}/r/${share.id}`);

  const guest = await browser.newPage();
  try {
    await guest.goto(share.shortUrl);
    await guest.waitForURL(`${origin}/result?sid=${share.id}`);
    await checkResult(guest);
  } finally {
    await guest.close();
  }
  console.log("PASS: share persisted and opened from a new browser session");
}

async function checkPrivacy(browser) {
  const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
  const tags = new Set();
  // Verify the production integration and consent gates without generating synthetic ad impressions.
  const optionalTags = /https:\/\/(?:www\.googletagmanager\.com|www\.clarity\.ms|pagead2\.googlesyndication\.com)\//;
  await page.route(optionalTags, async (route) => {
    tags.add(route.request().url());
    await route.fulfill({ contentType: "application/javascript", body: "" });
  });
  try {
    await page.goto(origin);
    await button(page, "필수만 허용").waitFor();
    assert.equal(tags.size, 0);
    await Promise.all([page.waitForNavigation(), button(page, "필수만 허용").click()]);
    await page.waitForFunction(() => JSON.parse(localStorage.getItem("mycat-privacy-v1")).analytics === false);
    await page.goto(origin + "/privacy");
    await page.getByRole("heading", { name: "개인정보처리방침", exact: true }).waitFor();
    await page.getByRole("link", { name: "meowpeper@gmail.com" }).first().waitFor();
    assert.equal(tags.size, 0);
    await page.getByRole("checkbox", { name: /서비스 분석/ }).check();
    await page.getByRole("checkbox", { name: /광고/ }).check();
    await Promise.all([page.waitForNavigation(), button(page, "선택 저장").click()]);
    await page.waitForFunction(() => JSON.parse(localStorage.getItem("mycat-privacy-v1")).advertising === true);
    const region = await page.request.get(origin + "/api/privacy/advertising");
    assert.equal(region.status(), 200);
    const { allowed } = await region.json();
    assert.equal(typeof allowed, "boolean");
    await page.goto(origin);
    await page.locator('script#mycat-ga[src*="G-0EF9DVHGN2"]').waitFor({ state: "attached" });
    await page.locator("script#mycat-clarity").waitFor({ state: "attached" });
    if (allowed) {
      await page.locator('script#mycat-ads[src*="ca-pub-7804546387826763"]').waitFor({ state: "attached" });
      assert.equal(await page.evaluate(() => window.adsbygoogle.requestNonPersonalizedAds), 1);
    } else {
      assert.equal(await page.locator("script#mycat-ads").count(), 0);
    }
    await page.goto(origin + "/step1");
    await page.getByPlaceholder("예: 페퍼").waitFor();
    assert.equal(await page.locator("script#mycat-ads").count(), 0);
    await page.goto(origin + "/privacy");
    await Promise.all([page.waitForNavigation(), button(page, "필수만 허용").click()]);
    await page.waitForFunction(() => JSON.parse(localStorage.getItem("mycat-privacy-v1")).advertising === false);
    tags.clear();
    await page.goto(origin);
    await page.waitForFunction(() => document.readyState === "complete");
    assert.equal(await page.locator("script#mycat-ga, script#mycat-clarity, script#mycat-ads").count(), 0);
    console.log("PASS: privacy policy, opt-in/out, existing GA/Clarity/AdSense tags, advertising region gate");
  } finally {
    await page.close();
  }
}

async function main() {
  const browser = await chromium.launch({ channel: process.env.MEOWDIET_BROWSER_CHANNEL });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(20_000);
    await checkPrivacy(browser);
    await checkCatalog(page);
    await checkCalculator(page);
    await checkSharing(browser, page);
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
