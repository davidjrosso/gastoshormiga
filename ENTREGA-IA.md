# Hormiga 0.9.0-beta.2 · Auditoría del piloto

Rama docs/plan-v0.9. Comparar desde 6f34d6a hasta la punta publicada. SQLite v16. Sin conexión al VPS, despliegue, merge, alta de proveedores ni activación de servicios pagos.

## Revisión operativa

- [Propuesta VPS y recuperación](docs/VPS_PILOTO.md) · Requiere autorización antes de operar el servidor.
- [Instalación privada local](docs/PILOTO.md) · Usar perfiles aislados y respaldar antes de actualizar.
- [Pruebas Android físico](docs/ANDROID.md) · Pendientes.
- [Backlog vigente](docs/BACKLOG.md) y [diseño del proveedor futuro](docs/PROVEEDOR_IA.md).

## Cambios a verificar

1. El worker de producción usa NetworkOnly para la API. El cliente y el servidor desactivan la caché HTTP. Al activar, purge-api-v2.js elimina solicitudes de API del origen y alcance registrados, sin borrar otras rutas, localStorage ni IndexedDB. El perfil y los catálogos reducidos para carga local, los borradores, la cola y los favoritos siguen disponibles. La limpieza se ejecuta cuando el dispositivo recibe la actualización en el mismo origen. No limpiar los datos del sitio para forzarla.
2. La migración agrega fixed_payments con una fila por hogar, regla y período, importe y fecha previstos y pagados y referencia única al movimiento. Para movimientos anteriores se conserva la confirmación de fixed_confirmations. Los fijos de meses anteriores sin movimiento pueden ofrecerse según la regla activa actual y su fecha de creación. Verificar la previsión antes de confirmar porque no se reconstruyen versiones históricas de la regla.
3. El pago real puede caer en otro mes incluso antes del vencimiento. Se rechazan fecha futura e importe inválido. Vincular mantiene la imputación y descripción originales. Se compara la misma cuenta y moneda, importe exacto y diferencia de hasta tres días, o la compra o cierre en tarjeta. Un candidato ya vinculado o con pagador incompatible no se reutiliza. Hay confirmación explícita para registrar dos gastos reales.
4. El resultado resta a los ingresos los gastos netos imputados incluyendo consumos con tarjeta una vez. Los pagos de deuda se registran como transferencias hacia la tarjeta. La disponibilidad usa solo efectivo y bancos activos, saldos iniciales y movimientos acumulados hasta el corte por moneda. Los pagos que figuran en el documento bancario no generan por sí solos una transferencia de caja. Cargar esa transferencia para reflejar la salida real. Las previsiones y cuotas proyectadas se muestran aparte.
5. La copia se valida antes de pasar de .partial a .backup. El arranque copia antes de migrar. Recuperar en un perfil nuevo invalida las sesiones de la copia. La plantilla de temporizador del VPS está en Git, sin instalar.

## Verificación local

Node 22.23.2 y APP_BASE=hormiga. Pasaron los typechecks de servidor y web, 177 pruebas del servidor, 9 de web y ambos builds incluida la PWA. La prueba de rendimiento usó 20.000 movimientos sintéticos. El ensayo adicional npm run test:private comprobó el worker compilado, HTTPS, rechazo sin sesión, registro y categorías, cuentas, importe real distinto del previsto, reintento, copia automática inicial, respaldo en caliente, rechazo de copia vacía, restauración, login y modo proxy local con origen restringido.

Para repetir, ejecutar server npm run typecheck, npm test y npm run build. Luego web npm test y npm run build. Finalmente server npm run test:private con OpenSSL y ambos puertos de prueba libres. No se ejecutaron Nginx ni systemd en Linux. El ensayo de proxy local no valida el host virtual, DNS ni el certificado del VPS.

## Límites del corte

Antes de usar datos reales, validar Android, protección del acceso, temporizador y una restauración en la infraestructura autorizada. Definir almacenamiento independiente y retención. Los comprobantes de pago no corrigen automáticamente gastos de deuda clasificados manualmente de forma incorrecta. No enviar movimientos a terceros. Mantener la IA simulada hasta acordar privacidad, presupuesto y autorización.
