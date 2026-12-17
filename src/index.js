import { createApp } from "./app.js";
import { closeBrowser, findVttUrl } from "./zoom.js";
import { MIN_KEY_LENGTH } from "./validation.js";

const serviceKey = process.env.TRANSCRIPTION_API_KEY?.trim();
if (!serviceKey || serviceKey.length < MIN_KEY_LENGTH) {
  console.warn(`Falta TRANSCRIPTION_API_KEY (mínimo ${MIN_KEY_LENGTH} caracteres): se rechazarán los pedidos.`);
}

// Render define PORT; en local se usa 4652
const port = Number(process.env.PORT) || 4652;
const server = createApp({ findVttUrl, serviceKey }).listen(port, () => {
  console.log(`recall-isil-transcripcion escuchando en el puerto ${port}`);
});

// Al apagar (Render envía SIGTERM) se cierra el navegador
async function shutdown() {
  server.close();
  await closeBrowser();
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
