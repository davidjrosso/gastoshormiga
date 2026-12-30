# Diseño del proveedor de IA · beta.4

La única implementación activa es simulated en [provider.ts](../server/src/assistant/provider.ts). Esta configuración propuesta es documentación. La beta no lee estas opciones ni contiene un cliente remoto. Activar un proveedor requiere aprobación expresa, revisar sus condiciones de tratamiento de datos y acordar el presupuesto.

## Valores de arranque propuestos

| Opción | Inicial | Control |
|---|---|---|
| provider | simulated | Lista cerrada en servidor, sin URL elegible por el cliente |
| externalEnabled | false | Requiere además consentimiento vigente por hogar y por usuario |
| model | sin definir | Fijar modelo y versión autorizados |
| secretRef | sin definir | Referencia a un secreto del servidor, nunca en Vite, Git, SQLite o logs |
| budgetMicroUsdPerMonth | 0 | Por hogar, en millonésimos de USD. Cero bloquea toda llamada |
| requestsPerDay | 0 | Por usuario, día civil de Buenos Aires |
| maxInputTokens / maxOutputTokens | 512 / 128 | Límites propuestos por solicitud, sujetos a revisión del modelo |
| timeoutMs / retries | 5000 / 0 | Ante fallo volver al intérprete local |
| retention | ninguna de contenido | No registrar texto libre, respuestas crudas ni identificadores bancarios |

## Flujo y privacidad

1. Reconocer localmente propuestas de carga y consultas soportadas. Requerir consentimiento informado antes de cualquier salida, con revocación desde Ajustes. El piloto privado mantiene la red saliente deshabilitada.
2. Minimizar el texto en el equipo local. Sustituir nombres y comercios por alias temporales. Si quedan datos privados o la clasificación es incierta, resolver localmente o preguntar. No transmitir movimientos, PDF, JSON, saldos, cookies, direcciones, códigos ni identificadores de usuario.
3. El adaptador recibe la consulta reducida y devuelve exclusivamente una intención tipada. Validar con el esquema estricto y resolver hogar, usuario, fechas y permisos desde la sesión. La IA carece de SQL y herramientas de escritura. El servidor calcula cifras y evidencia. La carga siempre pasa por revisión y confirmación humana.
4. Costos futuros requieren tabla versionada de precios de entrada y salida, moneda y vigencia. Sin precio verificable, bloquear la llamada. Reservar en transacción el máximo facturable redondeado hacia arriba antes de enviar. Sumar gasto y reservas activas para ambos límites. Usar una clave única de solicitud. Conciliar con uso facturado, mantener la reserva ante respuesta incierta y bloquear al alcanzar el tope. Aviso local al 80 %. Nunca comprar saldo ni reintentar automáticamente.
5. Auditoría mínima por solicitud con fecha, proveedor, versión, tokens, costo, estado y motivo de rechazo. Definir plazo de borrado de metadatos antes de activar. Probar simultaneidad, cambio de mes, revocación, respuesta con cifras inyectadas, caída de red, tarifa ausente, agotamiento del tope y aislamiento entre hogares.
