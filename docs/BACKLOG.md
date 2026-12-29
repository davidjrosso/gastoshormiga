# Hormiga IA · Entregas

Rige [HORMIGA_IA.md](HORMIGA_IA.md) sobre [PLAN_V0.9.md](PLAN_V0.9.md). Cada versión alpha se prueba con datos sintéticos. Ninguna implica autorización de producción.

## Piloto desde c21e4d4

### Fase 3 · alpha.13 · SQLite v14

- Navegación móvil con Análisis, Movimientos, Asistente, Tarjetas y Más. Fijos, Compras y Hormiga siguen disponibles desde Más. El botón flotante de producto aparece en Compras. Favoritos con importe escrito, revisión de cuenta y confirmación superior. La conciliación usa un diálogo con botones.
- Bloqueo cruzado de recibos entre pestañas de versiones anteriores y nuevas. Un conflicto exige revisión manual. Los navegadores sin Web Locks mantienen la unicidad del identificador en el servidor pero no la exclusión de edición local.
- Lanzador independiente npm run pilot y [procedimiento reproducible](PILOTO.md). E2E en navegador de 390 × 844 con hogar nuevo, favorito, dos compras, consulta, detalle y propuesta sin alta. Segunda pestaña bloqueada hasta liberar el borrador.
- Pendiente · certificar tiempo en Android físico, dictado, PWA, cortes reales de red, recuperación con navegador cerrado, conciliación táctil y varias pestañas sin Web Locks. Probar la actualización sobre una copia autorizada antes de considerar producción.

### Fase 2 · alpha.12 · SQLite v14

- /assistant/interpret valida la salida de un proveedor simulado. Solo admite consulta mensual, intervalo o propuesta del texto original. /assistant/report recalcula desde la sesión. Las consultas mensuales por nombre exacto se mantienen. Períodos actuales hasta hoy, semana desde lunes, mes, trimestre, semestre, anteriores y fechas ISO de hasta 366 días.
- Neto nominal por moneda, movimientos distintos, días activos, comercios, evolución por rubro y detalle por parte. Personal exige destinatario revisado igual al nombre único del usuario. Hogar exige destinatario revisado Hogar. Todos incluye lo pendiente. El pagador se analiza aparte desde el tablero. Los pagos declarados en documentos confirmados y las cuotas estimadas del mes siguiente a hoy se muestran aparte para el hogar completo.
- Comparación con los mismos días de duración inmediatamente anteriores. Exige ventanas cerradas, registros, mismas cuentas y vías de carga, verificación del usuario y destinatarios completos al filtrar. El aporte de cada rubro se rastrea a sus movimientos. Señales nominales sobre gastos habituales revisados sin cuotas, agrupados por concepto, categoría, comercio y destinatario. Posible mensualidad con tres compras espaciadas 25 a 35 días. Atípico si supera dos veces la mediana de al menos tres compras previas, solo con cobertura confirmada.
- Aviso diario optativo en la aplicación mientras se consulta el asistente o inicio. Se silencia al declarar un día sin gastos. Contrato NotificationChannel reservado para adaptadores con consentimiento independiente. La migración agrega assistant_reminders.
- Pendientes de auditoría y evolución · probar volumen grande, normalizar destinatarios a identificadores estables, integrar IPC en esta vista y ampliar lenguaje libre. La presencia de fuentes por ventana no demuestra integridad de cada resumen. La comparación depende también de la revisión humana. Las proyecciones cubren cuotas identificadas, no deuda total. Sin proveedor externo ni envíos.

### Fase 1 · alpha.11 · SQLite v13

- Confirmación común en /api/capture/confirm, incluyendo desgloses, evento y nota. La cola conserva el cuerpo hasta recibir éxito o rechazo de validación. Una respuesta incierta conserva la clave. Web Locks coordina editores y envíos entre pestañas que lo soportan. La unicidad final es por operación, usuario y hogar en SQLite. Dos operaciones independientes con el mismo importe pueden ser compras reales.
- Revisión al incorporar tarjetas. Se proponen gastos sin vincular de la misma cuenta, moneda e importe en la fecha de cierre o a tres días de la compra. Elegí el candidato para conservar su ID y detalle e imputarlo al cierre, o conservar ambas compras. Se conserva la fecha y cotización anterior en card_manual_matches. Se rechaza un pagador diferente. No se fusionan automáticamente compras ni se buscan importes aproximados.
- El cursor persistente next_day se actualiza en la transacción del informe. Se recuperan hasta siete fechas por usuario en cada pasada, con conteo de intentos. El informe recuperado utiliza el registro disponible al recalcularlo. La recuperación comienza al habilitar la preferencia o migrar a v13.
- Pruebas sintéticas de Visa y Mastercard, discrepancias de descripción, reversos, impuestos, intereses, cuotas, pagos, reinicios y dos sesiones. Pendiente validación Android real, con varias pestañas y cortes de red.

## Archivo · corte 0.9.0-alpha.10

Los cambios funcionales llegan hasta alpha.9. Alpha.10 conserva SQLite v12 y prepara la revisión de [los cuatro commits de implementación](../ENTREGA-IA.md). La auditoría de este corte ya finalizó.

| Hito | Estado y siguiente entrega |
|---|---|
| 0 | Auditoría y línea base completas. Reutilizar v9. El esquema ya permite jerarquía, revisión y partes. Ensayar restauración aislada antes del piloto. |
| 1 | Motor mensual y categorías de dos niveles en alpha.1. Inicio, filtros, detalle y carga manual en alpha.2. Pendiente QA de uso real. |
| 2 | Alpha.6–9. Borradores locales, favoritos sin importe, confirmación idempotente, recuperación manual y [JSON v1](IMPORTACION_IA.md). Pendiente validar reconexión real y simultaneidad entre dispositivos. |
| 3 | Alpha.8–9. Consultas mensuales, seguimiento de mes o moneda e informes automáticos dentro de la aplicación. Pendientes proveedor intercambiable y comprensión de períodos más amplios. |
| 4 | Disponible «Hoy no tuve gastos» y dictado del teclado. Pendientes silencios, postergación y avisos externos. Consultar canal y consentimiento antes de integraciones. |
| 5 | Comparaciones básicas al tener cobertura suficiente. Luego IPC, Pareto, frecuencia, alias y recurrentes. |
| 6 | Adjuntos y extracción multimodal con el mismo contrato validado. Consultar costos, proveedor y tratamiento de datos antes de conexión externa. |
| 7 | Restauración, seguridad, Android/PWA y medición de carga real. A16–17. Consultar corte y despliegue. |

**Compatibilidad**. El esquema vigente es v12. v10 agrega `capture_receipts`, v11 agrega `statement_sources` y v12 agrega `assistant_preferences`, `daily_digests` y `daily_checkins`. Sustituye la numeración tentativa del plan. No arrancar la rama contra una base anterior sin copia y ruta independiente. El arranque migra automáticamente y el binario v9 rechaza una base v12. Restauración sintética v9 en memoria verificada. El ensayo con una copia privada queda para el corte autorizado.

### Probar la carga local

Usar una instalación de prueba aislada con cuentas de demostración. En Inicio escribir «Gasté 35 mil en supermercado en efectivo» o «Ayer pagué 89.450 de supermercado con Visa, y 6 mil en un café en efectivo». Revisar los borradores, elegir cualquier cuenta ambigua, desmarcar compras si corresponde y confirmar. Un destinatario vacío queda por revisar. El dictado depende del teclado. No hay grabación desde la aplicación ni servicio de IA.

Después de Revisar, cada borrador se guarda por usuario y hogar en el almacenamiento del navegador. Los favoritos guardan concepto, comercio, destinatario, cuenta y categoría. Para usarlos, escribí el monto y tocá el favorito. Verificá los campos y confirmá. No se conserva el importe en la plantilla.

La carga rápida y por texto conserva el lote confirmado con su clave hasta recibir respuesta. Al recuperar conexión con Inicio abierto o volver a entrar, reintenta solo los lotes ya confirmados. El botón + recupera un único borrador manual de gasto y permite reintentar al volver a abrirlo. Las transferencias e ingresos no se guardan como borradores. La disponibilidad offline requiere abrir previamente la aplicación con sesión y catálogo. Los datos locales quedan en ese perfil del navegador, sin cifrado adicional. No usar en equipos compartidos sin perfiles separados. Limpiar el almacenamiento del sitio elimina los pendientes locales.

### Consultas e informes

Abrí Preguntale a Hormiga y probá «¿En qué gasté más este mes?», «Top comercios», «¿Cuánto gasté en categoría Supermercado?» o «Total en USD 2026-10». Usá «¿Y el mes pasado?» o «¿Y en USD?» para cambiar el alcance. Las consultas usan el neto imputado del hogar y nombres exactos. La respuesta abre los filtros correspondientes. La conversación es temporal y se limpia al actualizar los gastos.

El informe está desactivado inicialmente. Al activarlo, el servidor verifica la agenda al arrancar y cada minuto, según hora argentina. Guarda como máximo un informe por usuario y día, separado por moneda. Los últimos siete están disponibles en Inicio. La instantánea corresponde a la hora de ejecución. Si el servidor permanece apagado un día completo, ese día no se reconstruye. No se envían mensajes ni se consulta ningún proveedor externo.

### Verificación de publicación · alpha.10

Node 22.23.2 y `APP_BASE=hormiga`. Servidor 160/160 y web 7/7, sin omisiones ni cancelaciones. TypeScript y compilación aprobados en ambos proyectos. El frontend generó el service worker y el manifiesto de la PWA. Las pruebas de navegador indicadas abajo corresponden a la etapa funcional previa.

### Pendientes de validación

- Repetir en Android/PWA la carga y la recuperación de operaciones con pérdida de red después de confirmar. Verificar varias pestañas, cambio de usuario y medición de tiempos.
- Contrastar JSON v1 con más diseños anonimizados. Los documentos sin datos críticos o con otra identidad contable requieren revisión. No hay extracción multimodal integrada.
- Verificar el informe diario en un piloto prolongado. El programador depende de que el servidor esté en ejecución. La generación optativa no incluye notificaciones externas.
- Ensayar la migración y la restauración en copia autorizada antes de cualquier corte.

### Verificación funcional previa · alpha.9

160 pruebas server y 7 web, typecheck y compilaciones correctas. En navegador con base ficticia se recuperaron borradores tras recarga, se confirmó un gasto con centavos y se cotejó con la respuesta del asistente. Se comprobó la fuente del JSON en la primera apertura, los saldos separados y el bloqueo previo a confirmar. Las pruebas de agenda usaron fechas simuladas.

QA en navegador local con base temporal y usuario ficticio. Antes de confirmar, neto cero. Después, un gasto de ARS 35.000 en Supermercado, 100 % de participación y apertura del editor desde el detalle. No se midieron tiempos de uso en Android.

El informe mensual usa POST de solo lectura en `/api/analytics/spending` para mantener filtros de personas y conceptos fuera de la URL. La sesión determina el hogar. La respuesta combina ranking, fuentes y página de hasta 50 movimientos. La clasificación vigente se aplica al consultar sin reescribir registros históricos.
