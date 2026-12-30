# Prueba física del piloto · 0.9.0-beta.5

Pendiente de ejecutar. Anotar versión de Android y Chrome, modelo, fecha, red y modo navegador o PWA. Usar un perfil de ensayo y datos ficticios. Registrar por caso el resultado esperado y observado y el tiempo. No adjuntar códigos, cookies ni datos privados.

## Actualización del ícono desde beta.4

- [ ] Abrir Hormiga desde el ícono existente con conexión. Comprobar los borradores y dejar terminar las sincronizaciones. No desinstalar, borrar datos del sitio ni cambiar de dominio.
- [ ] Cerrar las ventanas de la PWA, dejar el teléfono cargando con Wi-Fi y volver a abrir. Chrome puede tardar en comprobar el manifiesto y actualizar el ícono instalado. Aceptar cambios de identidad únicamente si corresponden al mismo sitio y al diseño de la hormiga negra con el $ verde sobre crema.
- [ ] Verificar el ícono principal y Nuevo gasto. Si la versión es correcta pero el ícono sigue igual, comprobar si es una aplicación instalada o un acceso directo y conservar los datos durante el diagnóstico. [Actualización del manifiesto en Android](https://web.dev/articles/manifest-updates).

## Actualización móvil desde beta.3

- [ ] En el mismo origen, cerrar y volver a abrir la PWA con conexión. Confirmar beta.5. No desinstalar ni borrar almacenamiento. Verificar sesión y borradores previos.
- [ ] En Más → Carga rápida, comprobar el banco ARS automático, elegir otra cuenta y activar Abrir en Nuevo gasto. Cerrar completamente y volver a abrir. El importe debe recibir foco. Android decide si abre el teclado.
- [ ] Mantener pulsado el ícono de Hormiga y probar Nuevo gasto cuando el lanzador reciba el manifiesto. Probar también con el inicio rápido desactivado.
- [ ] Desde la pantalla de inicio medir cinco cargas en un hogar de prueba hasta ver la confirmación. Objetivo inferior a cinco segundos por gasto habitual. Verificar teclado decimal, Guardar y envío con Enter. Revisar que cada carga genere un único movimiento y que un cambio manual de cuenta solo afecte esa operación.
- [ ] Verificar fecha DD/MM/AA en carga, historial, análisis y fijos. El selector nativo usa el idioma del sistema.

## Primer acceso

Abrir en Chrome el enlace privado del piloto. Ingresar las credenciales del sitio y elegir **No tengo cuenta todavía**. Usar una contraseña propia distinta, dejar vacío **Código de invitación** para un hogar nuevo y completar **Código de registro del servidor** con el del archivo privado. Desde el menú de Chrome instalar o añadir a la pantalla principal. Verificar que al abrir desde el ícono se puede acceder también con datos móviles. Mantener las pruebas ficticias en un hogar separado del real.

- [ ] En Cuentas y tarjetas de un hogar sin actividad, fijar un saldo de banco de 1.500,25. Verificar que cambia el disponible, sin ingresos ni movimientos nuevos. Recargar y comprobar persistencia.
- [ ] Pagar un fijo de 550 desde el banco. Corregir el pago a 560 y cambiar la fecha. Verificar el vínculo y el disponible de 940,25. Cancelar la eliminación y comprobar que sigue pagado. Confirmar la eliminación con reapertura y verificar el pendiente y la recuperación de 1.500,25.

## Acceso, actualización y desconexión

- [ ] Verificar HTTPS válido y que la dirección sea la del piloto. Probar denegación sin credencial del proxy, registro sin código, alta autorizada e inicio de sesión. Instalar la PWA y abrirla desde el ícono.
- [ ] En una copia de prueba sobre el mismo origen de beta.1 guardar un borrador manual, otro por texto y una operación pendiente sin conexión. Actualizar a beta.5 sin borrar datos del sitio. Verificar la versión visible, cerrar pestañas anteriores y comprobar borradores y sincronización única. Al cambiar de dominio los borradores no se trasladan.
- [ ] Con depuración remota de Chrome, inspeccionar Cache Storage después de activar el nuevo worker. Debe conservar recursos estáticos sin entradas de /hormiga/api/. Comprobar Cache-Control con no-store en movimientos, cuentas, resumen mensual, asistente y errores de sesión. En modo avión, abrir de nuevo y comprobar que el tablero no devuelve balances anteriores como respuestas de red.
- [ ] Cerrar sesión, entrar con otro usuario y comprobar que no aparecen borradores, extractos ni datos del anterior. Volver al primero y recuperar sus pendientes. Verificar que el botón Atrás no muestre datos sensibles tras cerrar sesión.
- [ ] Simular pérdida de conexión durante el envío, reintentar desde dos pestañas, bloquear la pantalla y volver a abrir. La misma operación debe registrar un único gasto. Dos compras voluntarias diferentes del mismo importe se conservan.

## Carga y fijos

- [ ] Escribir 1.250,50 con teclado decimal, probar dictado, revisión y favorito. Medir diez cargas habituales desde el primer dígito hasta el acuse. Objetivo inferior a cinco segundos. Anotar mediana y máximo.
- [ ] Crear un fijo previsto de 1.000 y pagar 1.150 en otra fecha. Verificar que no se altere la regla, que el gasto quede en la fecha real y que no se repita al refrescar. Probar pago anticipado, atrasado en otro mes y rechazo de una fecha futura.
- [ ] Cargar antes un movimiento del mismo importe y cuenta. Verificar las opciones de vincular, cancelar o confirmar otro pago distinto. Al vincular, el total no aumenta. Repetir con una tarjeta y otro pagador.
- [ ] Importar el JSON ficticio desde archivo. Probar compras iguales, cuotas y reintegros. El pago del resumen no debe duplicar el gasto y los compromisos futuros no deben entrar al resultado.

## Control contable reproducible en ARS

En otro hogar vacío, durante un solo mes y sin saldos iniciales, cargar los siguientes movimientos. Consultar Análisis por imputación sin filtros.

| Paso | Resultado mensual | Disponible | Consumo neto de tarjeta | Pago de tarjeta |
| --- | ---: | ---: | ---: | ---: |
| Ingreso en banco de 10.000 | 10.000 | 10.000 | 0 | 0 |
| Gasto bancario de 1.000 | 9.000 | 9.000 | 0 | 0 |
| Compra con tarjeta de 2.000 | 7.000 | 9.000 | 2.000 | 0 |
| Transferencia banco a tarjeta de 800 | 7.000 | 8.200 | 2.000 | 800 |
| Fijo pendiente de 500 | 7.000 | 8.200 | 2.000 | 800 |
| Confirmar el fijo bancario por 550 | 6.450 | 7.650 | 2.000 | 800 |

- [ ] Cambiar a USD y verificar que los valores del ejemplo en ARS no se mezclen. Transferir entre efectivo y banco de la misma moneda y comprobar que el disponible conjunto no cambie.
- [ ] Tras el ensayo de recuperación, comprobar que la sesión anterior se rechace, volver a iniciar sesión y verificar la tabla y el último pago. Probar reinicio del teléfono y reingreso a la PWA.
- [ ] Bloquear el inicio con datos reales ante una duplicación, pérdida de borrador, respuesta financiera cacheada, filtración entre usuarios, alerta TLS o restauración fallida.
