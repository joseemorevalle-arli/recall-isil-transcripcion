import { timingSafeEqual } from "node:crypto";

// Solo se aceptan grabaciones de la cuenta de Zoom de ISIL. Así el servicio no abre direcciones ajenas ni internas.
const ZOOM_HOST = "isil-pe.zoom.us";
const RECORDING_PATH = /^\/rec\/play\/[A-Za-z0-9._-]+$/;

export function isAllowedZoomLink(value) {
  if (typeof value !== "string" || value.length > 2000) return false;
  let url;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  return (
    url.protocol === "https:" &&
    url.hostname === ZOOM_HOST &&
    url.port === "" &&
    url.username === "" &&
    url.password === "" &&
    RECORDING_PATH.test(url.pathname)
  );
}

// Dirección de un VTT válida para la app: la misma regla que aplica Recall ISIL antes de descargarlo
export function isAllowedVttUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  return url.protocol === "https:" && url.hostname === ZOOM_HOST && url.port === "" && url.pathname === "/rec/play/vtt";
}

// Mínimo de caracteres de la clave compartida; con menos, el servicio se considera sin configurar
export const MIN_KEY_LENGTH = 16;

// Compara la clave recibida con la configurada en tiempo constante (no revela cuántos caracteres coinciden)
export function isValidServiceKey(received, expected) {
  if (typeof expected !== "string" || expected.length < MIN_KEY_LENGTH) return false;
  if (typeof received !== "string") return false;
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
