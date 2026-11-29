# ADR 0003 - Firestore y publicacion diaria automatica

## Estado

Aceptada. Sustituye la persistencia de ADR 0001; su despliegue en servicios reales es un paso externo.

## Decision

Todo el catalogo, cola, candidatos y metricas utilizan Cloud Firestore con Firebase Admin, exclusivamente desde servidor. Se retiran el cliente Supabase y las variables de conexion antiguas. Los archivos SQL y el plan original permanecen como historico, no se ejecutan ni migran datos remotos automaticamente.

Decision historica (sustituida por la publicacion directa descrita en `docs/pipeline.md`): los articulos aptos se guardan como `scheduled` y el cron diario los publica sin aprobacion manual. Se conservan las barreras de fuentes, estructura, duplicados, sensibilidad y puntuacion. Los temas sensibles requieren revision humana y las fechas de revision no se inventan.

## Consecuencias

- Reclamacion, cuotas, finalizacion, aprobacion y publicacion usan transacciones de Firestore.
- `page_slugs` y los identificadores deterministas de trabajos garantizan unicidad y deduplicacion sin restricciones SQL.
- Firebase Admin omite las reglas de cliente: las consultas publicas filtran expresamente estado y fecha. El acceso directo de clientes se deniega.
- Las fuentes y controles se embeben en el documento de pagina; las revisiones son una subcoleccion privada. Los relacionados se calculan por tema en vez de guardar aristas.
- Reglas e indices se versionan y deben desplegarse al proyecto real. El emulador verifica transacciones y privacidad, pero no exige los indices compuestos de produccion.
- La programacion diaria no garantiza un articulo diario si no hay fuentes, cuota o contenido apto. No se gastan credenciales ni se modifican datos de produccion durante las pruebas.
