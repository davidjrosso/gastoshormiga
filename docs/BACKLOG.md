# Hormiga · 0.9.0-beta.5 · SQLite v16

Prioridad actual · comprobar el uso real con un hogar de prueba. Mantener el foco en el piloto. La [ampliación](HORMIGA_IA.md) tiene prioridad sobre el [plan original](PLAN_V0.9.md).

## Disponible

- Ícono de Hormiga con el símbolo de pesos en ingreso, navegador, PWA y acceso Nuevo gasto. Variante adaptable para Android.

- Carga móvil con cuenta predeterminada, apertura configurable y acceso Nuevo gasto. Fechas DD/MM/AA. Preferencias por dispositivo, usuario y hogar.

- Captura manual, texto, favoritos, borradores locales, reintento y coordinación entre pestañas. Gastos por moneda, categoría, subcategoría, comercio, concepto y destinatario. Evidencia paginada y navegación al movimiento.
- Consultas de períodos, controles de cobertura, asistente simulado, propuestas sin escritura automática, informe diario con recuperación y recordatorios internos.
- PDF, OCR y [JSON de tarjeta](IMPORTACION_IA.md), conciliación en ambos órdenes y pagos excluidos del gasto. Revisión explícita para compras iguales.
- API sin almacenamiento en caché, limpieza limitada a las rutas propias y conservación de pendientes locales.
- Fijos con fecha e importe pagados, confirmación por período, detección de duplicados y vinculación. Vista diferenciada de resultado, consumo con tarjeta, transferencias para saldar deuda, disponibilidad y compromisos.
- Piloto local con HTTPS, código de alta, sesiones, nuevas cuentas y tarjetas, copia automática y restauración aislada. [Piloto VPS](VPS_PILOTO.md) activo con HTTPS, base nueva, servicio propio, copias cada seis horas y recuperación verificada con datos ficticios.
- Saldo inicial editable sin generar ingresos. El pago fijo acompaña las correcciones del movimiento y requiere confirmar la reapertura al eliminarlo.

## Antes del uso real

1. Primer respaldo programado verificado el 29/12/26. Vigilar espacio, antigüedad de copias y renovación TLS.
2. Acordar retención, alarmas y destino cifrado separado del VPS.
3. Completar la [lista Android](ANDROID.md) incluyendo cachés antiguas, borradores, dos sesiones, red inestable, PWA y tiempo de carga. Si se cambia de dominio, conciliar los pendientes desde el origen anterior.
4. Revisar cargos divididos, diferencias de fecha, fijos modificados y pagos en moneda distinta. El disponible refleja registros locales y no certifica el saldo bancario ni el saldo total de deuda.

## Después del piloto

El siguiente hito será el [proveedor real de IA](PROVEEDOR_IA.md), con consentimiento, presupuesto y límites de consumo acordados antes de activarlo. El motor contable sigue siendo determinista. Quedan para revisión posterior el ajuste por IPC, destinatarios homónimos y el desempeño bajo concurrencia.

## Pruebas

180 de servidor y 13 de web aprobadas, typechecks, compilaciones y ensayo adicional HTTPS y recuperación. Detalle y restricciones en [ENTREGA-IA.md](../ENTREGA-IA.md).
