# Instalación permanente · beta.5

## Verificación del 29/12/2026

Piloto autorizado y activo con el código d6c506d, SQLite v16 y base nueva. Las [plantillas](../deploy/piloto/) son ejemplos. El dominio, las claves y el inventario operativo se conservan en privado. No repetir el alta sobre el servicio activo.

- Se comprobaron puertos, DNS, servicios previos y respaldos antes del cambio. Se incorporó un host virtual dedicado con certificado gratuito de Let's Encrypt, acceso protegido y servicio propio. Verificar la próxima renovación del certificado.
- En un perfil de ensayo por HTTPS se comprobó alta, saldo inicial, ingresos, consumos, transferencia, reintento, corrección y reapertura de fijos, consulta con evidencia, importación JSON y reingreso. Se restauró el respaldo a otro perfil y se cotejaron filas, integridad, claves foráneas y caducidad de sesiones.
- Se activó el perfil permanente vacío, separado del ensayo. Servicio y temporizador habilitados al arranque. Copias de inicio y de la unidad de respaldo presentes. El primer disparo por calendario se verificó el 29/12/26 a las 15:00 de Argentina. Se verificó acceso externo con TLS, rechazo sin credenciales y rechazo de la API sin sesión. Los servicios anteriores conservaron sus procesos y respondieron HTTP 200.
- Pendientes de operación en [backlog](BACKLOG.md). La lista de Android requiere un equipo físico.

## Diseño

- Un subdominio HTTPS exclusivo protege el aislamiento de cookies, service worker y almacenamiento local. Mantener /hormiga/ como base de la PWA. No reutilizar el origen ni la base de la otra instalación. Para el piloto empezar con cero usuarios y movimientos.
- Nginx termina TLS con un certificado válido y renovación programada. Requiere una barrera de acceso HTTP Basic sobre TLS además de la sesión de Hormiga, limita solicitudes de autenticación y retira la cabecera de acceso antes de enviarla a Node. Registro con código aleatorio privado. No publicar puertos Node ni habilitar HTTP sin cifrado. Si Android no conserva la autenticación al instalar la PWA, revisar el acceso privado antes de admitir datos reales.
- Servicio systemd hormiga-piloto, usuario y grupo homónimos sin acceso interactivo, puerto 3147 solo en loopback. Perfil piloto bajo /var/lib/hormiga-piloto/.hormiga-beta/. Código en /opt/hormiga-piloto/releases/<sha>/ con enlace current y permisos de solo lectura para el servicio. El directorio de datos queda fuera de los releases. El modo proxy comprueba el origen de las escrituras y usa cookies Secure y HttpOnly en /hormiga. No inicia cotizaciones externas ni IA remota.

## Secuencia tras aprobación

1. Leer SEPARACION.md, INVENTARIO.md y DESPLIEGUES.md del inventario privado. Verificar en el servidor rutas, usuarios, procesos, dominio elegido, DNS, certificado, puertos libres, versión de systemd, Node ≥22.13, OpenSSL, Nginx y espacio. Documentar privadamente el estado inicial de Hormiga y Ticketera. Respaldar la configuración afectada y la base anterior de forma consistente sin usarla como origen del piloto. No modificar Ticketera. Detener el procedimiento si hay colisiones.
2. Verificar el SHA aprobado. Instalar una copia limpia del release con usuario de compilación separado. Ejecutar npm ci y las pruebas de server y web, typecheck del servidor y build de ambos con APP_BASE=hormiga. Probar migración en una copia sintética aislada y ejecutar el ensayo test:private en un entorno sin conflictos de puertos. Preparar current apuntando al release aprobado, sin permisos de escritura para el proceso.
3. Crear el usuario y los directorios dedicados. El directorio de estado pertenece a hormiga-piloto y requiere modo 0700. Instalar piloto.env.example como /etc/hormiga-piloto/piloto.env, propiedad de root y modo 0600. Sustituir PUBLIC_ORIGIN por el origen HTTPS exacto sin ruta ni barra final y mantener PROFILE=piloto. Verificar la ruta del ejecutable de Node en las unidades. Crear **una sola vez** el perfil con el usuario del servicio.

```sh
cd /opt/hormiga-piloto/current/server
sudo -u hormiga-piloto env HOME=/var/lib/hormiga-piloto /usr/bin/node dist/private.js init piloto
```

4. Confirmar que pilot.sqlite es una base independiente, SQLite v16, sin usuarios ni movimientos. Entregar registro.txt por un canal privado. Crear el archivo de acceso de Nginx con contraseña independiente mediante una herramienta interactiva de hash seguro. Limitar lectura al grupo del proxy. No guardar claves reales en Git ni en argumentos. Adaptar nginx.conf.example en un host virtual nuevo con su certificado y el mismo nombre de PUBLIC_ORIGIN. Comprobar que la ruta /hormiga/ se quite una vez y que el puerto interno no sea público.
5. Instalar las tres unidades en /etc/systemd/system y validar el archivo de configuración de Nginx y las unidades antes de habilitarlas. Estos comandos son para el entorno autorizado.

```sh
systemd-analyze verify /etc/systemd/system/hormiga-piloto*.service /etc/systemd/system/hormiga-piloto-backup.timer
nginx -t
systemctl daemon-reload
systemctl enable --now hormiga-piloto.service
systemctl start hormiga-piloto-backup.service
systemctl enable --now hormiga-piloto-backup.timer
systemctl list-timers hormiga-piloto-backup.timer
```

6. Verificar localmente la salud del upstream y el respaldo inicial. Recargar Nginx solo tras aprobar su validación. Probar HTTPS, rechazo sin acceso externo, rechazo de API sin sesión, rechazo de escritura con origen distinto, cookie segura, cierre de sesión, /hormiga/api/health, PWA y [lista Android](ANDROID.md). Comprobar que los servicios anteriores y Ticketera siguen activos. No modificar sus bases, rutas ni procesos. Aceptar datos reales solo después del ensayo de recuperación y de validar el acceso desde el dispositivo.

## Respaldo y recuperación

El servicio copia la base antes de migrar al arrancar. El temporizador separado ejecuta la API de respaldo consistente de SQLite a las 00, 06, 12 y 18 UTC, con recuperación de ejecución omitida al encender. El perfil local HTTPS copia al inicio y cada seis horas mientras está abierto. Los archivos parciales no se publican como respaldos válidos. Se comprueban estructura, integridad y claves foráneas antes de renombrarlos.

Objetivo de pérdida máxima de seis horas sujeto a copias exitosas. Revisar diariamente journalctl -u hormiga-piloto-backup.service, fecha y tamaño del último .backup, espacio libre y próxima ejecución. Investigar si supera siete horas, hay .partial o falla la unidad. No hay purga automática. Acordar retención, alertas y destino cifrado independiente antes de depender del VPS como único registro. Una copia en el mismo servidor no cubre su pérdida. No incluye los borradores del teléfono, TLS, código de alta ni credenciales del proxy.

Para probar o recuperar, detener las escrituras y el temporizador del piloto, conservar el perfil original y restaurar a un nombre nuevo con el usuario del servicio. Usar el nombre del archivo dentro de .hormiga-beta, sin rutas arbitrarias.

```sh
cd /opt/hormiga-piloto/current/server
sudo -u hormiga-piloto env HOME=/var/lib/hormiga-piloto /usr/bin/node dist/private.js restore recuperacionnueva piloto.MARCA_DE_TIEMPO.backup
```

La restauración verifica y migra la copia, invalida las sesiones recuperadas y genera otro código de registro. Comprobar cantidades de usuarios y movimientos, totales por moneda, últimos pagos de fijos y vínculos de tarjetas. Cambiar PROFILE en el archivo del piloto solo después de verificar la copia. Reiniciar exclusivamente el piloto, iniciar sesión, confirmar acceso desde Android y repetir una copia manual antes de reactivar el temporizador. Conciliar posibles cargas posteriores al respaldo y pendientes del dispositivo antes de reenviar.

Para revertir una actualización conservar el release y el perfil anteriores. Nunca abrir un esquema nuevo con un binario antiguo. Para retirar el piloto desactivar únicamente sus unidades y su host virtual, validar Nginx otra vez y conservar datos y respaldos.

## Referencias técnicas

[Programación persistente de systemd](https://www.freedesktop.org/software/systemd/man/latest/systemd.timer.html) · [Acceso HTTP Basic de Nginx](https://nginx.org/en/docs/http/ngx_http_auth_basic_module.html) · [API de respaldo de SQLite](https://www.sqlite.org/backup.html).
