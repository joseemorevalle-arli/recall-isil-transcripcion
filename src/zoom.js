import { chromium } from "playwright";
import { isAllowedVttUrl } from "./validation.js";

// Cuánto se espera, como máximo, a que el reproductor de Zoom pida los subtítulos
const DEFAULT_WAIT_MS = 30_000;
// Si solo llegó el VTT de subtítulos («cc»), se espera un poco más por la transcripción completa
const TRANSCRIPT_GRACE_MS = 8_000;
const NAVIGATION_TIMEOUT_MS = 45_000;

// Un solo navegador para todo el servicio: abrirlo cuesta segundos y memoria (el plan gratuito de Render tiene 512 MB)
let browserPromise = null;

function getBrowser() {
  if (!browserPromise) {
    browserPromise = chromium
      .launch({ args: ["--disable-dev-shm-usage"] })
      .then((browser) => {
        // Si el navegador se cae, el siguiente pedido abre otro
        browser.on("disconnected", () => {
          browserPromise = null;
        });
        return browser;
      })
      .catch((error) => {
        browserPromise = null;
        throw error;
      });
  }
  return browserPromise;
}

export async function closeBrowser() {
  if (!browserPromise) return;
  const browser = await browserPromise.catch(() => null);
  browserPromise = null;
  await browser?.close();
}

// Abre la grabación como lo haría una persona y escucha las respuestas de red.
// El reproductor de Zoom pide /rec/play/vtt?type=transcript (transcripción completa) y a veces type=cc (subtítulos).
// Devuelve { status: "found", vttUrl, type } | { status: "not-found" } | { status: "error", reason }.
export async function findVttUrl(zoomLink, { waitMs = DEFAULT_WAIT_MS } = {}) {
  const browser = await getBrowser();
  const context = await browser.newContext({ locale: "es-PE" });
  const found = {};

  try {
    const page = await context.newPage();

    // No hacen falta el video, las imágenes ni las fuentes: se bloquean para ahorrar tiempo y memoria
    await page.route("**/*", (route) => {
      const type = route.request().resourceType();
      return ["media", "image", "font"].includes(type) ? route.abort() : route.continue();
    });

    page.on("response", (response) => {
      const url = response.url();
      if (response.status() !== 200 || !isAllowedVttUrl(url)) return;
      const type = new URL(url).searchParams.get("type");
      if ((type === "transcript" || type === "cc") && !found[type]) found[type] = url;
    });

    const response = await page.goto(zoomLink, { waitUntil: "domcontentloaded", timeout: NAVIGATION_TIMEOUT_MS });
    if (!response || response.status() >= 400) {
      return { status: "error", reason: `zoom-${response?.status() ?? "sin-respuesta"}` };
    }

    const deadline = Date.now() + waitMs;
    let ccDeadline = null;
    while (Date.now() < deadline) {
      if (found.transcript) return { status: "found", vttUrl: found.transcript, type: "transcript" };
      if (found.cc) {
        ccDeadline ??= Date.now() + TRANSCRIPT_GRACE_MS;
        if (Date.now() >= ccDeadline) break;
      }
      await page.waitForTimeout(250);
    }

    if (found.transcript) return { status: "found", vttUrl: found.transcript, type: "transcript" };
    if (found.cc) return { status: "found", vttUrl: found.cc, type: "cc" };
    return { status: "not-found" };
  } catch (error) {
    return { status: "error", reason: error?.name ?? "desconocido" };
  } finally {
    await context.close().catch(() => {});
  }
}
