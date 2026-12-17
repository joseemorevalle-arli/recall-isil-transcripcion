# recall-isil-transcripcion

Microservicio de **Recall ISIL** que obtiene la transcripción (archivo VTT) de una grabación de Zoom de ISIL. Lo usa la HU09 («Obtener transcripción»).

## Cómo funciona

1. Recall ISIL envía el enlace de la grabación (`https://isil-pe.zoom.us/rec/play/...`) con la clave compartida.
2. El servicio abre la grabación en un Chromium sin ventana (Playwright), como lo haría una persona, sin descargar el video ni las imágenes.
3. El reproductor de Zoom pide los subtítulos a `https://isil-pe.zoom.us/rec/play/vtt?type=...`. El servicio escucha esas respuestas de red:
   - `type=transcript`: la transcripción completa, con el nombre de quien habla. Es la que se prefiere.
   - `type=cc`: subtítulos. Se usa solo si no aparece la transcripción.
4. Devuelve la **dirección** del VTT. Recall ISIL lo descarga directamente de Zoom: esa dirección no necesita la sesión del navegador.

Se usa un solo navegador para todo el servicio y se atiende una grabación a la vez (el plan gratuito de Render tiene 512 MB). Hasta 3 pedidos pueden esperar turno; el cuarto recibe `503`.

## Contrato

`POST /api/transcription/v3`, cabecera `x-service-key: <clave>`, cuerpo `{ "zoomLink": "https://isil-pe.zoom.us/rec/play/..." }`.

| Respuesta | Cuándo |
|---|---|
| `200 { ok: true, vttUrl, type }` | Se encontró el VTT (`type` es `transcript` o `cc`) |
| `404 { ok: false, error: "sin-transcripcion" }` | La grabación no pidió ningún VTT en 30 s (no tiene transcripción o pide contraseña) |
| `400 { ok: false, error: "enlace-invalido" }` | El enlace no es de `isil-pe.zoom.us/rec/play/` |
| `401 { ok: false, error: "no-autorizado" }` | Falta la clave o no coincide |
| `502 { ok: false, error: "zoom-no-disponible" }` | Zoom respondió con error o no cargó |
| `503 { ok: false, error: "servicio-sin-configurar" \| "ocupado" }` | Falta `TRANSCRIPTION_API_KEY` en el servicio, o hay demasiados pedidos esperando |

`GET /` responde `{ ok: true }`: sirve para despertar el servicio antes de usarlo.

En los registros nunca se escribe el enlace de la grabación, porque lleva el token de acceso.

## Variables de entorno

| Variable | Uso |
|---|---|
| `TRANSCRIPTION_API_KEY` | Clave compartida con Recall ISIL (la misma variable en la app). Mínimo 16 caracteres. Sin ella el servicio responde `503` a todo pedido |
| `PORT` | Puerto. Render lo define solo; en local, 4652 |

## En local

Requiere Node 22 o superior.

```powershell
npm install
npx playwright install chromium
copy .env.example .env
npm run dev
```

Completa `TRANSCRIPTION_API_KEY` en `.env` antes de `npm run dev`. En la app, `.env.local` lleva `TRANSCRIPTION_SERVICE_URL=http://localhost:4652` y la misma clave.

Pruebas automáticas (no abren Zoom): `npm test`.

## Despliegue en Render

Se despliega con **Docker**, sobre la imagen oficial de Playwright, que ya trae Chromium y las bibliotecas del sistema. Así no hace falta descargar el navegador al compilar.

1. En Render: **New → Web Service** → conectar este repositorio.
2. **Language / Runtime: Docker**. Rama `main`. Plan **Free**.
3. **Environment**: agregar `TRANSCRIPTION_API_KEY`.
4. Crear el servicio. La dirección queda como `https://<nombre>.onrender.com`.
5. En Vercel (Recall ISIL): `TRANSCRIPTION_SERVICE_URL` con esa dirección y la misma `TRANSCRIPTION_API_KEY`; volver a desplegar.

Si se cambia la versión de `playwright` en `package.json`, hay que cambiar también la etiqueta de la imagen en el `Dockerfile`.

## Limitaciones

- En el plan gratuito, Render duerme el servicio tras 15 minutos sin uso. El primer pedido después tarda unos 50 s más; Recall ISIL espera hasta 2 minutos.
- Depende de cómo el reproductor de Zoom pide los subtítulos. Si Zoom lo cambia, el servicio deja de encontrar el VTT y la app ofrece la carga manual (HU17).
- Una grabación con contraseña que no viene en el enlace se informa como «sin transcripción».
