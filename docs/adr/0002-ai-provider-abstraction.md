# ADR 0002 — Abstracción del proveedor de IA

## Estado

Aceptada. Gemini implementado; conexión y cuota reales pendientes de validar.

## Contexto

El precio, los modelos disponibles, los límites y las condiciones de uso de proveedores cambian. Ni el formato particular de Gemini ni sus credenciales deben propagarse a rutas o controles editoriales.

## Decisión

Definir `AIProvider` con nombre, límites y `generate(GenerationInput)`. El resultado contiene contenido validado y tokens de uso. La selección se realiza en `providers/ai/index.ts` a partir del entorno validado. El brief contiene fuentes recuperadas antes de llamar al modelo.

Gemini se invoca por HTTPS con JSON restringido, timeout y validación Zod adicional. La cola, no el adaptador, reserva presupuesto y reintenta. Todo artículo termina en revisión aunque pase los controles.

## Consecuencias

Cambiar de proveedor requiere otro adaptador y ampliar el enum de configuración, no reescribir publicación ni SEO. Las cuotas configuradas son conservadoras y deben contrastarse con el plan real. El prompt y el modelo quedan registrados para comparar generaciones.

No se envían secretos ni datos sensibles al free tier. Las instrucciones contra prompt injection y las citas no garantizan veracidad: la revisión editorial sigue siendo obligatoria.
