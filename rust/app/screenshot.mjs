// Captura del piloto Dioxus/WASM para el pane de Review.
// Uso: PLAYWRIGHT_EXECUTABLE=... node rust/app/screenshot.mjs
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = process.env.BASE || "http://localhost:8090";
const EXE = process.env.PLAYWRIGHT_EXECUTABLE;
const SALIDA = process.env.SALIDA || "/tmp/opencode";

const navegador = await chromium.launch(EXE ? { executablePath: EXE } : {});

for (const [ruta, nombre] of [
  ["/no-existe", "dioxus-404.png"],
  ["/", "dioxus-indice.png"],
]) {
  const pagina = await navegador.newPage({ viewport: { width: 900, height: 600 } });
  await pagina.goto(BASE + ruta, { waitUntil: "networkidle" });
  const info = await pagina.evaluate(() => {
    const cont = document.querySelector(".min-h-screen");
    const h1 = document.querySelector("h1");
    return {
      bgContenedor: cont ? getComputedStyle(cont).backgroundColor : null,
      h1Peso: h1 ? getComputedStyle(h1).fontWeight : null,
      h1Tam: h1 ? getComputedStyle(h1).fontSize : null,
      hojasEstilo: document.styleSheets.length,
      bodyBg: getComputedStyle(document.body).backgroundColor,
    };
  });
  fs.mkdirSync(SALIDA, { recursive: true });
  await pagina.screenshot({ path: `${SALIDA}/${nombre}` });
  console.log(ruta, JSON.stringify(info), `-> ${SALIDA}/${nombre}`);
  await pagina.close();
}

await navegador.close();