# Hormiga 0.9.0-beta.1 · Entrega para auditoría

Rama docs/plan-v0.9. Revisar el intervalo desde 0bb8284 hasta la punta publicada. SQLite v15. Producción y main quedan fuera de esta entrega. El piloto privado se inicializa vacío y se mantiene separado de cualquier instalación anterior.

- [Backlog y criterios vigentes](docs/BACKLOG.md)
- [Instalación HTTPS, respaldo, restauración y actualización](docs/PILOTO.md)
- [Diseño de IA externa desactivada](docs/PROVEEDOR_IA.md)
- [Importación JSON](docs/IMPORTACION_IA.md)

## Qué auditar

1. En server/src/db/migrate.ts, fixed_confirmations registra pagos explícitos. confirmed_transactions conserva operaciones confirmadas y effective_transactions limita la fecha a hoy en Argentina. La migración agrega objetos y conserva las filas originales. Un fijo que versiones anteriores generaron sin comprobante de confirmación queda previsto, incluso en meses anteriores. Un vínculo confirmado a una tarjeta acredita el gasto. Esto puede reducir los totales históricos efectivos hasta revisarlos. No aplicar sobre la base anterior.
2. Verificar en Análisis la vista sin filtros por imputación. El circuito Fijos → previsión → confirmar pago valida usuario, huella, fecha, importe y referencias dentro de una transacción. La ruta antigua de generación devuelve cero. Los fijos son previsiones del mes actual y futuros. Los períodos anteriores solo ofrecen revisión de los fijos materializados. Una regla omitida en un mes cerrado no se inventa retroactivamente. Si ya se registró por otra vía, revisar antes de confirmar.
3. En statements/movements.ts y statements/reverse.ts verificar ambas secuencias de carga. La detección usa hogar, cuenta, moneda, importe exacto y fecha de cierre o hasta tres días de la compra. Cuando llega primero la tarjeta, cancelar evita el alta y permite usar el registro importado. Registrar otra compra requiere aceptar la advertencia. No se sobrescriben los datos del consumo importado con el nuevo borrador.
4. En assistant/provider.ts comprobar mes, trimestre, semestre y variantes. En daily.ts y analytics/spending.ts verificar acumulados al día recuperado. El informe se reconstruye con los movimientos disponibles al reintentar y fecha de imputación hasta el corte. Los informes ya guardados se conservan.
5. En assistant/report.ts revisar que el límite global de 40 evidencias cubra categorías, referencias y señales. Los totales se calculan sobre toda la selección. Las páginas se recalculan en cada consulta, sin una instantánea entre solicitudes.
6. Revisar el aislamiento en private.ts, pilot-cert.ts y scripts/verify-private.mjs. El servidor privado requiere código de registro y sesión. Ninguna clave, archivo bancario ni base del piloto pertenece a Git.

## Reproducción

Node 22.23.2, APP_BASE=hormiga. En server ejecutar npm run typecheck, npm test y npm run build. En web ejecutar npm test y npm run build, que incluye tsc --noEmit. Tras compilar ambos proyectos, ejecutar npm run test:private desde server con OpenSSL y puerto 8443 disponible. Ver instrucciones en PILOTO.md.

## Continuidad

No activar proveedores externos, cargar datos reales, desplegar ni borrar históricos durante la auditoría. La especificación de [Hormiga IA](docs/HORMIGA_IA.md) tiene prioridad sobre el [diagnóstico inicial](docs/PLAN_V0.9.md). Usar el backlog para distinguir lo implementado de lo propuesto.

## Resultado del corte

Pasaron 174 pruebas de servidor, 8 de web, los controles de tipos y ambas compilaciones, incluida la PWA. También pasó test:private por HTTPS en loopback con verificación de certificado, rechazo sin credenciales, alta, cuentas iniciales y tarjeta adicional, confirmación de un fijo, rechazo del segundo intento, respaldo en caliente, restauración en otro perfil y login con recuperación del movimiento.

Carga sintética de 20.000 gastos en un mes, 500 páginas de 40 evidencias. En la última corrida local la primera, segunda y última página requirieron 713 ms en total dentro del motor. Primera respuesta de 5.141 bytes. No incluye red ni renderizado. Es una medición local, sin garantía de latencia para Android ni alta concurrencia.

Pendiente en esta beta la verificación visual de los cambios con el teléfono, el acceso HTTPS desde la LAN y las pruebas físicas del backlog. No se ha desplegado el servicio.
