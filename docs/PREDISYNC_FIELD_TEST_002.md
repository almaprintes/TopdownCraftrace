# PrediSync · Field Test 002 / protocolo de captura

Herramienta solo de la PWA DEV. No incluye PrediSync, no necesita rival, no
escribe datos fuera del dispositivo y no modifica las funciones de conducción,
colisión o cronometraje. La sesión no usa premios, Elo ni récords. Los circuitos
cerrados no tienen tope de vueltas; los tramos son punto a punto y Jinámar
conserva sus dos pasadas. Se puede repetir y exportar cada sesión por separado.

1. Abrir la PWA DEV con `?field002=1` y elegir **Práctica**.
2. Elegir circuito (o tramo y sentido disponibles) y coche. Dejar marcada
   **Grabar telemetría · 002** y pulsar **Entrar y grabar**.
3. En circuito, dar las vueltas que se quieran. Pulsar **Detener** cuando
   convenga. En un tramo o Jinámar se detiene al mostrar el resultado; **Finalizar
   sesión** desde pausa también guarda. **Grabar** abre otra grabación en pista
   sin reiniciar la carrera; si se necesitan todos los eventos de salida, usar
   **Repetir** o empezar una sesión nueva desde Práctica.
4. Pulsar **Exportar** y conservar el `.jsonl` en Archivos/Descargas. Las
   grabaciones se guardan por tandas en IndexedDB. Desde **Práctica →
   Grabaciones** se puede volver a descargar una sesión, incluso tras volver al
   menú. Si iOS cierra la pestaña sin aviso, los últimos segundos no confirmados
   pueden faltar; se ofrece hasta el último bloque guardado. El límite es el
   almacenamiento del navegador. Exportar antes de borrar datos o reinstalar.

## Formato `predisync-field002/1`

JSON Lines en UTF-8. Primera línea: cabecera con columnas, unidades, geometría,
anchura efectiva entre bordes, puertas, versión, pista, coche y parámetros de
física. Las filas `["s", ...]` corresponden a **un paso real de Phaser Arcade**
cada una. La cabecera distingue este reloj del tick aproximado a 60 Hz
del juego. Hay dos tiempos: tiempo simulado integrado y tiempo monotónico
relativo a la captura. Pueden divergir en pausas y fotogramas largos. La
aceleración y el giro son diferencias de velocidad y orientación entre muestras;
la primera no tiene derivada. Se incluyen controles previos al paso y, cuando
se evalúa una dirección por joystick absoluto, la demanda de giro se aproxima
con esos controles. No se convierte la posición ni se filtran colisiones.

Las filas de evento conservan el instante que usa el juego para semáforo o
puerta, el tick en que se observó, la posición/avance y la fracción de cruce
cuando está disponible. La luz verde no es un cruce en pista. En circuito la
línea física, los parciales y el cierre de vuelta quedan diferenciados. En
tramos se conserva la salida cronometrada por puerta y la marca final; en
Jinámar se usa la secuencia de puertas nativa de las dos pasadas. Una meta
no válida queda marcada `valid:false`. El progreso es una proyección sobre el
eje, no un sustituto de la validación del juego.

Las mediciones de una sola persona sirven para validar error longitudinal
y tiempos de cruce mediante repetición sin red; no certifican separación
entre dos móviles, latencia ni mejora de la sincronización multijugador.
