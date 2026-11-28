# Operaciones

## Despliegue inicial

1. Crear proyectos propios de Supabase y Vercel. No hay ningún despliegue realizado desde este repositorio.
2. Aplicar migración y seed. Configurar las variables en el servidor según `.env.example`.
3. Verificar que la clave de servicio no usa prefijo `NEXT_PUBLIC_` ni aparece en bundles del navegador.
4. Definir `NEXT_PUBLIC_SITE_URL` con dominio final y HTTPS, no la URL de una preview.
5. Mantener indexación desactivada hasta completar responsable editorial, contacto, permisos de fuentes y revisión de contenido.
6. Confirmar las cuotas vigentes de Gemini y el plan de Vercel. Hobby puede no permitir uso comercial y limita la frecuencia del cron.

## Cron

`vercel.json` programa una ejecución diaria por endpoint, en UTC:

| Hora  | Operación                                               |
| ----- | ------------------------------------------------------- |
| 04:00 | Descubrir candidatos y buscar dos fuentes relacionadas. |
| 04:10 | Generar como máximo un trabajo pendiente.               |
| 04:20 | Publicar hasta cinco páginas previamente aprobadas.     |
| 05:00 | Importar un lote de métricas.                           |

Vercel añade `Authorization: Bearer CRON_SECRET` si el secreto está configurado. No se permite ejecutar estos endpoints sin él. Con esta frecuencia, un backlog de más de una generación tarda varios días en vaciarse: aumentar frecuencia exige revisar plan, costes y presupuesto. Los trabajos no se procesan en un bucle serverless largo.

## Publicación manual controlada

Tras generar, entrar en `/admin`, contrastar texto y fuentes, aprobar indicando revisor y esperar al cron de publicación. Para una operación extraordinaria, ejecutar la ruta de publicación con la credencial cron desde una herramienta local segura, sin escribir el secreto en comandos versionados ni en este documento.

También puede aprobarse desde el SQL Editor de Supabase, que es una herramienta privilegiada:

```sql
select public.approve_page('UUID_DE_PAGINA', 'Nombre del revisor', now());
```

La función rechaza controles obligatorios ausentes o fallidos. No se deben cambiar estados con un `UPDATE` para eludirla.

## Incidencias de trabajos

```sql
select id, status, attempts, error_message, run_after, locked_at
from public.generation_jobs order by created_at desc limit 30;
```

- `idle`: no hay trabajo elegible.
- `deferred`: presupuesto sin hueco; conserva intentos y espera otra ejecución. El presupuesto diario vuelve a estar disponible a las 00:00 UTC.
- `retry-or-failed`: consultar el error privado y número de intentos. El contenido inválido no se publica.
- Worker `running` durante más de diez minutos: la siguiente reclamación puede recuperarlo con un nuevo token.
- `awaiting-related-sources`: no hay dos documentos relacionados; es un estado seguro, no una generación fallida.
- Descargas rechazadas: revisar dominio autorizado, tamaño, redirecciones, disponibilidad y derechos de uso. No desactivar TLS ni aceptar URLs arbitrarias para sortearlo.

Tras corregir la causa, un operador puede reactivar un trabajo fallido:

```sql
update public.generation_jobs
set status = 'pending', attempts = 0, run_after = now(), error_message = null
where id = 'UUID_DE_TRABAJO' and status = 'failed';
```

Esto no borra el consumo ya reservado. No reenviar el mismo tema creando slugs artificialmente distintos.

## Administración

`ADMIN_SECRET` es una credencial compartida de arranque, no una solución de cuentas multiusuario. Exigir un secreto aleatorio largo y HTTPS. La cookie es httpOnly, SameSite Strict, firmada y caduca en ocho horas. Rotar la clave invalida todas las sesiones. Las acciones se autentican en servidor y Next comprueba su origen.

El panel presenta las últimas 100 páginas y 30 trabajos. Los totales de tokens y métricas se limitan a 1.000 filas por ventana: son información operativa de arranque, no un sistema de facturación. No hay editor de contenido todavía; los controles fallidos requieren un flujo de corrección controlado antes de aprobación. No modificar solo el resultado de un control para forzarlo a pasar.

## Search Console

Habilitar la API en Google Cloud, crear cuenta de servicio y dar a su email lectura de la propiedad verificada. Configurar email, clave PEM y propiedad (`sc-domain:dominio` o URL-prefix exacto) únicamente en el servidor.

La integración usa OAuth de solo lectura, lotes de 1.000 filas y cursor persistente. Solo importa URLs canónicas de artículos del dominio configurado. Usa tres días de margen y reprocesa siete días de forma idempotente. No detecta citas de asistentes, no fuerza indexación y no mide visitas o clics sociales. La API puede omitir datos y no equivale a analítica completa.

## Archivo y revalidación

El panel permite archivar sin borrar revisiones. Invalida el catálogo, artículo y sitemap; RLS oculta después sus fuentes y conexiones. La API privada `POST /api/revalidate` acepta `{ "path": "/slug" }` con un secreto independiente y rutas locales limitadas.

Antes de automatizar poda: acordar un periodo mínimo de observación, consolidación, redirecciones, revisión de enlaces y recuperación. Hoy no se archiva automáticamente por ausencia de impresiones.

## Retención y costes

Los intentos quedan en `ai_usage`, con tokens de respuestas válidas. Aún no se calculan importes monetarios ni tokens de respuestas inválidas: contrastar el consumo real con el proveedor. Antes de escalar, añadir alertas, retención de payloads/revisiones y reconciliación de costes.

No hay monitorización de cron ausente ni alerta externa configurada. Revisar logs de Vercel y trabajos en el panel mientras se implementa. La difusión social requiere primero elegir redes y permisos; no se envía contenido a terceros automáticamente.
