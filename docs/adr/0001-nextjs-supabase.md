# ADR 0001 — Next.js + Supabase

## Estado

Sustituida en persistencia por [ADR 0003](0003-firestore-publicacion-automatica.md). Se conserva como decisión histórica del núcleo inicial.

## Contexto

Origen necesita HTML completo para robots, URLs estables, funciones cortas y una base relacional con estados y red de enlaces. Debe funcionar localmente sin credenciales y poder empezar con un volumen pequeño.

## Decisión

Next.js App Router con componentes de servidor, TypeScript estricto, SCSS y artículos ISR bajo demanda. Supabase aporta PostgreSQL y RLS. El navegador público nunca utiliza la clave de servicio. La automatización se divide en cron cortos y trabajos persistidos.

## Consecuencias

Se comparten contratos entre generación y renderizado, pero la lógica permanece en módulos de dominio. Es necesario probar permisos, transacciones y despliegue real. PGlite permite validar SQL y RLS sin una cuenta remota, aunque no sustituye PostgREST ni la infraestructura de Supabase.

La configuración comercial y los límites de Vercel se revisarán antes de monetizar o aumentar frecuencia. Se evita dependencia de librerías de diseño para mantener los estilos fáciles de cambiar.
