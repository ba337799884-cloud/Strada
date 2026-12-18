import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const port = 4173;
const origin = `http://127.0.0.1:${port}`;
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
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));

  await page.goto(origin, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(
    () => document.querySelector("#loading")?.classList.contains("finished"),
    { timeout: 90000 }
  );
  const world = await page.evaluate(() => window.__STRADA_WORLD_READY || null);
  if (!world) throw new Error("World-ready signal was not created.");
  if (world.routeLength !== 24000 || world.roadBands !== 10 || world.crossings !== 26) {
    throw new Error("World metadata is incomplete: " + JSON.stringify(world));
  }

  await page.locator('[data-d="16500"]').click();
  const region = await page.locator("#region-status").innerText();
  if (!region.includes("ALPINE PASS")) throw new Error("Region navigation did not update the status.");

  await mkdir("artifacts", { recursive: true });
  await page.screenshot({ path: "artifacts/world-map-smoke.png" });
  if (pageErrors.length) throw new Error("Browser errors: " + pageErrors.join(" | "));
  await browser.close();
  console.log("World map browser smoke passed:", JSON.stringify(world));
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
}