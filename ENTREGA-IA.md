# Hormiga IA · Continuidad para desarrollo

Rama `docs/plan-v0.9` · Base `d076126` (0.8.0) · Último cambio funcional `95c5be6` (0.9.0-alpha.4). La versión 0.9.0-alpha.5 agrega esta guía y sincroniza las versiones. La rama sigue en desarrollo. No hay autorización de despliegue.

## Cómo retomar

1. Revisá [AGENTS.md](AGENTS.md), el contexto privado local si está disponible y el estado de Git. No subas archivos privados. En un clon remoto, el contexto local no forma parte del repositorio.
2. Leé [Hormiga IA](docs/HORMIGA_IA.md), que tiene prioridad sobre el [plan técnico original](docs/PLAN_V0.9.md). El [backlog](docs/BACKLOG.md) registra el avance real y cómo probarlo.
3. Continuá en esta rama. Consultá a David antes de decisiones funcionales importantes, costos o servicios externos, eliminación de datos y despliegues. Las autorizaciones históricas de abajo corresponden exclusivamente a versiones anteriores.

## Qué funciona

- [Motor mensual](server/src/analytics/spending.ts) y [dashboard](web/src/pages/Dashboard.tsx). Ranking por categorías de dos niveles, conceptos, comercios, destinatarios y pagadores. Filtros por parte, detalle por movimiento, ARS y USD separados, fecha de imputación o compra sin cuotas. Mantener los pagos y previsiones fuera de los consumos.
- [Carga manual](web/src/components/QuickAdd.tsx) y [borradores de texto](web/src/components/TextCapture.tsx). El [intérprete local](web/src/lib/capture.ts) usa reglas acotadas. El dictado depende del teclado. No se conectó un proveedor de IA.
- [Confirmación](server/src/routes/capture.ts) atómica por lote con clave de operación. El usuario confirma explícitamente. La tarjeta «Hormiga hoy» muestra cifras de la vista actual. El asistente conversacional y el informe diario programado siguen pendientes.

## Próximo trabajo recomendado

Continuá el hito 2. Persistí los borradores y su clave de operación por hogar y usuario antes de confirmar. Hoy se pierden al recargar. Probá desconexión después de guardar en servidor, recarga, reintento sin duplicar y cambio de sesión sin exponer datos. La carga manual aún no comparte esa protección. Después abordá favoritos e importación JSON multibanco con el ledger existente. Conservá PDF/OCR y exigí conciliación antes de incorporar movimientos.

## Entorno y verificación

**El arranque migra automáticamente a SQLite v10** y agrega `capture_receipts`. Usá una ruta `DATABASE_PATH` temporal independiente y datos sintéticos. No arranques esta rama sobre una base existente sin copia consistente y ensayo. El binario 0.8.0 rechaza v10. No mezcles la v3 de `feat/importar-resumen`.

Con Node ≥22.13.0, ejecutá en `server/` los comandos `npm run typecheck`, `npm test` y `npm run build`. En `web/` ejecutá `npm test` y `npm run build` con `APP_BASE=hormiga`. Sincronizá ambas versiones y lockfiles con cada cambio.

En alpha.4 pasaron 154 pruebas del servidor y 6 web, typecheck y ambos builds. Se verificaron la restauración sintética v9 y el recorrido de carga hasta el editor en navegador. Quedan pendientes el ensayo con copia autorizada y la prueba real en Android.

---

## Archivo histórico · Hormiga 0.8.0 — Qué compramos y para quién

Base: main e37bcd7 (0.7.3). David autorizó implementar el replanteo y subirlo
 directamente a producción el 21/10/2026. Estado del despliegue: consultar
 CONTEXTO.local.md y el registro privado .local/contabo/HORMIGA-0.8.0-DESPLIEGUE.md.

Carga y edición de gastos: concepto, destinatario independiente del pagador,
categoría, cantidad/unidad opcionales y desglose cuyo total debe coincidir.
Comercio opcional; creación de categorías desde la carga. Categorías personales
históricas se sugieren como destinatarios, pendientes de revisión. No se
reescriben categorías, importes ni descripciones antiguas durante la migración.

Resumen: categorías, conceptos, destinatarios, pagadores, repeticiones habituales
y pendientes de revisión. Orden descendente por importe, ARS/USD separados.
Gastos imputados conserva fecha de cierre. Consumos por fecha usa la fecha del
banco para consumos sin cuotas; excluye cuotas y conserva cargos por imputación.
No calcula el valor total supuesto de una compra en cuotas ni lo duplica.
Se muestran cobertura por origen y mes, y aviso de mes en curso; se retiran las
variaciones automáticas sobre períodos no comparables.

Tarjetas: nombre entendible del consumo sin cambiar documento bancario.
Aplicación opcional a cuotas de la misma compra por identidad exacta existente;
reglas para próximas cuotas. Nunca propagar a todo un comercio. Cantidades y
partes no se propagan. Cuotas comprometidas usa el concepto identificado.
Comprado, lista de compras, VEA/ML y eventos conservan su funcionamiento.

Versión 0.8.0 en server/web y lockfiles. Esquema v9: solo agrega expense_details
 y card_concept_rules; tablas previas intactas. No se puede volver a un binario
v8 sobre una base v9: cualquier reversión requiere revisión explícita.
Sin dependencias nuevas. Tests nuevos: server/tests/expenses.test.ts.
Manual del nuevo flujo: docs/CONSUMOS.md. Manual de tarjetas actualizado.
Pruebas requeridas: typecheck/test/build server, test/build web APP_BASE=hormiga,
QA de formulario y Resumen con datos ficticios, migración en copia consistente,
comparación exacta de todas las tablas previas, API autenticada de producción.
No publicar datos del hogar ni documentación privada de infraestructura.