import { test } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/app.js";

const KEY = "clave-compartida-de-prueba";
const LINK = "https://isil-pe.zoom.us/rec/play/AbC123";
const VTT = "https://isil-pe.zoom.us/rec/play/vtt?type=transcript&fid=x&action=play";

// Levanta el servidor en un puerto libre con un buscador de VTT falso y hace un pedido
async function call({ finder, serviceKey = KEY, key = KEY, body = { zoomLink: LINK }, path = "/api/transcription/v3" }) {
  const server = createApp({ findVttUrl: finder ?? (async () => ({ status: "found", vttUrl: VTT, type: "transcript" })), serviceKey }).listen(0);
  try {
    const { port } = server.address();
    const headers = { "Content-Type": "application/json" };
    if (key !== null) headers["x-service-key"] = key;
    const response = await fetch(`http://127.0.0.1:${port}${path}`, {
      method: path === "/" ? "GET" : "POST",
      headers,
      body: path === "/" ? undefined : typeof body === "string" ? body : JSON.stringify(body),
    });
    return { status: response.status, json: await response.json().catch(() => null) };
  } finally {
    server.close();
  }
}

test("GET / responde que el servicio está despierto", async () => {
  const { status, json } = await call({ path: "/" });
  assert.equal(status, 200);
  assert.equal(json.ok, true);
});

test("con la clave y un enlace válido devuelve la dirección del VTT (lo que espera la app)", async () => {
  const { status, json } = await call({});
  assert.equal(status, 200);
  assert.deepEqual(json, { ok: true, vttUrl: VTT, type: "transcript" });
});

test("sin transcripción responde 404 con un JSON que trae «ok»", async () => {
  const { status, json } = await call({ finder: async () => ({ status: "not-found" }) });
  assert.equal(status, 404);
  assert.equal(json.ok, false);
});

test("si Zoom falla responde 502 y si el buscador lanza un error también", async () => {
  assert.equal((await call({ finder: async () => ({ status: "error", reason: "x" }) })).status, 502);
  assert.equal((await call({ finder: async () => { throw new Error("boom"); } })).status, 502);
});

test("sin clave o con una clave equivocada responde 401 y no busca nada", async () => {
  let called = false;
  const finder = async () => { called = true; return { status: "not-found" }; };
  assert.equal((await call({ finder, key: null })).status, 401);
  assert.equal((await call({ finder, key: "clave-equivocada-de-prueba" })).status, 401);
  assert.equal(called, false);
});

test("sin clave configurada en el servicio responde 503 (falla cerrado)", async () => {
  assert.equal((await call({ serviceKey: null, key: "" })).status, 503);
  assert.equal((await call({ serviceKey: "corta", key: "corta" })).status, 503);
});

test("un enlace que no es de isil-pe.zoom.us responde 400", async () => {
  assert.equal((await call({ body: { zoomLink: "https://example.com/rec/play/AbC123" } })).status, 400);
  assert.equal((await call({ body: {} })).status, 400);
});

test("un JSON mal formado responde 400 en JSON", async () => {
  const { status, json } = await call({ body: "{no es json" });
  assert.equal(status, 400);
  assert.equal(json.ok, false);
});
