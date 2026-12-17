import express from "express";
import { isAllowedZoomLink, isValidServiceKey, MIN_KEY_LENGTH } from "./validation.js";

// Pedidos que pueden esperar turno. Chromium usa mucha memoria: se atiende una grabación a la vez.
const MAX_WAITING = 3;

// createApp recibe la función que busca el VTT para poder probar el servidor sin abrir Zoom
export function createApp({ findVttUrl, serviceKey }) {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "10kb" }));

  let queue = Promise.resolve();
  let waiting = 0;

  // Comprobación de que el servicio está despierto (Render lo duerme tras 15 minutos sin uso)
  app.get("/", (_req, res) => {
    res.json({ ok: true, servicio: "recall-isil-transcripcion" });
  });

  app.post("/api/transcription/v3", async (req, res) => {
    // 1. Sin clave configurada el servicio no atiende a nadie (falla cerrado)
    if (typeof serviceKey !== "string" || serviceKey.length < MIN_KEY_LENGTH) {
      return res.status(503).json({ ok: false, error: "servicio-sin-configurar" });
    }
    // 2. Solo Recall ISIL, que conoce la clave compartida
    if (!isValidServiceKey(req.get("x-service-key"), serviceKey)) {
      return res.status(401).json({ ok: false, error: "no-autorizado" });
    }
    // 3. Solo grabaciones de isil-pe.zoom.us
    const zoomLink = req.body?.zoomLink;
    if (!isAllowedZoomLink(zoomLink)) {
      return res.status(400).json({ ok: false, error: "enlace-invalido" });
    }
    if (waiting >= MAX_WAITING) {
      return res.status(503).json({ ok: false, error: "ocupado" });
    }

    // 4. Turno en la cola y búsqueda del VTT
    waiting += 1;
    const started = Date.now();
    const turn = queue.then(() => findVttUrl(zoomLink));
    queue = turn.catch(() => {});
    let result;
    try {
      result = await turn;
    } catch (error) {
      result = { status: "error", reason: error?.name ?? "desconocido" };
    } finally {
      waiting -= 1;
    }

    // En el registro nunca va el enlace: lleva el token de acceso a la grabación
    const ms = Date.now() - started;
    if (result.status === "found") {
      console.log(`VTT encontrado (${result.type}) en ${ms} ms`);
      return res.json({ ok: true, vttUrl: result.vttUrl, type: result.type });
    }
    if (result.status === "not-found") {
      console.log(`Grabación sin transcripción (${ms} ms)`);
      // La app reconoce «sin transcripción» por el 404 con un JSON que trae «ok»
      return res.status(404).json({ ok: false, error: "sin-transcripcion" });
    }
    console.error(`No se pudo abrir la grabación: ${result.reason} (${ms} ms)`);
    return res.status(502).json({ ok: false, error: "zoom-no-disponible" });
  });

  // JSON mal formado u otro error de Express: respuesta corta, sin detalles internos
  app.use((error, _req, res, _next) => {
    const status = error?.status === 400 || error?.type === "entity.parse.failed" ? 400 : 500;
    res.status(status).json({ ok: false, error: status === 400 ? "pedido-invalido" : "error-interno" });
  });

  return app;
}
