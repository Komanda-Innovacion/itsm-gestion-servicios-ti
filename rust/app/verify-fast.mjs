import { chromium } from "playwright";

const BASE = process.env.BASE || "http://localhost:8090";
const EXE = process.env.PLAYWRIGHT_EXECUTABLE;

async function checkPage(ruta, selector, checkFn, desc) {
  const p = await chromium.launch({ executablePath: EXE });
  const page = await p.newPage({ viewport: { width: 1280, height: 800 } });
  let ok = false;
  try {
    await page.goto(BASE + ruta, { waitUntil: "domcontentloaded", timeout: 30000 });
    // Wait for the actual content to appear (WASM loaded)
    await page.waitForSelector(selector, { timeout: 20000 });
    const ok = await page.evaluate((sel, fn) => {
      const el = document.querySelector(sel);
      return el ? fn(el) : false;
    }, selector, (el) => {
      // Just check the element exists
      return true;
    });
    return ok;
  } catch (e) {
    console.log(`${ruta} (${desc}): ERROR - ${e.message}`);
    return false;
  } finally {
    await navegador.close();
  }
}

const navegador = await chromium.launch(EXE ? { executablePath: EXE } : {});
const errores = [];

for (const [ruta, selector, desc] of [
  ["/", "h1", "índice"],
  ["/vitrina", "button", "vitrina botón"],
  ["/no-existe", "h1", "404"],
]) {
  const p = await chromium.launch({ executablePath: EXE });
  const page = await p.newPage({ viewport: { width: 1280, height: 800 } });
  page.on("pageerror", (e) => console.log("ERROR:", e.message));
  try {
    await page.goto(BASE + ruta, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForSelector("h1, button", { timeout: 20000 });
    const ok = await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      return !!el;
    }, "h1, button");
    console.log(`${ruta}:`, ok ? "OK" : "FAIL");
  } catch (e) {
    console.log(`${ruta}: ERROR - ${e.message}`);
  }
  await p.close();
}

console.log("=== DONE ===");
