# Aripe–Chío · piloto DEV de contrarreloj

Tramo accesible en la PWA de main, en Paddock → Track Studio → Abrir → Circuito del juego → Aripe–Chío. El enlace anterior con `?rally=aripe` sigue abriendo el acceso directo a la ruta base. El tramo no sobrescribe el circuito seleccionado ni guarda marcas, fantasmas, premios o publicación de resultados. No se modifican Google Play ni Arafo–Los Loros.

## Base geográfica

- **Eje de carretera:** obra derivada de [IGR-RT (Sistema Cartográfico Nacional)](https://datos.gob.es/es/catalogo/e00125901-transporte), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Eje seleccionado según la secuencia de cruces y de referencias del [libro de ruta de Isora Motorsport](https://www.isoramotorsport.com/2026/mr/ROAD_BOOK_RGI26.pdf): salida, meta volante y puntos del TC2/5/8; no incluye STOP ni enlace. No se redistribuye el archivo original del organizador.
- **Ortofoto:** [PNOA Máxima Actualidad, IGN / SCNE](https://pnoa.ign.es/pnoa-imagen/ortofotos-pnoa-maxima-actualidad), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Ortofotografía reproyectada, recortada y comprimida para el juego. 80 WebP de 960 px (unos 0,19 m/píxel en el mundo), con prioridad a lo visible y hasta seis activas a la vez. En la primera versión se usaron 29 teselas a 0,46 m/píxel. En Track Studio, la misma foto está fija bajo el trazado; al alejarse para ver los seis kilómetros completos quedan solo los vectores. Sobre el fondo se dibuja un asfalto provisional que identifica la franja conducible.
- El trazado sobre el plano se calibra a 6.050 m entre puertas con la conversión canónica metros/píxel. La aproximación y la escapatoria no cronometran. Dos sectores internos, no de la competición real.
- Perfil de conducción exclusivo: rampa suave de freno de Arafo, ajuste inicial de aceleración/punta/giro para escala real, coche a escala normal sobre la calzada de 7,40 m, con espacio para dos compactos en paralelo. Cámara independiente de la escala del vehículo, entre 0,82× y 0,58×, para mostrar más carretera sin reducir el tamaño aparente del coche. Los cronómetros usan el tiempo real de la sesión, no un multiplicador. El 4:16,4 oficial de Rally2 es referencia y no objetivo exigido al coche de calle.

Pendiente: validar sensibilidad y ritmo de una pasada limpia en iPhone, afinar bordes, colisiones y decorado, y portar a los otros dos tramos de Isora tras la prueba. No declarar listos para publicación.

## Edición del eje en Track Studio

En la PWA de main, abre Paddock → Track Studio → Abrir → Circuito del juego y elige «Aripe–Chío». Se abre por la salida, con la ortofoto debajo y el modo ED preparado. Mueve los nodos o ajusta sus tiradores; pellizca para ampliar o arrastra el fondo para recorrer el tramo. Pulsa **Probar**: abre el trazado editado con la ortofoto incluida, sin subir un archivo. Volver al editor recupera el borrador local. Exportar y correr el borrador no publican su geometría ni modifican el original. Para integrar una corrección en el trazado base, comprobar ejes, ancho, continuidad, puertas y referencias oficiales.
