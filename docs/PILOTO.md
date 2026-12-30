# Hormiga 0.9.0-beta.5 · Piloto local privado

Para el VPS consultar la [propuesta pendiente de aprobación](VPS_PILOTO.md). Para el teléfono usar la [lista de pruebas físicas](ANDROID.md).

SQLite v16. Este procedimiento crea datos independientes por usuario del sistema y perfil. Nunca apuntar el piloto a la base anterior. Solo para red local privada, con acceso restringido al equipo y al teléfono autorizados.

## Preparar los binarios

Usar PowerShell, Node ≥22.13 y npm. Desde la raíz de una copia limpia de docs/plan-v0.9 ejecutar

```powershell
$env:APP_BASE = 'hormiga'
npm ci --prefix server
npm ci --prefix web
npm --prefix server run typecheck
npm --prefix server test
npm --prefix web test
npm --prefix server run build
npm --prefix web run build
```

Para un ensayo descartable en la PC, `npm --prefix server run pilot` crea una carpeta temporal distinta en cada arranque y sirve HTTP solo en loopback. Usar datos ficticios. Para el piloto persistente seguir los pasos siguientes.

## Instalación persistente y HTTPS

1. Elegir una IP privada estable del equipo conectada a la misma Wi-Fi que el teléfono. No usar la dirección del servidor anterior, una IP pública ni reenvío de puertos. Mantener el firewall limitado al dispositivo de prueba. El lanzador no cambia el firewall ni el router.
2. Usar OpenSSL 3 desde PATH o indicar el ejecutable de Git para Windows. En la raíz ejecutar una vez lo siguiente. Elegir un nombre nuevo en minúsculas.

```powershell
$env:OPENSSL_BIN = 'C:\Program Files\Git\usr\bin\openssl.exe'
$lan = Read-Host 'IPv4 privada de esta PC'
npm --prefix server run private -- init familia
npm --prefix server run private -- cert familia $lan
```

3. Los archivos quedan en `$HOME\.hormiga-beta\familia`, fuera del repositorio. Restringir el directorio al usuario del sistema. El archivo registro.txt contiene el código de registro, server.key es privado y pilot.sqlite guarda la base. Cifrar el disco y proteger los respaldos. El lanzador ignora DATABASE_PATH y las credenciales del entorno y desactiva cotizaciones automáticas y fetch externo.
4. Transferir al teléfono únicamente android.crt por un medio local confiable. Verificar su huella SHA-256 contra la mostrada al crearlo. Instalarlo como certificado de CA solo en un dispositivo autorizado, siguiendo la [guía de Android](https://support.google.com/pixelphone/answer/2844832?hl=es). Esta confianza se aplica al dispositivo. La clave emisora se cifra con una contraseña aleatoria de un solo uso. Retirar la CA al concluir el piloto. Nunca ignorar alertas de certificado.
5. Arrancar con el comando siguiente. El lanzador lee la IP del certificado y vuelve a mostrar la huella de la CA. En los siguientes inicios ejecutar solo este comando.

```powershell
npm --prefix server run private -- start familia
```

Abrir en Chrome de Android la URL HTTPS mostrada, puerto 8443 y ruta /hormiga/. Registrarse con el código local, nombre, correo y contraseña única. Para sumar otro miembro al mismo hogar usar también el código de invitación de Ajustes. Revisar categorías y las cuatro cuentas iniciales. Desde Más → Cuentas y tarjetas se pueden agregar alias sin introducir números de tarjeta. El piloto requiere que la PC esté encendida. Ctrl+C detiene el servidor y conserva los datos.

El certificado del servidor dura 180 días. Si cambia la IP o se acerca el vencimiento, restaurar en un perfil nuevo y emitir certificados nuevos. Evitar alternar perfiles en el mismo origen del navegador. Antes de cambiar de perfil, sincronizar los borradores y cerrar la sesión. Usar otro perfil de navegador para las restauraciones de ensayo.

## Respaldo y restauración

```powershell
npm --prefix server run private -- backup familia
$archivo = Read-Host 'Nombre del archivo .backup sin la ruta'
npm --prefix server run private -- restore ensayo $archivo
npm --prefix server run private -- cert ensayo $lan
```

El servidor HTTPS privado genera una copia verificada antes de arrancar y cada seis horas de actividad. La copia de arranque precede a cualquier migración. Revisar espacio y errores antes de comenzar cada sesión. No hay limpieza automática. El respaldo manual sigue disponible.

La copia usa la [API de respaldo de SQLite](https://www.sqlite.org/backup.html) e incluye las escrituras confirmadas. No copiar solo el archivo principal mientras se usa WAL. El respaldo se guarda en $HOME\.hormiga-beta. Verificar el mensaje de integridad y conservar otra copia cifrada en un medio independiente. Los borradores locales del navegador y el material TLS no forman parte del respaldo. La copia incluye sesiones y datos personales. Mantenerla privada.

Restore exige un nombre de perfil inexistente, verifica integridad y claves foráneas, migra la copia y genera un código de registro nuevo e invalida las sesiones recuperadas. Para probarlo, detener la instancia anterior, instalar la nueva CA y arrancar el perfil ensayo. Comprobar inicio de sesión, cantidad de movimientos, importes por moneda, fijos y tarjetas. Nunca reemplazar la base original ni usar dos perfiles a la vez para registrar gastos.

## Actualización

Sincronizar pendientes, suspender cargas, generar y verificar un respaldo y detener el proceso. Mantener la versión anterior disponible. Compilar la versión candidata en otra carpeta, repetir las pruebas y restaurar el respaldo en un perfil nuevo con esa versión. Probar antes de aceptar nuevas escrituras. Para volver atrás usar el binario y perfil previos, conciliando previamente cualquier escritura posterior al corte.

## Verificación

La prueba `npm --prefix server run test:private` requiere ambos builds y OpenSSL. Usa directorio temporal, datos sintéticos, HTTPS en loopback y el puertos locales 8443 y 3147 libres. Comprueba rechazo sin sesión y sin código, alta, categorías, cuentas iniciales sin saldo, tarjeta adicional, pago por importe real, copia en caliente, rechazo de archivo vacío y de sesión previa, login tras restaurar y validación del origen en modo proxy.

En Android físico quedan pendientes confianza TLS y acceso LAN, PWA, teclado decimal, dictado, suspensión, cortes de red, reintentos, dos pestañas, cambio de usuario, archivo JSON, conciliación táctil y diez cargas por favorito cronometradas desde el primer dígito hasta la respuesta. Objetivo inferior a cinco segundos. El ensayo móvil emulado anterior no certifica esta beta.
