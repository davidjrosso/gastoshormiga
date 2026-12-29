# Hormiga · 0.9.0-beta.1 · SQLite v15

Base de revisión 0bb8284. La [ampliación](HORMIGA_IA.md) tiene prioridad sobre el [plan original](PLAN_V0.9.md). El detalle operativo está en [PILOTO.md](PILOTO.md).

## Disponible

- Captura manual, rápida por texto, favoritos y borradores locales. Confirmación explícita, reintento del cuerpo congelado, comprobante por operación, sesión y coordinación de editores con Web Locks.
- Análisis de categorías, subcategorías, comercios, conceptos, pagadores y destinatarios. Detalle hasta el movimiento. Día, semana, mes, trimestre, semestre y fechas ISO. Consultas por nombre exacto mensuales. Comparaciones nominales de igual duración con controles de cobertura. Frecuencia, evolución, recurrencia y atípicos con evidencia paginada.
- Informes diarios optativos, cursor persistente, recuperación acotada por día y acumulado hasta la fecha del informe. Avisos internos configurables. Propuestas de carga sin autorización de escritura para la IA.
- Análisis por moneda con ingresos registrados, gasto efectivo, fijos previstos, movimientos futuros y cuotas del próximo mes respecto de hoy. Las previsiones no se suman al neto. Confirmación individual de fijos vencidos. La apertura de la aplicación no genera compras. Movimientos identifica registros previstos.
- PDF, OCR y JSON de tarjeta, revisión de totales y titulares, pagos separados y coincidencias en ambos órdenes de carga. Conservar dos compras reales exige una decisión explícita. Los importes parciales o repartidos que no coinciden exactamente requieren revisión manual.
- Registro y hogar inicial en una transacción. Categorías de ingreso y gasto, efectivo, banco, tarjeta ARS y ahorro USD. Más → Cuentas y tarjetas permite agregar cuentas y tarjetas. El piloto tiene almacenamiento independiente, HTTPS, código de registro, respaldo en caliente y restauración a otro perfil.
- Proveedor simulado activo. [Configuración propuesta](PROVEEDOR_IA.md) para consumo, privacidad y costos de un futuro adaptador real. Sin llamadas pagas.

## Antes de ampliar el piloto

1. Android físico · validar conexión por Wi-Fi privada con CA verificada, instalación PWA, suspensión, dictado, teclado decimal, navegación y confirmación de favoritos. Medir diez repeticiones y reportar mediana y peor tiempo frente al objetivo de cinco segundos.
2. Estabilidad · dos dispositivos, cortes reales durante la confirmación, cambios de sesión, cliente anterior y navegadores sin Web Locks. Probar importaciones por archivo y conciliación táctil, tanto vincular como conservar dos compras.
3. Exactitud · ensayar histórico solo sobre copia autorizada. Revisar fijos antiguos sin constancia, reglas cambiadas, cargos divididos, cuotas sin identificación, compras del mismo importe y destinatarios homónimos. Una previsión sin pago confirmado no equivale a una deuda certificada.
4. Rendimiento · medir varios hogares consultando a la vez, muchos comercios y desgloses. Se limita la evidencia enviada. El cálculo aún recorre el período completo y el ranking agregado no está paginado.
5. Evolución · identidad estable de destinatarios, IPC en comparaciones del asistente, mayor cobertura de lenguaje natural y comparación por fuentes verificadas. Notificaciones externas y proveedor real requieren consentimiento y presupuesto explícitos. No hay autorización de producción.

## Validación del corte

174 pruebas de servidor y 8 de web aprobadas. Typecheck y builds completos. Ensayo HTTPS local con respaldo y restauración aprobados. La prueba de volumen comprueba conteo, total, límite de respuesta y ausencia de solapamiento en tres páginas de una muestra de 20.000 movimientos. Detalle en [ENTREGA-IA.md](../ENTREGA-IA.md).
