# Hormiga IA · Entregas

Rige [HORMIGA_IA.md](HORMIGA_IA.md) sobre [PLAN_V0.9.md](PLAN_V0.9.md). Cada versión alpha se prueba con datos sintéticos. Ninguna implica autorización de producción.

| Hito | Estado y siguiente entrega |
|---|---|
| 0 | Auditoría y línea base completas. Reutilizar v9. El esquema ya permite jerarquía, revisión y partes. Ensayar restauración aislada antes del piloto. |
| 1 | Motor mensual y categorías de dos niveles en alpha.1. Inicio, filtros, detalle y carga manual en alpha.2. Pendiente QA de uso real. |
| 2 | Alpha.3 implementa confirmación idempotente por lote. Alpha.4 interpreta texto localmente y confirma borradores editables. Pendientes favoritos y cola offline por usuario. JSON multibanco versionado con revisión, evidencia, deduplicación y conciliación previa. A01–04 y A11–15. |
| 3 | Preguntas trazables con herramientas de lectura, proveedor simulado, digest y preferencias persistentes. A05–09. |
| 4 | Dictado, silencios, check-in y avisos. Consultar canal y consentimiento antes de integraciones. A07–10. |
| 5 | Comparaciones básicas al tener cobertura suficiente. Luego IPC, Pareto, frecuencia, alias y recurrentes. |
| 6 | Adjuntos y extracción multimodal con el mismo contrato validado. Consultar costos, proveedor y tratamiento de datos antes de conexión externa. |
| 7 | Restauración, seguridad, Android/PWA y medición de carga real. A16–17. Consultar corte y despliegue. |

**Compatibilidad**. La migración v10 agrega solo `capture_receipts`. Sustituye la numeración tentativa del plan. No arrancar la rama contra una base anterior sin copia y ruta independiente. El arranque migra automáticamente y el binario v9 rechaza una base v10. Restauración sintética v9 en memoria verificada. El ensayo con una copia privada queda para el corte autorizado.

### Probar la carga local

Usar una instalación de prueba aislada con cuentas de demostración. En Inicio escribir «Gasté 35 mil en supermercado en efectivo» o «Ayer pagué 89.450 de supermercado con Visa, y 6 mil en un café en efectivo». Revisar los borradores, elegir cualquier cuenta ambigua, desmarcar compras si corresponde y confirmar. Un destinatario vacío queda por revisar. El dictado depende del teclado. No hay grabación desde la aplicación ni servicio de IA.

La protección de reintentos de texto se aplica por operación. El formulario conserva la clave mientras se mantenga abierto y permite reintentar al perder la respuesta. Al cerrar o recargar la página se pierde el borrador. Verificar Movimientos antes de volver a cargar. El aviso de mensajes repetidos compara el último texto confirmado en el componente. La carga manual tradicional todavía no usa la nueva clave.

QA en navegador local con base temporal y usuario ficticio. Antes de confirmar, neto cero. Después, un gasto de ARS 35.000 en Supermercado, 100 % de participación y apertura del editor desde el detalle. No se midieron tiempos de uso en Android.

El informe mensual usa POST de solo lectura en `/api/analytics/spending` para mantener filtros de personas y conceptos fuera de la URL. La sesión determina el hogar. La respuesta combina ranking, fuentes y página de hasta 50 movimientos. La clasificación vigente se aplica al consultar sin reescribir registros históricos.
