# Hormiga IA · Continuidad para desarrollo

Rama `docs/plan-v0.9` · Base `d076126` (0.8.0) · Versión 0.9.0-alpha.13 · SQLite v14. El punto de partida auditado fue c21e4d4. Sin merge a main ni despliegue.

## Piloto · tercera entrega

Auditar el intervalo desde c21e4d4 hasta la punta de docs/plan-v0.9. La primera entrega b6e6722 incorpora SQLite v13. La segunda a3dc01d incorpora SQLite v14. Alpha.13 conserva ese esquema. Revisar [cómo reproducir el piloto](docs/PILOTO.md) y [el backlog vigente](docs/BACKLOG.md). Las secciones de archivo describen cortes anteriores.

Validación final con Node 22.23.2 · 169 pruebas de servidor y 8 de web aprobadas, comprobación de tipos y compilación de ambos proyectos con APP_BASE=hormiga. El ensayo móvil se detalla en PILOTO.md. Después del ensayo se ajustaron mensajes, el control de texto al usar favoritos y el tratamiento de preguntas sobre pendientes. Repetir estos casos en el próximo ensayo.

Enfoque de revisión sugerido

- Idempotencia entre /transactions y /capture/confirm al actualizar pestañas antiguas. Un conflicto de recibo requiere revisar Movimientos. No generar una clave nueva automáticamente.
- Vinculación explícita, conservación de fecha y cotización originales, pagos y proyecciones separados del gasto. Comparaciones por días equivalentes y supresión cuando cambian las fuentes.
- Piloto con datos ficticios, autenticación normal, recordatorios internos y asistente simulado. Android físico y la medición de cinco segundos siguen abiertos. No hay autorización para producción.

## Piloto · segunda entrega

En /asistente hay un intérprete local intercambiable. Probar “Gastos hoy”, “Gastos personales esta semana”, “Comparar el trimestre pasado”, “Gastos del 2026-01-01 al 2026-02-28” y “Gasté 3500 en café”. La propuesta requiere revisión y confirmación explícita. Las comparaciones muestran importes nominales por fecha de imputación. Revisar límites en el backlog antes de evaluar conclusiones.

## Piloto · primera entrega

Consultar [BACKLOG](docs/BACKLOG.md). La fase 1 unifica las confirmaciones manuales y de texto, incorpora conciliación explícita por cuenta y monto y reanuda informes atrasados. El arranque migra automáticamente. Usar exclusivamente bases aisladas.

## Archivo de la auditoría anterior

Compará `534bfc5` con la punta de `docs/plan-v0.9`. Alpha.10 actualiza versiones y documentación. El último cambio funcional es `920c5f1`.

| Commit | Revisión sugerida |
|---|---|
| `fef4511` | Aislamiento por hogar y usuario, cola tras reconexión, favoritos sin importe e idempotencia. |
| `6fb7a30` | Validación del [contrato JSON](docs/IMPORTACION_IA.md), signos, duplicados, conservación de la fuente y conciliación por moneda. |
| `2b7d4e8` | Consultas de solo lectura, correspondencia entre cifras y movimientos, agenda optativa y un informe por usuario y fecha argentina. |
| `920c5f1` | Borrador del formulario manual, fuente visible al importar y preguntas de seguimiento por mes o moneda. |

La auditoría de alpha.10 habilitó las tres fases siguientes en desarrollo.

## Cómo retomar

1. Revisá el estado de Git y, si están disponibles en el entorno local, las instrucciones de AGENTS.md y el contexto privado. No subas archivos privados. En un clon remoto, el contexto local no forma parte del repositorio.
2. Leé [Hormiga IA](docs/HORMIGA_IA.md), que tiene prioridad sobre el [plan técnico original](docs/PLAN_V0.9.md). El [backlog](docs/BACKLOG.md) registra el avance real y cómo probarlo.
3. Cuando David reanude el desarrollo, continuá en esta rama. Consultá a David antes de decisiones funcionales importantes, costos o servicios externos, eliminación de datos y despliegues. Las autorizaciones históricas de abajo corresponden exclusivamente a versiones anteriores.

## Qué funciona

- [Motor mensual](server/src/analytics/spending.ts) y [dashboard](web/src/pages/Dashboard.tsx). Ranking por categorías de dos niveles, conceptos, comercios, destinatarios y pagadores. Filtros por parte, detalle por movimiento, ARS y USD separados, fecha de imputación o compra sin cuotas. Mantener los pagos y previsiones fuera de los consumos.
- [Carga manual](web/src/components/QuickAdd.tsx) y [borradores de texto](web/src/components/TextCapture.tsx). El [intérprete local](web/src/lib/capture.ts) usa reglas acotadas. El dictado depende del teclado. No se conectó un proveedor de IA.
- [Confirmación](server/src/routes/capture.ts) atómica por lote con clave de operación. El usuario confirma explícitamente. La tarjeta «Hormiga hoy» muestra cifras de la vista actual. [Consultas e informes](server/src/assistant/) funcionan mediante reglas locales y el motor mensual. El informe es optativo por usuario y se genera en el servidor.

## Pendientes después de la auditoría

La carga rápida y por texto guarda borradores y favoritos en el dispositivo. El botón + conserva un borrador manual. [Importación JSON](docs/IMPORTACION_IA.md) admite documentos del esquema v1, con validación, fuente preservada y conciliación. Verificá en Android la recuperación con red intermitente y varias pestañas. Después ampliá preguntas, cobertura y avisos según el backlog. Consultá antes de habilitar canales externos.

## Entorno y verificación

**El arranque migra automáticamente a SQLite v13**. v10 agrega comprobantes de operación, v11 la fuente del resumen y v12 preferencias, informes y registros diarios. Usá una ruta `DATABASE_PATH` temporal independiente y datos sintéticos. No arranques esta rama sobre una base existente sin copia consistente y ensayo. El binario 0.8.0 rechaza v12. No mezcles la v3 de `feat/importar-resumen`.

Con Node ≥22.13.0, ejecutá en `server/` los comandos `npm run typecheck`, `npm test` y `npm run build`. En `web/` ejecutá `npm test` y `npm run build` con `APP_BASE=hormiga`. Sincronizá ambas versiones y lockfiles con cada cambio.

En alpha.10, con Node 22.23.2 y `APP_BASE=hormiga`, pasaron 160 pruebas de servidor y 7 de web, sin fallos, cancelaciones ni omisiones. Pasaron el typecheck y la compilación de ambos proyectos. La compilación web generó la PWA. En la etapa funcional anterior se verificaron la restauración sintética v9 y el recorrido de carga hasta el editor en navegador. Quedan pendientes el ensayo con copia autorizada y la prueba real en Android.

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