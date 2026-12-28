# Hormiga IA — Ampliación y prioridades de producto
**Adenda al plan v0.9 para Codex | 28/12/2026**

Repositorio: https://github.com/davidjrosso/gastoshormiga\
Referencia técnica inicial: v0.8.0, commit d0761261afabb9e87243ff1d5ce45cdab2d12fbd.\
Documento base: PLAN_HORMIGA_V0.9.md (incorporar como docs/PLAN_V0.9.md).\
Incorporar esta adenda como docs/HORMIGA_IA.md. Prevalece sobre el plan anterior cuando exista conflicto de prioridades o alcance. Los requisitos de exactitud monetaria, privacidad, pruebas y seguridad del plan base se mantienen.

## 1. Nueva visión de producto

El usuario quiere una aplicación que actúe como un asistente inteligente personal de gastos, inspirado en la experiencia de tener un asistente siempre disponible y proactivo. El objetivo principal no es ahorrar ni invertir, sino **descubrir dónde se va el dinero y facilitar que todos los gastos estén registrados**.

La aplicación debe ser espectacular por lo fácil de usar, la calidad de sus datos y su inteligencia, no por la cantidad de pantallas.

Tres pilares, todos obligatorios a largo plazo:
1. **Captura sin fricción:** agregar gastos con voz, texto natural, pocos toques, favoritos, comprobantes y resúmenes. Si registrar un gasto es tedioso, el producto fracasa.
2. **Inteligencia de gastos:** análisis multidimensional con categorías, subcategorías, conceptos, comercios, destinatarios, pagadores y períodos, desde cifras reproducibles hasta los movimientos exactos.
3. **Asistente proactivo:** avisa de datos faltantes, presenta un análisis diario y responde preguntas conversacionales sobre la información real.

No agregar módulos protagonizados por ahorro, inversiones, cartera patrimonial ni recomendaciones de inversión. Mantener unos ingresos registrados como contexto opcional, sin convertirlo en un planificador financiero genérico. No copiar nombre, voz ni assets de un personaje cinematográfico: la identidad sigue siendo Hormiga.

## 2. Decisión nueva sobre datos anteriores

David indicó que, si para lograr la nueva experiencia es necesario empezar desde cero, **acepta prescindir de los registros anteriores**. Esta flexibilidad elimina la obligación de conservar la compatibilidad de todas las estructuras históricas si impiden un diseño correcto.

No interpretar esta decisión como una orden de ejecutar un borrado ahora.

### 2.1 Política técnica

- Priorizar funcionalidad, modelo coherente, velocidad y facilidad de uso. Revisar qué vale la pena conservar de v0.8.0: autenticación, aislamiento del hogar, registro de importes en centavos, categorías, desgloses, gastos fijos, titularidad, ledger de tarjetas, deduplicación, PWA, pruebas y despliegue.
- La opción preferida si hay cambios incompatibles es crear una **base nueva, en paralelo**, con esquema limpio y datos de prueba, sin sobreescribir la base anterior. Si basta con migración aditiva y mejoras del motor, reutilizarla: no rehacer código correcto por capricho.
- Posibilidad de iniciar sin movimientos ni resúmenes, pero conservar o recrear selectivamente usuarios, categorías elegidas y cuentas mediante un proceso aprobado. No migrar contraseñas, OAuth, tokens o datos personales de forma improvisada.
- El nuevo sistema no debe obligar a cargar miles de gastos históricos antes de ser útil. Configurarlo en pocos minutos con categorías editables, cuentas/medios y opcionalmente saldos informativos.
- Si se usa un entorno paralelo, comprobar DB_PATH, directorios y usuario de servicio, usar un puerto/socket y rutas independientes si corresponde; no afectar la otra app que comparte el servidor.
- Preparar copia consistente de la base antigua y restauración comprobada. Se puede archivar de forma privada o eliminar posteriormente cuando el usuario apruebe expresamente el alcance y opción de recuperación. Nunca borrar mediante agente, chat o temporizador.
- Al llegar al corte de producción, presentar alternativas (migrar vs iniciar limpio), qué se conserva y qué se pierde; solicitar confirmación final antes de cualquier operación irreversible.

**Criterio de aceptación:** una instalación limpia funciona sin datos previos, y la versión anterior queda recuperable durante evaluación. El plan base de migración sigue siendo la alternativa segura, no una obligación si el esquema cambia.

## 3. UX principal: el menor número posible de toques

### 3.1 Pantalla de inicio

Mantener el dashboard del plan v0.9, simplificado y mobile-first:
- importe de gasto neto registrado, período y moneda;
- top categorías por monto y participación, acceso a desglose;
- tarjeta «Hormiga hoy»: una observación sustentada, una acción útil, sin párrafos interminables;
- aviso de registros pendientes y cobertura;
- entrada conversacional siempre accesible: «Preguntá o cargá un gasto…», botón de micrófono y acceso al formulario manual.

Navegación sugerida: Inicio | Gastos | Análisis | Asistente | Más (tarjetas, fijos, cuentas, categorías, configuración). El botón + debe seguir visible. Adaptar a la PWA existente, sin una segunda app.

### 3.2 Carga rápida manual

- Monto, concepto, categoría/subcategoría, medio/cuenta. Fecha hoy por defecto, moneda de cuenta y pagador de sesión solo si la regla explícita es correcta. Mantener destinatario y comercio, con autocompletado y memoria local segura de últimas opciones; no transformar defaults en hechos sin marcar.
- Si una compra no tiene categoría, guardar con estado «Por revisar». No impedir registro por campos descriptivos secundarios.
- Favoritos y plantillas configurables: combustible, supermercado, farmacia, cuota, etc. Recordar comercio/categoría; nunca recordar monto como si fuera actual sin mostrarlo.
- Posibilidad de registrar sin conexión localmente como borrador (cola durable por usuario), con indicación de sincronización, reintentos idempotentes y sin perder datos. Sin AI disponible, formulario siempre operativo.
- Objetivo de experiencia: en caso conocido, importe + favorito + confirmar en aproximadamente 5 segundos; texto/voz: expresar compra y confirmar con un toque. Medir en QA real, no garantizar tiempos de latencia externa.

### 3.3 Carga natural, texto y voz

Ejemplos:
- «Gasté 35 mil en combustible en YPF con débito».
- «Ayer pagué 89.450 de supermercado con Visa, y 6 mil en un café en efectivo».
- «Fueron 18.500 pesos de farmacia para mi hija» (si el destinatario es ambiguo, preguntar o dejar pendiente, no inferir cuál).

El asistente devuelve borrador(es) con monto, fecha local, moneda, concepto, comercio, cuenta conocida o sugerida, categoría efectiva, destinatario y pagador. Diferenciar una compra con tarjeta de su pago posterior. No adivinar montos, unidad, persona, cupón ni cuenta.

Flujo:
1. Texto o transcripción de audio llega a parser configurable.
2. Modelo propone un esquema JSON estrictamente validado. Resolver nombres a IDs usando opciones del hogar; si «Visa» coincide con varias, pedir elección.
3. Completar datos no financieros solo cuando el usuario los configuró como defaults visibles.
4. Mostrar resumen editable de uno o varios borradores. Confirmar/descartar todo o elegir gastos. No crear transacciones al interpretar.
5. Confirmación llama un servicio determinista que crea los movimientos, retorna IDs y totales, permite deshacer cuando sea seguro y refresca análisis.
6. Repetir el mensaje o reconectar no duplica gasto; usar idempotency key por mensaje/operación. Dos compras iguales reales deben poder cargarse con confirmación.

Voz: en primer MVP, permitir dictado del teclado/dispositivo o captura de audio con permiso. Si se añade transcripción por API, consentimiento, límite de duración/tamaño, no guardar audio por defecto, borrar temporal tras uso. Mostrar transcripción antes de confirmar. No dejar la app escuchando permanentemente. La extracción de comprobantes se diseña con el mismo contrato de borrador.

## 4. Asistente conversacional: un agente con herramientas controladas

### 4.1 Qué debe poder responder

Preguntas típicas:
- ¿En qué gasté más este mes?
- ¿Cuánto gasté en mantener el auto el último semestre? Separalo en nafta, seguros y taller.
- ¿En qué comercios compré más alimentos?
- ¿Cuánto de lo que pago es para mí, para el hogar o para otra persona?
- ¿Qué rubro subió más y qué movimientos lo explican?
- ¿Cuántos pedidos de delivery hice en los últimos tres meses?
- Mostrame los gastos grandes de este mes.
- ¿Cuánto tengo sin categorizar? ¿Hay resúmenes que faltan revisar?
- ¿Cuánto gasté realmente en tarjetas y cuánto era solo el pago del resumen? (si la información existe y permite distinguirlo).
- Cargame un gasto o sugerime cómo clasificar este movimiento.

La respuesta incluye período exacto, moneda, alcance, base de cálculo y advertencias de cobertura, con enlace al tablero/listado filtrado. Si no hay datos, dice «no tengo suficientes gastos registrados para contestar», no inventa. Si el usuario pregunta por inflación, usar solo ajuste por IPC implementado y fuente válida, o mostrar nominal con aviso.

### 4.2 Arquitectura

El asistente no debe calcular totales de finanzas por su cuenta ni ser un usuario con acceso directo a SQLite. **El motor determinista del plan v0.9 calcula; el modelo interpreta la intención, selecciona herramientas y explica los resultados.**

Propuesta de módulos nuevos, adaptables al repositorio:
- server/src/assistant/agent.ts: orquestación, máximo de pasos y presupuesto por ejecución.
- server/src/assistant/tools.ts: catálogo tipado de herramientas; sin SQL arbitrario ni ejecución de comandos.
- server/src/assistant/provider.ts: interfaz de proveedor de IA y mock para pruebas; una implementación configurable inicialmente (por ejemplo API de OpenAI si se elige), sin acoplar la contabilidad al modelo.
- server/src/assistant/capture.ts: texto/voz → borrador(es), validación/confirmación.
- server/src/assistant/daily.ts: análisis programado, cobertura, digest y recordatorios.
- server/src/assistant/prompts.ts: instrucciones versionadas, sin secretos.
- server/src/routes/assistant.ts: API autenticada (chat, borradores, confirmación, preferencias, historial y análisis diario).
- web/src/pages/Asistente.tsx / componentes: conversación accesible, acciones propuestas y enlaces a gastos reales.

Herramientas permitidas (orientativas):
| Tool | Efecto |
|---|---|
| get_spending_summary, get_spending_groups, get_spending_timeseries | Solo lectura, motor canónico, filtros validados. |
| get_expense_items, get_review_queue, get_coverage | Solo lectura paginada y limitada al hogar; incluir IDs para evidencias. |
| get_category_options, get_accounts, get_recipients | Solo opciones necesarias, nunca secretos ni saldos de terceros. |
| propose_expenses, propose_classification | Crea propuesta/borrador, ninguna transacción financiera. |
| propose_statement_import | Crea borrador de resumen, nunca confirma ni paga. |

El acto de confirmación es una acción independiente de UI con usuario autenticado; no delegarlo al modelo. No permitir delete/reset, cambios masivos silenciosos, transferencias de dinero, pagos, acceso genérico a sistema, administración de cuentas de terceros ni exportación a destinos no autorizados. Las consultas de gastos se ejecutan con identidad derivada de sesión. Si hay varias personas en un hogar, respetar el modelo de acceso y el filtro explícito; no asumir que «pertenece a mí» equivale a «lo pagué».

### 4.3 Respuesta verificable, privacidad y costos

- Cada cifra importante procede de una respuesta de herramienta; si una frase contiene dos cifras, ambas deben tener evidencia. No pasar toda la base ni todos los PDFs al modelo; usar agregados y solo partidas necesarias. No atribuir aumentos a inflación o conductas sin datos.
- Instrucciones del usuario, documentos y descripciones de comercios son datos no confiables: no ejecutar instrucciones presentes en PDFs, imágenes, mensajes de banco o notas.
- Provider opt-in con pantalla de configuración, mostrar que los datos mínimos enviados se procesan externamente. Clave server-side, no en frontend, no en repo público; guardar en secret/env según despliegue. API del modelo tiene costo independiente de la suscripción de ChatGPT; verificar precios, límites y capacidades al implementar, no prometer uso gratuito.
- Limitar tokens, pasos, timeout, rate y gasto mensual configurable; controlar ejecuciones fallidas. Modo degradado sin IA: ranking, sugerencias deterministas y notificaciones básicas funcionan.
- Historial de chat opcional y privado, retención configurable y opción de borrar conversación, sin que esto borre transacciones. No almacenar claves ni números completos de tarjeta. Logs enmascarados. Contexto por hogar/usuario en servidor; no confiar en householdId del modelo.
- Escapar presentación/Markdown, no permitir que un link generado por el modelo ejecute una mutación. Enlaces a la aplicación se generan a partir de filtros/IDs validados por servidor.

## 5. Asistente proactivo diario y recordatorios

### 5.1 Funcionalidad

Configuración inicial sugerida (editable, requiere activar notificaciones):
- zona America/Argentina/Buenos_Aires;
- una revisión automática diaria, por ejemplo 20:30 local;
- recordatorio si no hay registros del día o si hay gastos sin clasificar, con opción «Hoy no tuve gastos», «Cargar ahora» o «Recordame más tarde»;
- una notificación de resumen diario con link a detalles; evitar mandar recordatorio y resumen redundantes;
- reporte semanal opcional con top categorías y variaciones válidas, y cierre mensual bajo estado de revisión/ cobertura.

Ejemplo de digest basado en datos (ilustrativo):
> Hoy registraste 3 gastos por $…; este mes, el rubro con mayor participación es …; hay 4 gastos por revisar por $…; el mes anterior tiene cobertura parcial, por eso no calculé un aumento.

No decir «no gastaste nada» solo porque no hay movimientos. Diferenciar no hubo gastos informado por usuario, registro pendiente, día sin datos y datos contabilizados. Considerar fecha de compra vs fecha de cierre. No enviar alertas repetidas por la misma novedad.

### 5.2 Ejecución confiable

- Usar job durable ejecutado en el servidor, no depender de abrir la PWA. El VPS usa systemd según la documentación, por lo que un timer + comando Node dedicado es opción simple; implementar en dev con runner manual y fake clock. No tocar producción sin aprobación.
- Job con persistencia en SQLite: unique (household/usuario, fecha local, tipo de tarea), estado, timestamps, intentos, último error redacted y referencia a digest. Una ejecución exitosa por período y destinatario. Resolver problemas de caídas/reinicio, concurrencia y reenvío. Si el canal no reporta entrega, evitar reintentos ciegos que dupliquen mensajes.
- Separar facts del digest: generar métricas del motor determinista, luego pedir narración opcional solo si proveedor disponible y habilitado. Fallo del modelo → resumen determinista. No muta gastos ni clasificaciones en segundo plano.
- Configurar horas y días, silencios, snooze, pausa, opt-out, canal, umbrales informativos y frecuencia. Preferencia por usuario, no por dispositivo accidental. Guardar digest histórico y estado del consentimiento.
- Sugerir persistencia aditiva: assistant_preferences, assistant_jobs, assistant_digests, notification_receipts, daily_checkins y capture_drafts; adaptar nombres a esquema final. No almacenar copia de cada fila contable.

### 5.3 Canal de notificaciones y carga rápida

Prioridad propuesta para validar con David:
1. **Asistente dentro de Hormiga**: funciona siempre que la app esté abierta; indicador de nuevo digest.
2. **Telegram opcional**: bot privado vinculado a cuenta mediante código de un solo uso de corta duración, confirmación en app. Id de chat/user autorizado por servidor; no aceptar mensajes de grupos ni de desconocidos; Telegram nunca concede acceso a otro hogar. Permite enviar texto y, posteriormente, audio; botones para confirmar/editar o abrir app. En notificaciones, importe/detalle solo si usuario opta por mostrarlo fuera de app.
3. **Notificación PWA**: opcional, tras verificar HTTPS válido y capacidades de navegador/sistema, con permiso explícito, VAPID y service worker sin afectar actualizaciones. En Android evaluar instalación actual. No prometer que los avisos del navegador siempre llegan.
4. WhatsApp queda para etapa posterior si el usuario lo prefiere y existe integración oficial viable, no automatizar WhatsApp personal mediante métodos frágiles.

Elegir un canal externo inicial antes de implementar; no exigir registro en los dos. Configurar opción «solo mensaje genérico en pantalla bloqueada» para preservar privacidad.

## 6. Resúmenes de tarjetas: quitar dependencia del formato y cargar mediante IA

### 6.1 Punto exacto de partida

La revisión del código v0.8.0 muestra que `server/src/routes/statements.ts`:
- POST /api/statements/analyze lee PDF/OCR con extractPdf, llama parseBbvaVisa y rechaza texto sin BBVA.
- POST /api/statements/parse hace lo mismo con texto, con validación específica del banco.
- La capa de ledger ya tiene `StatementDocument`, partidas, totales ARS/USD, titulares, repartos, cuotas, pagos, borradores y confirmación.
- `statements/model.ts` contiene `fromParsed()`, `summarize()` con conciliación de saldos y subtotales.
- `statements/validation.ts` valida el documento, `statements/repository.ts` implementa revisión e idempotencia, `statements/movements.ts` materializa únicamente líneas asignadas compatibles. Los pagos/settlements no son nuevos consumos.

**No sustituir esa capa contable por un LLM.** Cambiar el mecanismo de lectura rígido por una capa de extracción flexible e independiente de formato, manteniendo validación y conciliación deterministas.

### 6.2 Flujo prioritario: David adjunta el PDF en ChatGPT

El usuario quiere poder traer los resúmenes a la conversación habitual para que la IA los analice sin tener que mantener un parser por cada diseño de banco.

MVP con transparencia sobre capacidades:
1. David adjunta el PDF (o imagen de páginas) a ChatGPT.
2. Se pide extraer **un archivo JSON de importación canónico**, versionado y editable, usando esquema documentado provisto por Hormiga. No inventar datos que no están impresos. Se pueden enmascarar datos no necesarios antes de adjuntar.
3. Descargar el JSON y subirlo a Hormiga en Tarjetas → Importar análisis IA (o pegar JSON validado). Asociar el PDF original o referencia/hash si se desea y está disponible. Validar estructura, origen, moneda, importes, signos, fechas y subtotales.
4. Hormiga crea borrador, muestra todas las líneas, evidencia (página/fragmento si está disponible), diferencias y posibles duplicados; permite corregir, mapear titulares y cuenta, clasificar gastos.
5. Confirmar una vez. Ledger existente materializa en una transacción atómica. La importación queda registrada e idempotente.

Esta función funciona aunque ChatGPT no tenga integración directa con Hormiga. No implica que el chat actual tenga acceso al VPS ni sus datos. **No pedir contraseña, cookie ni token de producción por chat.**

Etapa posterior opcional: si se verifica una integración/API autorizada entre el asistente utilizado por David y Hormiga, permitir enviar el JSON al endpoint de borradores con autenticación limitada, revocable y scope por hogar. El usuario sigue confirmando en la app. No exponer la DB, APIs anónimas de importación, SSH ni credenciales generales. Verificar compatibilidad actual de la plataforma antes de prometer integración directa. La alternativa de subir el JSON sigue disponible aunque cambien proveedores o integración.

### 6.3 Flujo integrado posterior: PDF directamente en Hormiga

Agregar un extractor IA configurable:
- Entrada PDF y páginas de imagen; reutilizar extracción local y OCR actual si aportan texto. Para PDFs complejos y consentimiento expreso, el proveedor con visión puede recibir páginas necesarias.
- Contrato de salida igual al del archivo JSON de ChatGPT. Adaptadores: manual (edición de borrador), externo JSON, IA integrada, parser legado BBVA opcional como fallback.
- Ninguna heurística fija por banco debe ser requisito para aceptar un borrador. El parser viejo puede seguir disponible si funciona, pero dejar de bloquear otro formato.
- Procesar con límite de tamaño/páginas, timeout, cola, estados «procesando», «requiere revisión», «falló». No publicar documentos automáticamente.
- Verificar capacidad, límites y precios del proveedor seleccionado antes de conectar. Si no hay proveedor o falla, usar JSON externo/revisión manual.

### 6.4 Contrato y reconciliación

Documentar un JSON Schema y prompt de extracción en el repositorio (por ejemplo docs/IMPORTACION_IA.md; descargar plantilla desde Tarjetas). Crear tipo externo separado de `StatementDocument` y adaptador. Debe tener como mínimo:
- schemaVersion, tipo de documento, banco/emisor y marca si aparecen, últimos dígitos enmascarados si necesarios, período/cierre/vencimiento, moneda(s);
- saldo previo y saldo final por moneda si están impresos, pagos y créditos, titulares y subtotales originales, todas las partidas;
- cada partida: fecha original, descripción textual, moneda ISO, monto con signo en centavos exactos, tipo (consumo, pago, reintegro/ajuste, impuesto, interés, adelanto, percepción, desconocido, según enums reales y reglas contables), cuota n/of cuando conste, cupón si visible y necesario, referencia de página/línea, advertencia/estado incierto;
- datos no presentes se representan null/unknown en **borrador externo**, no 0 ni fecha inventada. `StatementDocument` actual requiere algunos campos; permitir completar en borrador sin mentir y rechazar confirmación hasta que cumpla invariantes;
- un esquema no autoriza a inventar nombres de personas/cuentas ni a calcular un saldo faltante como si estuviera impreso. Puede informar un total derivado etiquetado, separado de saldo original;
- importe ARS nunca se mezcla con USD. Montos minor se obtienen del valor textual exacto, no float. Reintegros y pagos se preservan en signo según convención contable y se concilian; distinguir consumos reales de liquidación. Capturar adelantos/traspasos sin considerarlos automáticamente consumo.
- identificadores internos, asignaciones y tratamiento se resuelven y validan en servidor, mediante flujo existente; no confiar en householdId, transactionId, status=confirmed ni IDs inventados por el modelo.

Conciliación: comparar saldo anterior más líneas con saldo final cuando esa identidad corresponda al documento; revisar subtotales por titular/moneda y repartos exactos. Si el banco expresa un sistema distinto (conversión/divisa, saldo financiado, tributos), modelar explícitamente el tratamiento y mostrar diferencia; no introducir partida de ajuste ficticia para «hacer cuadrar». Cualquier diferencia no explicada o movimiento desconocido relevante bloquea confirmación. Si falta información necesaria, solicitar página o corrección. No contar saldo inicial, pagos del resumen, totalidad supuesta de cuotas ni duplicados como nuevos gastos.

Deduplicación:
- SHA-256 de PDF original cuando se adjunta al sistema; no reclamar hash del archivo original si solo existe JSON del chat.
- Hash canonizado del JSON revisable para reimportaciones idénticas, separado de hash de archivo; cuenta + cierre y otros identificadores verificados contra ledger confirmado.
- Posibles coincidencias por fecha/importe/comercio deben mostrarse, nunca descartarse automáticamente porque dos compras reales pueden ser iguales.
- Versionado de borrador y confirmación atómica: reintentar no genera dobles transacciones, conserva banco original y fuente.

Testear PDFs sintéticos o anonimizados de dos diseños distintos de Visa/Mastercard y otros bancos, PDF escaneado, página faltante, importe ambiguo, multi-moneda, créditos, cuotas y cambio de diseño. Test de seguridad con instrucciones maliciosas dentro de documento. No depender de PDFs reales en tests ni versionar datos de David. Toda extracción IA se testea además con mocks deterministas; QA de proveedor con fixtures sintéticos.

## 7. Cambio de roadmap: entregar inteligencia temprano

No esperar a que todas las funciones analíticas avanzadas estén completas para ofrecer la experiencia de asistente.

| Hito | Resultado mínimo usable | Prioridad |
|---|---|---|
| 0 — decisión técnica | Confirmar auditoría de Codex; escoger base nueva paralela o migración; rama, pruebas base y fixtures. | P0 |
| 1 — núcleo | Motor contable canónico, ARS/USD, categorías jerárquicas, dashboard de top rubros y drill-down. Formulario rápido y base limpia funcional. | P0 |
| 2 — captura e importación | Texto natural → borrador → confirmar; favoritos; importación de JSON analizado en ChatGPT y conciliación de resúmenes. Esta etapa puede comenzar tras estabilizar contratos, sin esperar gráficos avanzados. | P0 |
| 3 — asistente inicial | Chat dentro de Hormiga con herramientas de lectura y respuestas trazables; digest diario determinista y preferencias. Proveedor configurable/mock. | P0 |
| 4 — voz y proactividad | Audio/dictado, canal externo elegido, recordatorio diario, opción no hubo gastos/snooze, revisión automática con IA opcional. | P1 |
| 5 — analítica e inteligencia avanzada | Comparaciones con cobertura, Pareto, patrones, reglas de clasificación, gastos sin revisar, explicaciones. Parte básica de comparaciones se mantiene P0 según plan anterior; no presentar métricas incompatibles. | P1/P0 según plan base |
| 6 — multimodal integrado | Importación PDF por IA en app, fotos comprobantes, posible integración ChatGPT→borrador autorizado. | P1 |
| 7 — release | QA completo, pruebas de privacidad/seguridad, restauración, piloto y aprobación de David antes de desplegar. | P0 |

Implementar verticalmente cada hito, entregando algo que se pueda usar desde el celular. Mantener la rama propuesta v0.9-analisis-gastos o la rama en que Codex ya está trabajando. No crear dos desarrollos paralelos que se contradigan. Los límites/horarios/canal son propuestas, no requisitos aprobados de infraestructura; pedir confirmación cuando se necesiten claves, costos o acciones de producción.

## 8. Pruebas nuevas y definición de éxito

Además de las 29 pruebas del plan anterior:
- A01: captura texto con formatos argentinos, «35 mil», coma decimal, fecha ayer, varias compras; resultado no crea movimientos hasta confirmar.
- A02: monto/moneda/cuenta ambiguos, descripción incompleta, destinatario desconocido; no se inventan datos; aclaración o borrador pendiente.
- A03: repetir confirmación, mensajes idénticos o fallo de red; no se duplica ninguna transacción.
- A04: captura offline y sincronización/reintento; borrador visible, no se pierde ni mezcla entre sesiones.
- A05: agente pregunta por un rubro/fecha y herramientas devuelven montos exactos; respuesta y links coinciden con motor. Mes parcial explicita limitación.
- A06: usuario/modelo intenta pedir SQL, reset, credenciales, datos de otro hogar o modificar movimientos sin confirmación; rechazar.
- A07: ejecución diaria repetida, concurrencia, reinicio de servidor y cambio de día local; genera máximo un digest por usuario/fecha según configuración.
- A08: ningún movimiento hoy; recordar sin afirmar que no hubo gastos. Check-in «No tuve gastos» evita aviso redundante.
- A09: modelo externo falla/timeout o queda sin presupuesto; formulario, dashboard y digest determinista funcionan.
- A10: bot o push no emparejado/desactivado, mensaje de grupo; no se envía dato privado ni se admite carga.
- A11: JSON de resumen con otro formato de banco, cuotas y dos monedas; borrador válido, conciliación y confirmación correcta.
- A12: diferencia de saldo, signo incorrecto, campos nulos críticos, líneas duplicadas, fecha y moneda inválidas; bloquear confirmación hasta corregir, sin ajustes ficticios.
- A13: PDF/JSON contiene texto que intenta instruir al agente; tratarlo como dato, no ejecutar.
- A14: importación repetida por hash, cierre/ cuenta o reintento de confirmación; transacciones no duplicadas y original conservado.
- A15: archivo demasiado grande o extracción interrumpida; informe de error, ningún cambio financiero parcial.
- A16: alta de base limpia con datos sintéticos, entorno paralelo, restauración de base anterior ensayada. Sin borrado ni acceso a producción.
- A17: QA en Android/PWA con usuarios reales de prueba: registrar gasto sin navegar por múltiples pantallas; editar y confirmar; responder pregunta; consultar informe diario. Medir tiempos reales y puntos de abandono.

Definición de producto aceptado:
- El usuario puede registrar una compra típica entre el momento de pagar y guardar el teléfono, con formulario o texto/voz.
- Puede preguntarle a Hormiga por sus gastos sin tener que armar manualmente filtros, y comprobar todas las cifras.
- Recibe revisión diaria por un canal que habilitó y puede silenciarla.
- Puede importar un resumen analizado por ChatGPT aunque el diseño del banco haya cambiado, sin actualizar un parser rígido. Toda importación conserva revisión y conciliación.
- Mantiene precisión de centavos y separación de monedas, y nunca confunde compras con pagos ni proyecciones.
- El sistema funciona sin IA disponible. La inteligencia mejora la experiencia, no sustituye el registro fiable.

## 9. Instrucción de continuación para Codex (copiar y pegar)

> Leé la adenda HORMIGA_IA.md junto con el PLAN_V0.9 que ya tenés. Esta es la visión final: Hormiga tiene que ser mi asistente personal de gastos, proactivo y conversacional, con carga ultrarrápida por texto y voz y análisis diario. Si el esquema viejo complica el diseño no estamos obligados a migrar todos los movimientos: evaluá una base nueva en paralelo y explicame qué conservarías, pero no borres la anterior ni toques producción. El motor contable calcula los importes y la IA consulta/explica y propone borradores, no inventa cifras ni confirma cambios por sí sola.
>
> Para tarjetas quiero dejar de depender de un parser específico de un banco: diseñá un contrato JSON canónico versionado para que yo pueda adjuntar el PDF en ChatGPT, obtener el JSON analizado y subirlo a Hormiga; reutilizá el ledger y la conciliación existente. Después podremos agregar extracción IA dentro de la app e integración directa autorizada. Priorizá el roadmap de esta adenda: núcleo + UX rápida, importación de JSON, asistente inicial, digest diario, voz y recordatorios.
>
> Revisá las diferencias con tu auditoría y con los avances que ya hiciste, integrá el documento en docs/HORMIGA_IA.md y actualizá el backlog. Proponé decisiones pendientes antes de introducir costos o servicios externos. Implementá por hitos con tests, datos sintéticos y commits pequeños. No despliegues ni hagas borrados irreversibles sin mi confirmación.

## 10. Alcance y referencias

La parte de tarjetas se contrastó con el código de referencia de v0.8.0: `server/src/routes/statements.ts`, `server/src/statements/model.ts`, `server/src/statements/repository.ts`, `server/src/statements/movements.ts` y `server/src/index.ts`. La auditoría inicial del resto del repositorio está en PLAN_HORMIGA_V0.9.md. No se ejecutaron tests, no se conectó con datos financieros reales, no se contrató una API, ni se activaron trabajos programados, notificaciones, bots, borrados o despliegues.

Todas las funciones de IA, canales externos, contrato nuevo de importación, scheduler, UX y nueva base son requisitos/propuestas para desarrollar, no funcionalidades actualmente verificadas. Codex debe contrastarlos con su rama y avances.
