# DEV · Rally: unión de rotonda, minimapa local y copiloto

[AMBAS · UI] / PWA DEV únicamente. El jugador confirmó funcionando el giro
obligatorio de 360° en 1.4.425. Mantener el rutómetro, geometría, controles
invisibles, isla, cronometraje y reglas de homologación sin cambios.

- El Boquerón–Valle de Guerra: unión visual local de las cintas que se solapan
  en la entrada y salida de la rotonda, a partir de las mismas secciones de
  asfalto. Uniones de capa única eliminan las costuras triangulares y las
  líneas internas; arcenes y límites visibles, isla no asfaltada. Textura
  local acotada, una capa descartable integrada al culling y captura.
- Minimap A→B: vista norte-arriba de 150 m por delante y 40 m por detrás,
  con distancias ordenadas por arco y progreso limitado por movimiento/sector,
  pasado atenuado, siguiente tramo en blanco, indicador de salida/meta si entra
  en la ventana. Actualización SVG limitada a 25 Hz, sin timers extra. En la
  retransmisión utiliza el reloj de la trayectoria IA, no la cámara como
  posición longitudinal. Circuitos y duelo Jinámar mantienen mapa completo.
- Copiloto: se corrige la exclusión de Carrera de Historia y Práctica porque
  sus contextos de jugador usan `_testMode` para separar premios. Controles
  del editor/pruebas reales siguen excluidos. La forma y el color se conservan;
  el SVG mantiene la indicación dentro de la pantalla en rutas que se pliegan,
  con prioridad del giro obligatorio y chicane, y ocultación en pausa, STOP
  y visión de otros pilotos.

Pruebas: proyección y ventana acotada en 282.472 posiciones de 28 rutas,
rotonda y tramos cruzados; montaje, redimensionado y desmontaje DOM simulado
932×430/780×360. Copiloto: 1.865 indicaciones y 112 contextos de lanzamiento de
28 tramos; prueba de fase oficial, pausa, prioridad de giro y extremos del HUD.
Regresiones 360° y Aripe sin cambios. Falta prueba visual en iPhone físico.
No se cambia JSON de rutas, edición de récords, Supabase, físicas o versión
nativa Android/iOS. Solo publicación main → GitHub Pages.
