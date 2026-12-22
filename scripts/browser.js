import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { createApp } from "../src/server.js";
const server = createApp();
await new Promise((r) => server.listen(0, "127.0.0.1", r));
let browser;
try {
  browser = await chromium.launch({ channel: "chrome", headless: true });
} catch (e) {
  server.close();
  throw e;
}
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1080 },
  });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("response", (r) => {
    if (!r.ok()) errors.push(r.status() + " " + r.url());
  });
  page.setDefaultTimeout(10000);
  await page.goto("http://127.0.0.1:" + server.address().port);
  await page.locator("article").first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  const click = async (selector) => page.locator(selector).first().click();
  const act = async (name) => click('[data-do="' + name + '"]');
  const button = async (name) =>
    page.getByRole("button", { name, exact: true }).click();
  for (const [name, width, height] of [
    ["storefront", 1440, 1080],
    ["mobile", 390, 844],
    ["desktop", 1280, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(() => document.body.scrollWidth), width);
    console.log(
      name,
      await page.evaluate(() => [
        document.body.scrollWidth,
        document.querySelectorAll("article").length,
      ]),
    );
  }
  await act("deals");
  assert.equal(await page.locator("article").count(), 7);
  await act("reset");
  await click('article [data-do="heart"]');
  await act("wishlist");
  await button("View");
  await button("Add to cart");
  await act("close");
  await click('[data-do="add"][data-id="2"]');
  await act("cart");
  await act("checkout");
  await button("Continue as buyer");
  await page.fill("[name=phone]", "01700000000");
  await page.fill("[name=address]", "Demo road, Dhaka");
  await button("Place order");
  await button("View orders");
  await page.waitForSelector(".shipment");
  assert.equal(await page.locator(".shipment").count(), 2);
  await act("close");
  await act("account");
  await act("logout");
  await page.waitForSelector('[aria-label="Sign in"]');
  await act("seller");
  await button("Continue as seller");
  await button("Orders");
  await button("Mark Processing");
  await button("Mark Shipped");
  await button("Mark Delivered");
  await page.waitForSelector('.tag:text("Delivered")');
  await button("Products");
  await button("Add product");
  await page.fill("[name=name]", "Test product");
  await page.fill("textarea[name=description]", "Test product copy");
  await page.fill("[name=price]", "1200");
  await page.fill("[name=stock]", "4");
  await page.setInputFiles("[name=photo]", "public/images/3.jpg");
  await button("Save product");
  await button("Edit Test product");
  await page.fill("[name=price]", "1400");
  await button("Save product");
  await button("Delete Test product");
  await button("Remove listing");
  await page.waitForSelector(".stats");
  await act("close");
  await page.fill("#search", "lamp");
  assert.equal(await page.locator("article").count(), 1);
  console.log("Browser errors", errors);
  assert.equal(errors.length, 0);
} catch (err) {
  console.log(err);
  process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
}
