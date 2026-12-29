# Piloto local aislado · alpha.13

Desde la raíz, con Node 22.13 o posterior y npm. En una copia limpia instalar las dependencias con `npm ci --prefix server` y `npm ci --prefix web`. En PowerShell ejecutar

```powershell
$env:APP_BASE = 'hormiga'
npm --prefix server run build
npm --prefix web run build
npm --prefix server run pilot
```

Abrir la URL local impresa con el sufijo /hormiga/. Registrar una identidad ficticia desde la pantalla de acceso. Usar únicamente datos sintéticos. Cada arranque crea una carpeta temporal distinta y SQLite v14, sin reutilizar DATABASE_PATH, códigos de registro ni claves del entorno. El proceso escucha en loopback y puerto aleatorio. Se desactiva el planificador de cotizaciones y el fetch saliente de Node. No probar integraciones externas. Ctrl+C detiene el proceso. La base temporal permanece en disco y el sistema operativo podría limpiarla. No subirla a Git. No usar como instalación permanente.

## Resultado del ensayo en navegador

Pantalla emulada de 390 × 844. Se registró un hogar ficticio desde cero. La primera carga por texto de 1.500 ARS y la segunda de 2.200 ARS por favorito dieron dos movimientos por 3.700 ARS. “Gastos hoy” devolvió ese total, evitó comparar el día abierto y permitió abrir la compra de 1.500 ARS. Una propuesta de 3.500 ARS se mantuvo como borrador. La segunda pestaña mostró la confirmación deshabilitada hasta liberar el editor en la primera. Prueba interactiva sin cronometraje de usuario real.

## Guion de control

1. Crear el hogar y comprobar que el mes no contiene gastos. Preparar una compra con concepto, cuenta, destinatario e importe. Guardar el favorito, sin importe, y confirmar.
2. Escribir otro importe, tocar la estrella y verificar cuenta, importe y concepto antes de confirmar. Comprobar el neto y el número de movimientos. Cronometrar desde el primer dígito hasta el acuse, separando tiempo de red.
3. Consultar “Gastos hoy” en Asistente y abrir un movimiento desde el rubro. Proponer “Gasté 3500 en café”. Comprobar que el total permanezca igual hasta confirmar.
4. Probar con dos pestañas, reconexión, cambio de sesión y reenvío de la misma operación. Repetir importación con un JSON sintético, revisar cada coincidencia y verificar tanto vincular como conservar ambas.
5. Android físico pendiente · teclado decimal, dictado, instalación PWA, suspensión y regreso con red intermitente, bloqueo entre pestañas, desplazamiento, diálogo de conciliación, selección de archivos y medición de diez cargas habituales. Objetivo de menos de cinco segundos por carga. Usar una instancia aislada con acceso seguro autorizado para el dispositivo. Este lanzador queda restringido al equipo local.
