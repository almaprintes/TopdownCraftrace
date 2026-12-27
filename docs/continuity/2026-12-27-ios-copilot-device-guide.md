# Copiloto de rally: ruta independiente para iPhone y diagnóstico local

El propietario confirmó que la DEV 1.4.428 era la versión que estaba usando en su iPhone 16 Pro Max, y que las flechas seguían ausentes en varios rallies. No se ha reproducido la ausencia en un navegador de escritorio: se entró a El Boquerón en solitario y Costa Adeje contra IA por el catálogo real, encendido, control horario, colocación del coche localmente en la línea y botón Ir a la cuenta atrás; se dejaron transcurrir los cinco segundos reales sin asignar manualmente las banderas del cronómetro. Los dos motores Chromium y WebKit activaron el copiloto y el SVG anterior a lo largo de los 81 puntos cronológicos de cada escenario. No se atribuye el fallo a una causa física concreta sin evidencia del teléfono.

## Cambios DEV

- En iOS, los tramos cronometrados A→B montan el copiloto directamente bajo `document.body`, con una pequeña lona HTML Canvas2D de dimensiones fijas, independiente del HUD, del SVG en línea, de la cámara Phaser y de su resolución. Si no puede dibujar la lona, utiliza una imagen SVG. La geometría y los colores siguen procediendo de las mismas indicaciones verificadas; el permiso real de etapa se deriva del cronómetro y la fase, no de banderas heredadas de un modo de juego. El evento de actualización de escena y el fallback del cuadro comparten una sola actualización por instante. Sin tocar físicas, reloj, posiciones, clasificaciones, maniobras obligatorias, economía o PrediSync.
- Configuración → Controles → CONSEJOS DEL COPILOTO: preferencia local, activa por defecto y aplicada en la siguiente entrada a carrera. Desactiva las flechas ordinarias; jamás oculta el aviso de maniobra obligatoria ni modifica su validación.
- Pausa → Capturas y datos técnicos → DIAGNÓSTICO DEL COPILOTO · DEV: copia y muestra un informe local previo a ocultar el HUD. Contiene versión, identificador de tramo, fase, reloj, estado/renderer, dimensiones, recuento de píxeles y detección iOS/PWA; no incluye datos de cuenta, identidad ni ubicación real. No se transmite automáticamente. El indicador también muestra un código C01–C05 si faltan datos o un recurso de dibujo; no inventa instrucciones.

## Verificaciones

- Ejecución Node longitudinal: 93.889 posiciones y 1.721/1.721 avisos en el camino iOS simulado de los 28 tramos; además se conserva el barrido de 140.826 muestras en el camino compartido. Hay pruebas de ocultación al pausar y ante el aviso 360°, retorno tras separación del nodo, fallback y diagnóstico, exclusión de editor, selector opt-out y estabilidad de los circuitos.
- Escenas completas: candidato Canvas2D probado en WebKit de escritorio, perfil de iPhone, por el recorrido oficial real de los dos modos. Dibujó píxeles en sus 162 muestras y el indicador se ve en capturas; no sustituye al iPhone físico del propietario.

Publicación exclusiva GitHub Pages DEV. Probar una sola salida del iPhone; si no aparece el dibujo, recopilar el informe local para distinguir ausencia de modelo, reloj, posición, tamaño, composición o píxeles. No borrar datos ni reiniciar la cuenta.
