# Hormiga 0.9 · Análisis de gastos

> La [ampliación Hormiga IA](HORMIGA_IA.md) tiene prioridad. El orden de implementación vigente está en [BACKLOG.md](BACKLOG.md). Este documento conserva el diagnóstico original.

**Propuesta para revisión** · Base 0.8.0 (`d076126`, esquema SQLite v9) · Rama `docs/plan-v0.9`

La pregunta de inicio será **¿dónde se concentra el gasto y qué cambió?** Cada cifra debe poder explicarse con movimientos del hogar. Recomiendo entregar primero un ranking nominal conciliable con 0.8.0 y habilitar las comparaciones reales después de verificar cobertura e índices.

Esta entrega documenta el diseño. La versión preliminar `0.9.0-plan.0` identifica los manifiestos y lockfiles de la rama. No hay cambios funcionales, migraciones ejecutadas sobre instalaciones ni despliegue. El diagnóstico parte del código, documentación y pruebas locales. No estima la calidad ni el volumen de los datos privados.

## 1. Diagnóstico de la instalación y componentes reutilizables

### Recorrido actual

- **Servidor**. Node ≥22.13, TypeScript, Hono y Zod. [index.ts](../server/src/index.ts) monta la API y sirve la SPA compilada en producción. [auth.ts](../server/src/auth.ts) resuelve usuario y hogar por sesión. Reutilizar `requireAuth` y derivar siempre el hogar en servidor. Mantener el proceso único y el volumen persistente de SQLite.
- **Persistencia**. [db/index.ts](../server/src/db/index.ts) abre better-sqlite3 con WAL, claves foráneas y migración automática. Conviven Drizzle y SQL directo. El esquema efectivo incluye las tablas de [migrate.ts](../server/src/db/migrate.ts), además de las declaradas en Drizzle. Cada paso actualiza `user_version` en transacción. Se rechazan esquemas futuros y la v3 incompatible. No integrar `feat/importar-resumen`.
- **Cliente**. React 18, React Router, Vite, Tailwind, Lucide y Recharts disponible. [App.tsx](../web/src/App.tsx) gestiona sesión, navegación, actualización y generación de fijos. [api.ts](../web/src/lib/api.ts) concentra los contratos. Mantener `APP_BASE=hormiga`, rutas bajo `/hormiga/`, proxy y PWA. La versión visible y la de salud provienen de los respectivos paquetes.
- **Entrada**. `QuickAdd`, `ExpenseFields`, `EditTransaction`, `EventPicker` y `StatementMovements` cubren carga, desglose, revisión, eventos e incorporación bancaria. [transactions.ts](../server/src/routes/transactions.ts) ofrece alta, consulta por ID, filtros, edición y borrado con restricciones para vinculados. Conservar esos controles en todo acceso desde análisis.

| Área de la API actual bajo `/api` | Qué conservar y qué revisar |
|---|---|
| `auth`, `health`, `accounts`, `categories`, `merchants` | Sesiones, cuentas, catálogos por hogar, archivo y orden alfabético. Extender categorías y validar referencias también al escribir. |
| `transactions`, `recurring`, `events` | Movimientos, reglas materializadas y asignación individual o masiva de eventos. Movimientos filtra por categoría de cabecera, lo que puede omitir una parte clasificada en otra categoría. |
| `statements`, `analytics/installments` | Análisis PDF/texto, borrador, conciliación, confirmación, incorporación, liquidaciones y previsión independiente. Mantener los contratos y las restricciones de edición. |
| `analytics/expenses`, `expense-options` bajo `analytics` | Fuente de la pantalla actual. Período, moneda, fecha, grupos, revisión y sugerencias. Extraer las reglas de [expenses.ts](../server/src/expenses.ts). |
| `analytics/dashboard`, `summary`, `history`, `trends`, `hormiga`, `subscriptions` bajo `analytics` | Compatibilidad. [hormiga.ts](../server/src/analytics/hormiga.ts) trabaja con movimientos de cabecera. Hay sumas nominales sin partición por moneda. La historia termina en el mes actual. Las tendencias usan meses anteriores con actividad, que pueden ser discontinuos. |
| `analytics/savings`, `analytics/fx`, cuentas y tenencias | Ahorros todavía consulta `dashboard`. Conservar módulo, cotizaciones y acceso desde Ajustes, fuera del inicio. |
| `shopping`, VEA, comparación y ML | Preservar lista sincronizada, operaciones offline, enlaces de productos, cotizaciones y OAuth. Marcar comprado o cotizar no crea un gasto. |

[Dashboard.tsx](../web/src/pages/Dashboard.tsx) usa [ConsumptionSummary](../web/src/components/ConsumptionSummary.tsx), cuotas y accesos a Ahorros y Eventos. La página Hormiga reutiliza el resumen en “Qué se repite”. Hoy ya se puede abrir un grupo y editar un movimiento. El cliente vuelve a normalizar nombres y filtra los ítems descargados. Faltan filtros encadenados, comercio como dimensión, series comparables y paginación del análisis. Mantener el resumen anterior para sus otros consumidores durante la transición.

### Modelo y consecuencias

| Dato | Estado en v9 | Decisión propuesta |
|---|---|---|
| Movimiento | `transactions` guarda tipo, cuenta, fecha, moneda, importe entero en unidades menores, comercio, categoría, pagador, creador y posible regla fija. | Única fuente monetaria. Distinguir quién registró, quién pagó y para quién fue. |
| Categoría | `categories.parent_id` existe sin jerarquía operativa en altas, edición ni informes. La categoría de la transacción puede diferir de la revisada. | Dos niveles por ID. La categoría efectiva de cada parte determina su rama. Mantener archivo e historial. |
| Concepto y destinatario | `expense_details.data_json` por transacción contiene revisión, concepto, destinatario, categoría, cantidad, unidad y hasta 50 partes. Los textos carecen de ID propio. | Usar el detalle guardado. Sin él, conservar el fallback de 0.8 y rotular sugerencias de comercio o categoría personal como pendientes. Ofrecer filtro de revisados y mostrar importe pendiente. |
| Comercio | `merchants` es opcional y único por hogar y nombre normalizado. En tarjeta puede ser el descriptor bancario, incluso de un cargo. `/merchants/merge` reasigna movimientos y borra el origen. | Agrupar inicialmente por ID, identificar descriptores y separar cargos bancarios en el análisis comercial. Para consolidar variantes usar alias reversibles, sin invocar la fusión. |
| Personas | Pagador vinculado a usuario. Destinatario libre, incluido Hogar. El titular del resumen tiene mapeo independiente. | Pagador por ID, destinatario por texto normalizado dentro del hogar. No inferir parentesco, usuario ni identidad por coincidencia. |
| Eventos y fijos | `event_transactions` asigna un evento por gasto. `habitualExpenseSql` excluye extraordinarios. `recurring_rules` genera movimientos con `recurring_rule_id` y guarda el último período generado. | Conservar evento como eje independiente. Contar solo lo materializado. Identificar fechas futuras dentro del mes y distinguirlas del gasto hasta hoy. |
| Tarjetas | Documento JSON, asignaciones, usuarios, vínculos y liquidaciones separados. `card_event_rules` y `card_concept_rules` propagan por identidad exacta de compra. | Conservar el original y las reglas de [events.ts](../server/src/events.ts). Sin cupón o ante ambigüedad, revisión individual. |

**Riesgos prioritarios.** El resumen agrupa categorías y pagadores por nombre normalizado, de modo que dos IDs pueden confundirse. La cobertura actual mezcla monedas, usa imputación y devuelve hasta cuatro meses con actividad. No certifica meses completos. Además, `expenseOverview` carga el historial de la moneda antes de filtrar por fecha, trae documentos repetidos y consulta el detalle por movimiento. Repetir esa llamada por cada mes multiplicaría el trabajo síncrono en SQLite.

## 2. Contrato de gasto y conciliación

1. Partir de `transactions` del hogar con `type='gasto'`, una moneda por consulta. Ingresos y transferencias quedan fuera. Conservar signos, incluidos reintegros negativos. No inferir devoluciones desde ingresos.
2. Si hay partes válidas, emitir exclusivamente esas partes. Si no hay desglose, emitir una fila por movimiento. Cantidad y unidad son descriptivas. Validar suma exacta contra la cabecera, con enteros seguros. Ante detalle inválido, mostrar el importe original una vez en “Revisar desglose”, bloquear comparaciones afectadas y registrar la incidencia sin alterar el dato.
3. Aplicar filtros de parte antes de sumar. Contar movimientos distintos por ID. Dos partes de un mismo gasto pueden aparecer en grupos diferentes, por lo que los conteos de grupos no se suman. El detalle muestra “importe en este filtro” y “total del movimiento”.
4. Incluir extraordinarios en el total predeterminado. Ofrecer Todos, Habituales, Extraordinarios y evento concreto. Comparar siempre el mismo universo e indicar cuándo se excluyeron eventos.
5. Separar ARS y USD desde la consulta hasta el formateo. Los importes sin clasificación siguen en el denominador con claves reservadas para cada ausencia. Nunca ocultar pendientes al calcular el total general.

### Tarjetas y pagos

Conservar [el circuito de importación](TARJETAS.md) y [la clasificación v9](CONSUMOS.md). PDF.js y OCR local, revisión del borrador y conciliación preceden a la incorporación. [postStatementMovements](../server/src/statements/movements.ts) incorpora asignaciones no nulas de personas vinculadas para consumos, impuestos, intereses y percepciones recuperables asignadas. La clave de vínculo es resumen + línea + titular asignado, con transacción única.

| Situación | Resultado esperado |
|---|---|
| Compra simple en enero, cierre en febrero | `booked` la muestra en febrero. `consumed` en enero. Son vistas alternativas. |
| Compra en cuotas | Solo cuotas incorporadas al cierre en `booked`. En `consumed` informar exclusiones sin reconstruir la compra. Previsión del último resumen confirmado por tarjeta en su módulo. |
| Cargos e impuestos | Mantener imputación en ambas vistas y exponer tipo de línea. Una percepción solo participa si fue incorporada. |
| Pago bancario, adelanto, liquidación, cobro a adicional, importe asumido, solo liquidación o borrador | Ningún gasto adicional. Nunca sumar saldos, documentos, asignaciones o liquidaciones a los movimientos. |
| Reintento de incorporación | Mantener atomicidad y clave única. Preservar bloqueo de posible duplicado manual por cuenta, moneda, importe, fechas y descriptor o nota. |
| Pago registrado manualmente como gasto o fijo que coincide con una importación | El control actual no cubre todas las variantes. Sugerir revisión por cuenta, fecha, moneda, importe y posible cierre. Nunca excluir por texto o importe solamente. |

Para pagos nuevos, facilitar transferencia a cuenta de tarjeta cuando corresponda. Para históricos, ofrecer **marcar como pago de resumen o duplicado** con evidencia, confirmación y deshacer. Guardar decisión aparte, impedir excluir un consumo bancario vinculado por este flujo y mostrar conciliación por moneda entre registrado, excluido y analizado. Antes de confirmar, los candidatos siguen visibles con advertencia de posible sobreconteo. No prometer detección perfecta ni modificar saldos con una etiqueta analítica.

## 3. Indicadores y comparaciones

### Ranking y Pareto

- **Neto** = cargos positivos menos valor absoluto de reintegros. Orden inicial por neto descendente, desempate por nombre en español e ID. Alternar importe, frecuencia, importe medio y cambio absoluto. Mostrar también grupos con saldo negativo.
- **Concentración** sobre cargos positivos del universo filtrado. Para cada grupo, cuota = positivos del grupo / total positivo. Ordenar por positivos para Pareto, sumar antes de redondear y señalar el conjunto mínimo que alcanza al menos 80 %. Indicar empates en el corte. Si no hay positivos, ocultar porcentajes y curva. Mostrar devoluciones aparte y explicar por qué el neto difiere. “Otros” expande el resto después de calcular el corte sobre todos los grupos.
- **Frecuencia** = movimientos distintos con cargo positivo, días activos y meses con actividad. Media = positivos filtrados / movimientos positivos distintos. Mediana sobre el aporte agregado de cada movimiento al grupo. Para cargos divididos entre titulares, distinguir movimientos de operaciones bancarias únicas por resumen y línea. Las cuotas cuentan como imputaciones, nunca como nuevas visitas.
- **Qué explica el cambio**. Unir grupos de ambos períodos, incluidos los que desaparecen. Mostrar diferencia absoluta, porcentaje solo con base positiva y diferencia de participación en puntos porcentuales. Separar aumentos y bajas. La suma de diferencias netas debe explicar la diferencia global.
- **Precio y cantidad**. Cuando concepto y unidad sean homogéneos y haya cantidades positivas revisadas, ofrecer importe positivo / cantidad total y cobertura de la muestra. No mezclar kg con unidades ni atribuir una suba a precios si cambió la composición.

### Tiempo, cobertura e inflación

Proponer mes anterior, mismo mes del año previo, promedio de tres meses calendario anteriores y serie de 6, 12 o 24 meses terminada en el período elegido. Usar fecha civil argentina y límites de mes, incluyendo años bisiestos. El mes abierto muestra datos parciales y fijos posteriores al día de corte por separado. No proyectar automáticamente.

Construir un calendario continuo por hogar, moneda y base, antes de aplicar filtros de grupo. Mostrar manuales, fijos, tarjetas incorporadas por cuenta, cierres faltantes, exclusiones y pendientes. En consumo, contemplar cierres posteriores con compras del mes. Proponer que el hogar confirme cobertura por período y fuentes tras revisar faltantes. Invalidar la confirmación ante cambios relevantes. Hasta entonces mostrar importes observados y huecos sin variaciones automáticas.

| Estado | Tratamiento |
|---|---|
| Mes confirmado con fuentes equivalentes y sin gasto en el grupo | Cero válido. Si la base es cero mostrar “sin gasto previo”, sin división. |
| Sin datos ni confirmación, fuentes distintas, mes abierto o cierre pendiente | Hueco o dato parcial rotulado. No sustituir por cero, unir huecos ni buscar otro mes silenciosamente. |
| Tres meses anteriores completos y comparables | Promedio de los tres, incluyendo ceros válidos. Si falta uno, indicar cuál y suspender ese indicador. |
| Cambio de filtro, clasificación o alias | Recalcular ambas ventanas con la misma definición. Mostrar que el informe usa la clasificación vigente. |

Para ARS ofrecer **nominal** y **pesos de un mes de referencia**. Usar el nivel general nacional del [IPC de INDEC](https://www.indec.gob.ar/indec/web/Nivel4-Tema-3-5-31). Importar una serie mensual validada y versionada de forma independiente de los gastos. Conservar fuente, fecha de publicación, base de la serie y revisión. No enviar información del hogar. Rechazar índices no positivos, duplicados conflictivos y series de bases incompatibles sin empalme verificado.

`importe real(m, referencia) = importe nominal(m) × IPC(referencia) / IPC(m)`

Ajustar cada mes antes de promediar o acumular. Usar razones enteras de precisión suficiente y redondear al centavo al presentar, repartiendo residuos de forma determinista entre grupos para conciliar. Exhibir mes de referencia y revisión. Si falta un índice, mantener el nominal y declarar real no disponible. No interpolar ni usar dólar como IPC. USD se analiza nominalmente por separado. El IPC general mide poder adquisitivo de referencia, no el precio particular del producto.

### Repeticiones y recurrentes

Distinguir tres señales. Conservar “Qué se repite” para conceptos habituales con varios movimientos en el mes. Mostrar los fijos generados por regla una vez. Para candidatos a suscripción, reutilizar la idea de intervalos de `detectSubscriptions` y revisar sus límites actuales de dos operaciones, agrupación por comercio y tolerancia nominal del 35 %.

Propuesta inicial verificable para recurrencia mensual: misma moneda, comercio y concepto revisado, al menos tres meses consecutivos comparables con una operación positiva por mes e intervalos de 25 a 35 días. Usar fechas reales de compra para evitar patrones de cierre. Descartar cuotas, cargos bancarios, extraordinarios, reintegros, duplicados y reglas ya generadas. Mostrar evidencia, mediana del intervalo, último importe y evolución real si hay IPC. Etiquetar importes variables, sin descartar automáticamente por inflación. No crear reglas ni movimientos. Evaluar cadencia anual por separado cuando exista suficiente historia.

## 4. Inicio y navegación

**Diseño móvil propuesto**, de arriba hacia abajo. En escritorio, ranking y serie pueden compartir fila. En ambos, conservar tabla accesible, teclado y etiquetas de texto además de color.

| Bloque | Contenido y acción |
|---|---|
| Controles persistentes | Mes o rango, ARS/USD, imputado/consumo, todos/habituales/evento, nominal/real. Más filtros para cuenta, tarjeta, pagador, destinatario, origen y revisión. Restablecer en un toque. |
| Gasto neto | Positivos, reintegros, movimientos, media, pendientes por cantidad e importe. Avisos de cobertura, exclusiones y base temporal junto al total. |
| Dónde se concentra | Barras horizontales con importe y participación, primeras cinco filas y ver todas. Alternar categoría, subcategoría, concepto, comercio, destinatario y pagador. Acción “Ver 80 %”. |
| Qué cambió | Serie mensual, referencia explícita y grupos con mayores subas y bajas. Tocar un mes conserva los filtros. |
| Frecuencia y revisión | Compras frecuentes, fijos, posibles recurrentes y pendientes accionables. Estados de carga, vacío, error y reintento. |

Ejemplo de recorrido: **Alimentación → Carnicería → Carne → Comercio A → movimiento**. Cada paso añade un filtro y conserva el subtotal y el porcentaje del nivel anterior. Permitir empezar por comercio, saltar un nivel o abrir movimientos directamente. Ofrecer “Sin subcategoría” para gastos directos en la raíz y “Sin categoría” para los que carecen de ella. Nunca sumar padre e hijos en la misma distribución.

El detalle paginado muestra fecha efectiva y contable, comercio original, concepto, parte, total, destinatario, pagador, evento, cuota y origen. Abrir por ID con el editor existente. Atrás restaura filtros, posición y página. Tras editar, invalidar y recalcular desde la raíz, explicar si el gasto salió del filtro. Persistir en la ruta solo parámetros no sensibles e identificadores opacos. Evitar descripciones personales en URL y registros.

Retirar del inicio ingresos, diferencia de saldos, ahorro, inversiones y proyecciones. Conservar Ahorros y Eventos en Ajustes, cuotas en Movimientos y todas las rutas actuales. No cambiar el flujo de Compras ni disparar importaciones al consultar.

## 5. Arquitectura y contrato propuestos

**Servidor**. Crear un módulo de lectura en `server/src/analytics/` con selección de movimientos, expansión de partes, resolución de dimensiones, agregación y comparación como funciones separadas. Una misma selección alimentará resumen, ranking, serie y detalle. Reutilizar normalización, fechas, reglas de evento y validación de detalle. Mantener `expenseOverview` como referencia de conciliación inicialmente.

- Para imputación, filtrar en SQL por hogar, tipo, moneda e intervalo usando el índice de fecha. Traer detalles por JOIN, cargar cada documento necesario una vez e indexar líneas por ID. Evitar consultas por fila y descargar todo el histórico al navegador.
- Para consumo, combinar sin solapamiento los movimientos sin vínculo por fecha contable y los vinculados por fecha efectiva. Inicialmente leer documentos por lotes sin recortar por cierre de forma incorrecta. Medir antes de añadir una proyección indexada reconstruible de fechas bancarias. No inferir fechas de la nota.
- Usar una lectura consistente por respuesta. Agrupar por ID cuando exista y clave textual normalizada versionada en los demás casos. Mantener originales y separar valores ausentes de etiquetas literales. Enviar al cliente claves de grupo resueltas, sin repetir reglas de normalización.
- **API aditiva** bajo `/api/analytics/spending`. Proponer GET `/overview` para totales, cobertura y ranking completo, GET `/series` para calendario y cambios, GET `/items` para detalle por cursor. Ejemplo de consulta relativa:

```text
GET /api/analytics/spending/overview?from=2026-01&to=2026-03&currency=ARS&basis=booked&scope=all&groupBy=category
```

Validar meses, rango de 1 a 24 meses, enumeraciones, filtros e IDs por hogar con Zod. Permitir ventanas de referencia fuera del rango visible. Responder con filtros aplicados, revisión del conjunto, moneda, base, cobertura, importes en unidades menores, conteos, grupos, exclusiones y motivos de indicador ausente. Detalle de 50 movimientos ordenado por fecha e ID, agrupando partes coincidentes antes de paginar. Si cambia la revisión, reiniciar consulta. Sin sesión, 401. Filtro inválido, 400. Recurso ajeno, 404 sin datos.

**Web**. Extender tipos en `web/src/lib/api.ts`, aislar estado de filtros y dividir el nuevo inicio en controles, indicadores, ranking, serie y detalle. Reutilizar formatos es-AR, iconos y `useRefresh`. Cancelar respuestas obsoletas. Añadir `Cache-Control: no-store` y reglas Workbox `NetworkOnly` antes del comodín `NetworkFirst` en [vite.config.ts](../web/vite.config.ts), incluyendo lectura de movimientos usada por el editor. Sin conexión, comunicar indisponibilidad financiera y conservar Compras offline.

## 6. Migraciones y compatibilidad

Numeración tentativa, sujeta a comprobar la rama al implementar. La primera entrega de lectura funciona sobre **v9**. No modificar tablas financieras para acelerar informes.

| Paso | Cambio mínimo | Condición para activarlo |
|---|---|---|
| v9 · jerarquía | Exponer el `parent_id` existente como campo opcional en API, tipos y formularios. Validar padre raíz de gasto del mismo hogar, sin ciclos, autorreferencias ni tercer nivel. Proteger padres con hijos frente a borrado. | Inventariar relaciones existentes solo en copia. Mantener categorías planas y archivadas. Ninguna reasignación automática. Previsualizar el efecto histórico antes de cambiar un padre. |
| v10 · revisión | Nuevas tablas `expense_exclusion_events` y `expense_coverage`. Historial de marcar y deshacer por hogar, movimiento, motivo, usuario, fecha y vínculo opcional al resumen. Cobertura por hogar, mes, moneda, base, fuentes y revisión. | Sin decisiones iniciales. Validar que todos los vínculos pertenezcan al hogar. Invalidar excepciones obsoletas al editar un movimiento. No bloquear los flujos actuales de edición y borrado. |
| v11 · IPC | `price_indices` con clave serie, período y revisión, valor entero escalado, fuente, base y publicación. | Carga validada, idempotente y trazable. Una tabla vacía permite operar en nominal. |
| v12 · opcional | `merchant_aliases` por hogar y comercio de origen hacia comercio canónico. Índices adicionales solo con evidencia de consultas lentas. | Revisión explícita, sin ciclos, con deshacer y pruebas de interacción con la fusión existente. |

Añadir únicamente pasos al final de [MIGRATIONS](../server/src/db/migrate.ts), actualizar tipos y pruebas. En copia consistente v9 comparar esquema y contenido ordenado por clave de **todas** las tablas previas antes y después, más totales por hogar, moneda y mes, vínculos, reglas y JSON originales. Ejecutar `integrity_check`, `foreign_key_check`, repetir arranque y simular error para verificar rollback de cada paso. Probar también instalación vacía y rechazo de v3 ajena y versión futura.

**Retorno seguro**. Mantener el inicio anterior seleccionable mientras se valida el nuevo. Una vez migrado, desactivar la nueva interfaz con un binario compatible con el esquema alcanzado. Nunca arrancar 0.8.0 contra v10+, bajar `user_version` ni reemplazar una base real por DEV. Ante restauración, detener escrituras y reconciliar las posteriores al respaldo antes de decidir.

Cualquier despliegue futuro requiere autorización separada, lectura de `../Contabo-Privado/SEPARACION.md`, verificación de estado real y commit, backup consistente, ensayo en copia, reinicio exclusivo de Hormiga y comprobación de la otra aplicación. Mantener datos, documentos, secretos y respaldos fuera de Git.

## 7. Secuencia de implementación y aceptación

| Etapa | Entrega futura | Criterio para avanzar |
|---|---|---|
| 1 · Base de lectura | Pruebas de caracterización y selección común sobre v9. | Igualdad al centavo con `/expenses` en ambas monedas y bases antes de exclusiones. Explicar cualquier diferencia de agrupación por ID. Ninguna escritura al consultar. |
| 2 · Inicio nominal | Ranking, Pareto, filtros, detalle, edición y jerarquía opcional. | Todos los grupos llegan al movimiento y concilian. Atrás conserva contexto. Ahorros, Eventos, Tarjetas y Compras siguen accesibles. |
| 3 · Calidad | Revisión reversible de pagos y cobertura v10. | Un pago confirmado deja de sumar en todos los informes nuevos. Deshacer restaura el resultado. La diferencia frente al resumen anterior es trazable. |
| 4 · Historia | Series, cambios, promedio, IPC v11 y tendencia real. | Meses faltantes visibles. Nominal siempre disponible. Real reproducible por revisión. Ningún porcentaje con base o cobertura inválida. |
| 5 · Hábitos | Frecuencia, fijos y candidatos recurrentes. Alias opcionales tras evaluar dispersión. | Toda sugerencia muestra sus operaciones. Ninguna cuota se presenta como suscripción ni se crea gasto desde el análisis. |
| 6 · Validación | Ensayo de migración, regresión, rendimiento y PWA. | Evidencia en copia, móvil y escritorio. Sin pérdida de registros ni regresión en importación. Revisión independiente de la autorización de despliegue. |

Sincronizar versión de servidor, web y ambos lockfiles en cada cambio. Reservar 0.9.0 estable para la versión aceptada.

### Matriz de pruebas propuestas

| Caso sintético | Resultado verificable |
|---|---|
| Ticket de 10.000 centavos dividido 6.000 y 4.000 entre dos categorías, mismo comercio | Un movimiento global y comercial. Dos partes, cada una visible en su rama. Al abrir la primera se ven 6.000 de 10.000. |
| Cargos 60, 25 y 15 con reintegro de 10 en el primer grupo | Neto 90, positivos 100, devolución 10. Pareto alcanza 85 % con dos grupos. Solo reintegros deja el Pareto sin base. |
| Cuota facturada de 100, pago de 100, dos cuotas futuras y reintento del resumen | Imputado 100, consumo sin cuotas 0, previsión separada. Repetir con pago manual ambiguo y verificar confirmación y deshacer. |
| Línea de 100 repartida 70 y 30, ambos vinculados, después solo uno en otra prueba | Dos movimientos por 100 y una línea bancaria en la primera. Solo la asignación vinculada en la segunda. Cobrar al adicional no altera el gasto. |
| Compra de diciembre con cierre en enero, cargo, reintegro, liquidación parcial y percepción | Comprobar mes y signo por tipo, ambos ejes de fecha, OCR y texto, reimportación, rollback por duplicado y protección de originales. |
| ARS 100 con IPC 100 frente a ARS 120 con IPC 120 y USD 5 aparte | +20 % nominal ARS y 0 % real en pesos del segundo mes. USD permanece en 5. Sin segundo índice, variación real ausente. |
| Tres meses con 90, cero confirmado y 60 | Media 50. Si el segundo mes carece de cobertura, media ausente. Probar febrero bisiesto, año anterior, mes abierto y grupo desaparecido. |
| Homónimos, texto con tildes, categoría archivada, hijo sin padre válido y eventos | IDs distintos no se fusionan. Las claves textuales siguen la política común. No se pierde importe por datos huérfanos. Habitual más extraordinario concilia con total. |
| Tres cargos mensuales, tres cuotas y un fijo | Un candidato, ninguna suscripción por cuotas y un fijo identificado. Una consulta repetida no genera filas. |
| Dos hogares, sesión vencida, cambio rápido de moneda, 51 movimientos y edición | Sin acceso cruzado ni caché de otra sesión, última respuesta vigente, dos páginas sin duplicados y subtotales actualizados. |

**Verificación técnica**. Ampliar `expenses.test.ts`, `statements.test.ts`, `installments.test.ts`, `category-trends.test.ts`, `events.test.ts`, `recurring.test.ts` y pruebas de transacciones. Usar el harness temporal, fechas fijas y datos sintéticos. Añadir pruebas web de filtros, accesibilidad, formato y navegación. Las cuatro actuales cubren Compras y VEA. Verificar instalación PWA bajo `/hormiga/`, actualización desde cliente anterior y navegación sin red.

Medir con 24 meses sintéticos y 50.000 movimientos, mezclando desgloses y tarjetas. Registrar hardware, tamaño de respuesta, cantidad de consultas, plan SQL y p95 de 30 ejecuciones. Objetivo inicial a validar en entorno local comparable: p95 inferior a 500 ms para resumen mensual y 2 s para serie completa, sin una consulta por movimiento. Revisar impacto en el resto de la API antes de añadir índices o materializar datos.

En cada etapa ejecutar `npm run typecheck`, `npm test` y `npm run build` en server, y `npm test` y `npm run build` en web con `APP_BASE=hormiga`. La línea base local de esta revisión fue de 148 pruebas de servidor y 4 de web aprobadas, typecheck y ambas compilaciones correctas. Los casos y objetivos nuevos quedan pendientes de implementación.

## 8. Decisiones para revisión

Recomiendo aprobar primero las etapas 1 y 2. Permiten comprobar con movimientos conocidos si el ranking responde la pregunta inicial antes de incorporar tablas nuevas. Las decisiones con mayor impacto en la lectura son usar imputación y gasto total como vista inicial, calcular concentración sobre positivos, aplicar la jerarquía vigente al historial y exigir cobertura confirmada para variaciones automáticas. Todas quedan abiertas a revisión.
