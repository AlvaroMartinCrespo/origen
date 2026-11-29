# Integrar un bot/app con `bots-monitor`

Guía para que cualquier aplicación (Next.js, Node, Python…) reporte sus
acciones y errores a la app de monitorización `bots-monitor`.

---

## 1. Cómo funciona

`bots-monitor` es una API (Express + Supabase) con un dashboard. Cada app que
quiera ser monitorizada le manda peticiones HTTP `POST`:

| Endpoint | Cuándo usarlo | Body |
|---|---|---|
| `POST /api/ping` | Heartbeat: "sigo vivo" | `{}` |
| `POST /api/event` | Una acción terminó bien | `{ action, details? }` |
| `POST /api/error` | Una acción falló | `{ action, message, details? }` |

- **No hay que dar de alta nada a mano.** La primera petición con un
  `x-bot-name` nuevo crea el bot automáticamente en la tabla `bots`.
- Los tres endpoints actualizan `last_seen_at`, así que un `event` o un
  `error` también cuentan como señal de vida.
- Los logs (`event`/`error`) se guardan en `bot_logs` y se borran pasados
  30 días.

---

## 2. Variables de entorno

Añade estas variables a la app que va a reportar:

```env
BOTS_MONITOR_URL=https://TU-SERVICIO.onrender.com
BOTS_SHARED_KEY=la_misma_clave_que_tiene_el_servidor
```

| Variable | De dónde sale |
|---|---|
| `BOTS_MONITOR_URL` | URL del servicio `bots-monitor` desplegado en Render. Sin `/api` y sin barra final. |
| `BOTS_SHARED_KEY` | Debe ser **idéntica** a la `BOTS_SHARED_KEY` configurada en el servidor de `bots-monitor`. |

> En producción, configúralas en el panel del hosting (p. ej. Vercel →
> Project Settings → Environment Variables) y haz un redeploy.
> **Nunca** subas la clave real al repositorio, ni en `.env.example`.

El **nombre del bot** (`x-bot-name`) lo eliges tú. Debe ser único por
aplicación, por ejemplo `mi-app-blog`. Se puede dejar fijo en el código o
sacarlo de una variable `BOT_NAME`.

---

## 3. Contrato de la API

Todas las peticiones llevan estas cabeceras:

```
Content-Type: application/json
x-api-key:    <BOTS_SHARED_KEY>
x-bot-name:   <nombre-unico-de-tu-app>
```

### `POST /api/ping`

```json
{}
```

Opcional, **solo se usa la primera vez que se ve el bot**:

```json
{ "heartbeat_interval_seconds": 600 }
```

### `POST /api/event`

```json
{
  "action": "generate_blog_post",
  "details": { "slug": "mi-post", "title": "Mi post" }
}
```

- `action` (string, obligatorio): nombre corto y estable de la acción.
- `details` (objeto, opcional): cualquier JSON.

### `POST /api/error`

```json
{
  "action": "generate_blog_post",
  "message": "Pexels no devolvió ninguna imagen",
  "details": { "topic": "js-promesas" }
}
```

- `action` (string, obligatorio).
- `message` (string, obligatorio).
- `details` (objeto, opcional).

### Respuestas

| Código | Significado |
|---|---|
| `200` `{ "ok": true }` | Guardado |
| `400` | Falta `x-bot-name`, `action` o `message` |
| `401` | `x-api-key` ausente o incorrecta |
| `500` | El servidor no pudo guardar en Supabase |

---

## 4. Cliente TypeScript / Node.js (también Next.js)

Crea `src/lib/monitoring/bots-monitor.ts`:

```ts
/**
 * Cliente mínimo para reportar a bots-monitor.
 * No lanza nunca: si el reporte falla, solo se loguea. Nunca debe romper
 * el flujo real de la aplicación.
 */

const BOT_NAME = process.env.BOT_NAME ?? 'mi-app-nombre-unico';
const TIMEOUT_MS = 5000;

function getConfig() {
  const baseUrl = process.env.BOTS_MONITOR_URL;
  const apiKey = process.env.BOTS_SHARED_KEY;
  if (!baseUrl || !apiKey) return null; // no configurado: no se reporta
  return { baseUrl: baseUrl.replace(/\/$/, ''), apiKey };
}

async function report(path: string, body: Record<string, unknown>): Promise<void> {
  const config = getConfig();
  if (!config) return;

  try {
    const res = await fetch(`${config.baseUrl}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': config.apiKey,
        'x-bot-name': BOT_NAME,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS), // evita colgarse si el monitor está dormido
    });
    if (!res.ok) {
      console.error(`[bots-monitor] ${path} respondió ${res.status}`);
    }
  } catch (err) {
    console.error(`[bots-monitor] no se pudo reportar a ${path}:`, err);
  }
}

/** Heartbeat: "sigo vivo". */
export function reportPing(heartbeatIntervalSeconds?: number): Promise<void> {
  return report(
    '/api/ping',
    heartbeatIntervalSeconds ? { heartbeat_interval_seconds: heartbeatIntervalSeconds } : {}
  );
}

/** Una acción salió bien. */
export function reportEvent(action: string, details?: Record<string, unknown>): Promise<void> {
  return report('/api/event', { action, details });
}

/** Una acción falló. */
export function reportError(
  action: string,
  error: unknown,
  details?: Record<string, unknown>
): Promise<void> {
  const message = error instanceof Error ? error.message : String(error);
  return report('/api/error', { action, message, details });
}
```

### Uso

```ts
import { reportEvent, reportError } from '@/lib/monitoring/bots-monitor';

try {
  const post = await generateAndPublishPost();
  await reportEvent('generate_blog_post', { slug: post.slug, title: post.title });
} catch (err) {
  await reportError('generate_blog_post', err);
  throw err; // o devuelve la respuesta de error que corresponda
}
```

### Importante en Vercel / serverless

- **Usa `await`** en las llamadas de reporte. Si no, la función puede
  terminar antes de que se envíe la petición y el reporte se pierde.
- **No uses `setInterval` para heartbeats**: en serverless no hay un proceso
  que siga vivo. Con un cron diario basta con reportar el `event`/`error` de
  cada ejecución (ver sección 7).

---

## 5. Cliente Python

Solo usa la librería estándar (sin dependencias). Crea `monitor_client.py`:

```python
"""Cliente mínimo para reportar a bots-monitor. Nunca lanza excepciones."""
import json
import os
import threading
import urllib.request

BOT_NAME = os.getenv("BOT_NAME", "mi-bot-nombre-unico")
TIMEOUT_SECONDS = 5


def _report(path: str, body: dict) -> None:
    base_url = os.getenv("BOTS_MONITOR_URL")
    api_key = os.getenv("BOTS_SHARED_KEY")
    if not base_url or not api_key:
        return  # no configurado: no se reporta

    try:
        req = urllib.request.Request(
            base_url.rstrip("/") + path,
            data=json.dumps(body).encode("utf-8"),
            method="POST",
            headers={
                "Content-Type": "application/json",
                "x-api-key": api_key,
                "x-bot-name": BOT_NAME,
            },
        )
        with urllib.request.urlopen(req, timeout=TIMEOUT_SECONDS):
            pass
    except Exception as exc:  # noqa: BLE001
        print(f"[bots-monitor] no se pudo reportar a {path}: {exc}")


def report_ping(heartbeat_interval_seconds: int | None = None) -> None:
    body = {"heartbeat_interval_seconds": heartbeat_interval_seconds} if heartbeat_interval_seconds else {}
    _report("/api/ping", body)


def report_event(action: str, details: dict | None = None) -> None:
    _report("/api/event", {"action": action, "details": details})


def report_error(action: str, error: Exception | str, details: dict | None = None) -> None:
    _report("/api/error", {"action": action, "message": str(error), "details": details})


def start_heartbeat(interval_seconds: int = 300) -> None:
    """Para bots que corren como proceso largo: ping periódico en segundo plano."""
    def loop() -> None:
        report_ping(interval_seconds)
        timer = threading.Timer(interval_seconds, loop)
        timer.daemon = True
        timer.start()

    loop()
```

### Uso

```python
from monitor_client import start_heartbeat, report_event, report_error

start_heartbeat()  # solo si el bot es un proceso que está siempre en marcha

try:
    publish_post()
    report_event("publish_post", {"platform": "linkedin"})
except Exception as e:
    report_error("publish_post", e, {"platform": "linkedin"})
    raise
```

---

## 6. Cómo calcula el estado el dashboard

| Estado | Condición |
|---|---|
| ⚪ `unknown` | Nunca ha reportado nada |
| 🔴 `down` | Su **último** log fue un `error`, o lleva sin ninguna señal más de `max(3 días, 2 × heartbeat_interval_seconds)` |
| 🟡 `warning` | Último log OK, pero tuvo algún error en las últimas 24 h |
| 🟢 `ok` | Último log OK y sin errores en las últimas 24 h |

Consecuencias prácticas:

- Un error puntual deja el bot en rojo **hasta que la siguiente acción salga
  bien**; después pasa 24 h en amarillo.
- Un bot que corre una vez al día no necesita `ping`: el umbral mínimo es de
  3 días.
- Para bots con ciclos más largos (p. ej. semanales), pasa un
  `heartbeat_interval_seconds` grande en la **primera** petición (≥ la mitad
  del hueco máximo esperado, en segundos). Solo se aplica al crear el bot; si
  ya existe, edítalo en la tabla `bots` de Supabase.

---

## 7. Ejemplo completo: cron de Vercel (Next.js)

`vercel.json`:

```json
{
  "crons": [{ "path": "/api/cron/mi-tarea", "schedule": "0 8 * * *" }]
}
```

`src/app/api/cron/mi-tarea/route.ts`:

```ts
import { NextRequest, NextResponse } from 'next/server';
import { reportEvent, reportError } from '@/lib/monitoring/bots-monitor';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  try {
    const result = await hazLaTarea();
    await reportEvent('mi_tarea', { id: result.id });
    return NextResponse.json({ ok: true });
  } catch (error) {
    await reportError('mi_tarea', error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
```

---

## 8. Checklist de integración

1. [ ] Copiar el cliente (TS o Python) al proyecto.
2. [ ] Elegir un `BOT_NAME` único y estable (cambiarlo crea un bot nuevo).
3. [ ] Añadir `BOTS_MONITOR_URL` y `BOTS_SHARED_KEY` al `.env.local` y al hosting.
4. [ ] Envolver cada acción relevante en `try/catch` y llamar a `reportEvent` / `reportError`.
5. [ ] Si el proceso es de larga duración, llamar a `start_heartbeat()` al arrancar.
6. [ ] Redeploy y comprobar que el bot aparece en el dashboard.
7. [ ] Documentar las variables en el README de la app (y en su `.env.example`, **con valores de relleno**).

### Prueba manual con `curl`

```bash
curl -X POST "$BOTS_MONITOR_URL/api/event" \
  -H "Content-Type: application/json" \
  -H "x-api-key: $BOTS_SHARED_KEY" \
  -H "x-bot-name: mi-app-nombre-unico" \
  -d '{"action":"prueba","details":{"test":true}}'
# → {"ok":true}
```

Si responde `401`, la clave no coincide. Si tarda mucho en responder la
primera vez, el servicio de Render (plan gratuito) estaba dormido; tras
despertar responde con normalidad.

---

## 9. Buenas prácticas y seguridad

- **El reporte nunca debe romper la app**: captura siempre los errores del
  cliente y usa un timeout corto.
- **Nombres de `action` estables** (`generate_blog_post`, `publish_post`…):
  facilitan leer el histórico.
- **Pasa `details` también en los errores** (tema, id, plataforma…) para poder
  diagnosticar sin ir a los logs del hosting.
- **No envíes secretos ni datos personales** en `message` ni en `details`: se
  guardan en texto plano y se ven en el dashboard.
- **La clave es compartida**: cualquiera que la tenga puede reportar como
  cualquier bot. Es válido mientras todas las apps sean tuyas. Si la clave se
  filtra, rótala en el servidor y en todas las apps a la vez.
- **Nunca subas claves reales** a `.env.example` ni al repositorio.
