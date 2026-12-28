# Hormiga IA · Entregas

Rige [HORMIGA_IA.md](HORMIGA_IA.md) sobre [PLAN_V0.9.md](PLAN_V0.9.md). Cada versión alpha se prueba con datos sintéticos. Ninguna implica autorización de producción.

| Hito | Estado y siguiente entrega |
|---|---|
| 0 | Auditoría y línea base completas. Reutilizar v9. El esquema ya permite jerarquía, revisión y partes. Ensayar restauración aislada antes del piloto. |
| 1 | Motor mensual y categorías de dos niveles en alpha.1. Inicio, filtros, detalle y carga manual en alpha.2. Pendiente QA de uso real. |
| 2 | Alpha.3 implementa confirmación idempotente por lote. Pendientes borradores de texto, favoritos y cola offline por usuario. JSON multibanco versionado con revisión, evidencia, deduplicación y conciliación previa. A01–04 y A11–15. |
| 3 | Preguntas trazables con herramientas de lectura, proveedor simulado, digest y preferencias persistentes. A05–09. |
| 4 | Dictado, silencios, check-in y avisos. Consultar canal y consentimiento antes de integraciones. A07–10. |
| 5 | Comparaciones básicas al tener cobertura suficiente. Luego IPC, Pareto, frecuencia, alias y recurrentes. |
| 6 | Adjuntos y extracción multimodal con el mismo contrato validado. Consultar costos, proveedor y tratamiento de datos antes de conexión externa. |
| 7 | Restauración, seguridad, Android/PWA y medición de carga real. A16–17. Consultar corte y despliegue. |

**Compatibilidad**. La migración v10 agrega solo `capture_receipts`. Sustituye la numeración tentativa del plan. No arrancar la rama contra una base anterior sin copia y ruta independiente. El arranque migra automáticamente y el binario v9 rechaza una base v10. Restauración sintética v9 en memoria verificada. El ensayo con una copia privada queda para el corte autorizado.

El informe mensual usa POST de solo lectura en `/api/analytics/spending` para mantener filtros de personas y conceptos fuera de la URL. La sesión determina el hogar. La respuesta combina ranking, fuentes y página de hasta 50 movimientos. La clasificación vigente se aplica al consultar sin reescribir registros históricos.
