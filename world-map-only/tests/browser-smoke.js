import { spawn } from "node:child_process";
import { chromium } from "playwright";

const port = 4173;
const origin = "http://127.0.0.1:" + port;
const server = spawn(
  process.execPath,
  ["./node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", String(port), "--strictPort"],
  { stdio: "ignore" }
);

let browser;
try {
  let ready = false;
  for (let attempt = 0; attempt < 80; attempt++) {
    try {
      const response = await fetch(origin);
      if (response.ok) { ready = true; break; }
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  if (!ready) throw new Error("Vite server did not start.");

  browser = await chromium.launch({
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--enable-webgl",
      "--ignore-gpu-blocklist",
      "--use-gl=angle",
      "--use-angle=swiftshader"
    ]
  });
  const page = await browser.newPage({ viewport: { width: 1365, height: 820 } });
  page.setDefaultTimeout(15000);
  page.setDefaultNavigationTimeout(60000);
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));

  await page.goto(origin, { waitUntil: "domcontentloaded", timeout: 60000 });
  console.log("Browser opened; waiting for the island renderer…");
  await page.waitForFunction(
    () => document.querySelector("#loading")?.classList.contains("finished"),
    null,
    { timeout: 120000 }
  );
  console.log("Island loading overlay cleared.");

  const world = await page.evaluate(() => window.__STRADA_WORLD_READY || null);
  if (!world) throw new Error("World-ready signal was not created.");
  if (world.routeLength !== 24000 || world.roadBands !== 10 || world.crossings !== 26) {
    throw new Error("World metadata is incomplete: " + JSON.stringify(world));
  }

  console.log("World overview metadata:", JSON.stringify(world));
  await page.locator('[data-d="16500"]').click();
  const region = await page.locator("#region-status").innerText();
  if (!region.includes("ALPINE PASS")) throw new Error("Region navigation did not update the status.");
  console.log("Region jump passed:", region);

  await page.waitForFunction(
    () => window.__STRADA_DETAIL_READY?.modelsLoaded === true,
    null,
    { timeout: 180000 }
  );
  const alpine = await page.evaluate(() => window.__STRADA_DETAIL_READY || null);
  if (!alpine || !alpine.authoredVillageModule || !alpine.authoredBridges ||
      !alpine.authoredTunnels || alpine.originalVegetation < 20 ||
      alpine.roadChunks < 10 || alpine.mapOnly !== true) {
    throw new Error("Original STRADA alpine detail is incomplete: " + JSON.stringify(alpine));
  }
  console.log("Original STRADA alpine detail passed:", JSON.stringify(alpine));

  await page.locator('[data-d="8500"]').click();
  await page.waitForFunction(
    () => window.__STRADA_DETAIL_READY?.regionName === "Harbor" &&
      window.__STRADA_DETAIL_READY?.authoredVillageStructures === true,
    null,
    { timeout: 90000 }
  );
  const harbor = await page.evaluate(() => window.__STRADA_DETAIL_READY || null);
  if (!harbor?.authoredVillageStructures || !harbor.authoredBridges ||
      harbor.mapOnly !== true) {
    throw new Error("Original STRADA harbor village detail is incomplete: " + JSON.stringify(harbor));
  }
  console.log("Original STRADA harbor detail passed:", JSON.stringify(harbor));

  if (pageErrors.length) throw new Error("Browser errors: " + pageErrors.join(" | "));
  await browser.close();
  browser = null;
  console.log("World map browser smoke passed:", JSON.stringify({ world, detail }));
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
}