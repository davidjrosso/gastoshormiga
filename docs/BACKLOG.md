# Hormiga · 0.9.0-beta.2 · SQLite v16

Prioridad actual · comprobar el uso real con un hogar de prueba. Mantener el foco en el piloto. La [ampliación](HORMIGA_IA.md) tiene prioridad sobre el [plan original](PLAN_V0.9.md).

## Disponible

- Captura manual, texto, favoritos, borradores locales, reintento y coordinación entre pestañas. Gastos por moneda, categoría, subcategoría, comercio, concepto y destinatario. Evidencia paginada y navegación al movimiento.
- Consultas de períodos, controles de cobertura, asistente simulado, propuestas sin escritura automática, informe diario con recuperación y recordatorios internos.
- PDF, OCR y [JSON de tarjeta](IMPORTACION_IA.md), conciliación en ambos órdenes y pagos excluidos del gasto. Revisión explícita para compras iguales.
- API sin almacenamiento en caché, limpieza limitada a las rutas propias y conservación de pendientes locales.
- Fijos con fecha e importe pagados, confirmación por período, detección de duplicados y vinculación. Vista diferenciada de resultado, consumo con tarjeta, transferencias para saldar deuda, disponibilidad y compromisos.
- Piloto local con HTTPS, código de alta, sesiones, nuevas cuentas y tarjetas, copia automática y restauración aislada. [Propuesta para VPS](VPS_PILOTO.md) preparada con Nginx, servicio y temporizador independientes. No instalada.

## Antes del uso real

1. Obtener aprobación explícita antes de modificar el VPS. Confirmar dominio, recursos, aislamiento, TLS y acceso protegido. Instalar solo el release aprobado y empezar con una base vacía.
2. Comprobar respaldo automático, estado del temporizador, restauración con reinicio de sesión y recuperación de importes. Acordar retención, alarmas y destino cifrado separado del VPS. Evitar pérdidas por falta de espacio.
3. Completar la [lista Android](ANDROID.md) incluyendo cachés antiguas, borradores, dos sesiones, red inestable, PWA y tiempo de carga. Si se cambia de dominio, conciliar los pendientes desde el origen anterior.
4. Revisar cargos divididos, diferencias de fecha, fijos modificados y pagos en moneda distinta. El disponible refleja registros locales y no certifica el saldo bancario ni el saldo total de deuda.

## Después del piloto

El siguiente hito será el [proveedor real de IA](PROVEEDOR_IA.md), con consentimiento, presupuesto y límites de consumo acordados antes de activarlo. El motor contable sigue siendo determinista. Quedan para revisión posterior el ajuste por IPC, destinatarios homónimos y el desempeño bajo concurrencia.

## Pruebas

177 de servidor y 9 de web aprobadas, typechecks, compilaciones y ensayo adicional HTTPS y recuperación. Detalle y restricciones en [ENTREGA-IA.md](../ENTREGA-IA.md).
