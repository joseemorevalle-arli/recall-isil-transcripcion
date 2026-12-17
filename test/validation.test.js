import { test } from "node:test";
import assert from "node:assert/strict";
import { isAllowedVttUrl, isAllowedZoomLink, isValidServiceKey } from "../src/validation.js";

test("acepta un enlace de grabación de isil-pe.zoom.us, con o sin parámetros", () => {
  assert.equal(isAllowedZoomLink("https://isil-pe.zoom.us/rec/play/AbC_12-3.xYz"), true);
  assert.equal(isAllowedZoomLink("https://isil-pe.zoom.us/rec/play/AbC123?pwd=xyz&startTime=1"), true);
});

test("rechaza otros dominios, http, otras rutas y valores que no son texto", () => {
  for (const value of [
    "http://isil-pe.zoom.us/rec/play/AbC123",
    "https://zoom.us/rec/play/AbC123",
    "https://isil-pe.zoom.us.evil.com/rec/play/AbC123",
    "https://isil-pe.zoom.us:8443/rec/play/AbC123",
    "https://user:pass@isil-pe.zoom.us/rec/play/AbC123",
    "https://isil-pe.zoom.us/rec/share/AbC123",
    "https://isil-pe.zoom.us/rec/play/",
    "https://isil-pe.zoom.us/rec/play/../../admin",
    "no es un enlace",
    123,
    null,
  ]) {
    assert.equal(isAllowedZoomLink(value), false, String(value));
  }
});

test("la dirección del VTT tiene que ser /rec/play/vtt de isil-pe.zoom.us", () => {
  assert.equal(isAllowedVttUrl("https://isil-pe.zoom.us/rec/play/vtt?type=transcript&fid=x&action=play"), true);
  assert.equal(isAllowedVttUrl("https://isil-pe.zoom.us/rec/play/otra"), false);
  assert.equal(isAllowedVttUrl("https://example.com/rec/play/vtt"), false);
});

test("la clave compartida tiene que coincidir exactamente y tener al menos 16 caracteres", () => {
  const key = "una-clave-de-prueba-larga";
  assert.equal(isValidServiceKey(key, key), true);
  assert.equal(isValidServiceKey("otra-clave-de-prueba-larga", key), false);
  assert.equal(isValidServiceKey(undefined, key), false);
  assert.equal(isValidServiceKey("corta", "corta"), false);
  assert.equal(isValidServiceKey(key, undefined), false);
});
