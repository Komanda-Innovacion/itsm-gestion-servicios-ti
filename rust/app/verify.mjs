// Verificación funcional del piloto Dioxus/WASM contra rust/app/CASES.md.
// Uso: node rust/app/verify.mjs  (con `dx serve --port 8090` corriendo)
import { chromium } from "playwright";

const BASE = process.env.BASE || "http://localhost:8090";
const resultado = [];

// Casos VP-01..VP-09 de la vitrina: [id, descripción] para el informe.
const CASOS_VITRINA = [
  ["VP-01", "botón destructive"],
  ["VP-02", "botón outline"],
  ["VP-03", "tamaño sm"],
  ["VP-04", "tamaño lg"],
  ["VP-05", "botón deshabilitado"],
  ["VP-06", "badge secondary"],
  ["VP-07", "badge outline"],
  ["VP-08", "label"],
  ["VP-09", "input"],
];

// useIsMobile: el hook decide por el ancho real, así que basta cambiar el
// viewport (ADR-006: mismo umbral de 768px que el original).
async function verificarViewport(navegador, resultado, viewport, etiqueta, esperado) {
  const pagina = await navegador.newPage({ viewport });
  await pagina.goto(BASE + "/", { waitUntil: "networkidle" });
  const texto = await pagina.evaluate(
    () => document.querySelector("main p")?.textContent.trim() ?? null,
  );
  resultado.push({
    viewport: `${viewport.width}x${viewport.height} (${etiqueta})`,
    caso: "UM-01",
    ok: texto === esperado,
    texto,
  });
  await pagina.close();
}

(async () => {
  const navegador = await chromium.launch(
  process.env.PLAYWRIGHT_EXECUTABLE
    ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE }
    : {},
);
  const errores = [];

  // Casos en rutas inexistentes (deben caer en NotFound).
  for (const ruta of ["/no-existe", "/helpdesk/tickets/999"]) {
    const pagina = await navegador.newPage();
    pagina.on("console", (m) => m.type() === "error" && errores.push(m.text()));
    pagina.on("pageerror", (e) => errores.push(String(e)));
    await pagina.goto(BASE + ruta, { waitUntil: "networkidle" });

    const dom = await pagina.evaluate(() => {
      const h1 = document.querySelector("h1");
      const p = h1 ? h1.nextElementSibling : null;
      const a = p ? p.nextElementSibling : null;
      const footer = document.querySelector("footer");
      return {
        h1: h1 ? h1.textContent.trim() : null,
        h1Clase: h1 ? h1.className : null,
        p: p ? p.textContent.trim() : null,
        pClase: p ? p.className : null,
        enlace: a ? a.textContent.trim() : null,
        href: a ? a.getAttribute("href") : null,
        footer: footer ? footer.textContent.trim() : null,
        footerClase: footer ? footer.className : null,
        c404: document.body.innerHTML.includes("404"),
      };
    });

    resultado.push({
      ruta,
      caso: "NF-01/02/03",
      ok:
        dom.h1 === "404" &&
        dom.p === "Oops! Page not found" &&
        dom.enlace === "Return to Home" &&
        dom.href === "/" &&
        dom.footer === `ITSM - Gestión de Servicios de TI | 2018 - ${new Date().getFullYear()}`,
      dom,
    });
    await pagina.close();
  }

  // Caso de consola: el original hace console.error con la ruta.
  const paginaConsola = await navegador.newPage();
  const consolas = [];
  paginaConsola.on("console", (m) => m.type() === "error" && consolas.push(m.text()));
  await paginaConsola.goto(BASE + "/ruta-de-prueba", { waitUntil: "networkidle" });
  resultado.push({
    ruta: "/ruta-de-prueba",
    caso: "NF-04",
    ok: consolas.some((c) => /404 Error: User attempted to access non-existent route: \/ruta-de-prueba/.test(c)),
    consolas,
  });
  await paginaConsola.close();

  // La raíz debe mostrar el índice, no el 404.
  const raiz = await navegador.newPage();
  await raiz.goto(BASE + "/", { waitUntil: "networkidle" });
  const indice = await raiz.evaluate(() => ({
    h1: document.querySelector("h1")?.textContent.trim() ?? null,
    tiene404: document.body.textContent.includes("404"),
    textoExtra: document.querySelector("main p")?.textContent.trim() ?? null,
  }));
  resultado.push({ ruta: "/", caso: "RT-01", ok: indice.h1 === "Gestión TI" && !indice.tiene404, indice });
  await raiz.close();

  // Vitrina de la ola 4: todas las primitivas con sus variantes.
  // Los casos van embebidos: `evaluate` no admite funciones como argumento.
  const vitrina = await navegador.newPage();
  const erroresVitrina = [];
  vitrina.on("pageerror", (e) => erroresVitrina.push(String(e)));
  await vitrina.goto(BASE + "/vitrina", { waitUntil: "networkidle" });
  const comprobados = await vitrina.evaluate(() => {
    const casos = [
      ["VP-01", "button", (b) => b.textContent.trim() === "Destructive / Default" && b.className.includes("bg-destructive")],
      ["VP-02", "button", (b) => b.className.includes("border") && b.className.includes("bg-background")],
      ["VP-03", "button", (b) => b.textContent.trim() === "Default / Sm" && b.className.includes("h-9")],
      ["VP-04", "button", (b) => b.textContent.trim() === "Default / Lg" && b.className.includes("h-12")],
      ["VP-05", "button", (b) => b.textContent.trim() === "X" && b.disabled === true],
      ["VP-06", "div", (d) => d.className.includes("rounded-full") && d.textContent.trim() === "Secondary"],
      ["VP-07", "div", (d) => d.textContent.trim() === "Outline" && d.className.includes("text-foreground")],
      ["VP-08", "label", (l) => l.textContent.trim() === "Correo electrónico" && l.className.includes("text-sm")],
      ["VP-09", "input", (i) => i.placeholder === "nombre@dominio.mx" && i.className.includes("h-10")],
    ];
    const salida = {};
    for (const [id, selector, comprueba] of casos) {
      salida[id] = Array.from(document.querySelectorAll(selector)).filter(comprueba).length;
    }
    return salida;
  });
  for (const [id, , , etiqueta] of CASOS_VITRINA) {
    resultado.push({ ruta: "/vitrina", caso: id, ok: comprobados[id] === 1, hallados: comprobados[id], que: etiqueta });
  }
  await vitrina.close();

  // useIsMobile: mismo umbral (768px) en viewport móvil y de escritorio.
  await verificarViewport(navegador, resultado, { width: 375, height: 700 }, "móvil", "Vista móvil (ancho < 768px)");
  await verificarViewport(navegador, resultado, { width: 1280, height: 800 }, "escritorio", "Vista de escritorio");

  await navegador.close();
  console.log(JSON.stringify({ erroresConsola: errores, resultado }, null, 2));
  const fallos = resultado.filter((r) => !r.ok);
  if (fallos.length > 0) {
    console.error(`\nFALLARON ${fallos.length}/${resultado.length} casos`);
    process.exit(1);
  }
  console.log(`\nPASARON ${resultado.length}/${resultado.length} casos`);
})().catch((e) => {
  console.error(String(e));
  process.exit(1);
});