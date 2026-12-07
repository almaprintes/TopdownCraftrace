# Arafo: piloto de cámara y referencia para los tres rallies
7 de diciembre de 2026 · DEV PWA · Núcleo visual compartido.

En el tramo abierto Arafo–Los Loros el coche físico es de escala 0,35, pero recibía el mismo zoom de los circuitos. La nueva cámara DEV compensa exclusivamente esa diferencia: 2,46× parado, pasando progresivamente a 1,77× a 32 km/h indicados. Equivale visualmente a 0,86×–0,62× para el coche a escala normal. El límite superior de la transición se basa en los ~30 km/h indicados por el Spark de serie con el perfil actual; no es una velocidad GPS. No cambia la distancia entre puertas, la foto, el coche físico, las físicas RALLY 1.0, las marcas, ni la cámara de otros circuitos. Validar visualmente móvil, salida, horquillas, zonas rápidas y meta antes de reutilizar la decisión.

## Guía de tiempos para Guía de Isora
Mismo piloto y vehículo en las tres primeras pasadas, Óscar Dóniz / Rayco Hernández, Lancia Ypsilon Rally2. Son tiempos de una carrera real, no objetivos ya logrados dentro del juego:

| Tramo | Distancia oficial | Tiempo real | km/h media |
|---|---:|---:|---:|
| [TC1 Cueva del Polvo – Guía de Isora](https://www.motorcanario.com/online/rallyes/2026/rallyeguia26/tcf.asp?pr=&tramo=1&grupopet=&clasepet=&copapet=) | 6,63 km | 4:46,4 | 83,3 |
| [TC2 Aripe – Chío](https://www.motorcanario.com/online/rallyes/2026/rallyeguia26/tcf.asp?pr=&tramo=2&grupopet=&clasepet=&copapet=) | 6,05 km | 4:16,4 | 84,9 |
| [TC3 Alcalá – Guía de Isora – Playa San Juan](https://www.motorcanario.com/online/rallyes/2026/rallyeguia26/tcf.asp?pr=&tramo=3&grupopet=&clasepet=&copapet=) | 13,60 km | 9:26,6 | 86,4 |

[Roadbook oficial](https://www.isoramotorsport.com/2026/mr/ROAD_BOOK_RGI26.pdf): mapas en páginas PDF 25, 34 y 45. Reconstruir cada eje desde las referencias en orden. Medir solo SALIDA→META, sin enlace ni control STOP. No trasladar medias de un coche Rally2 directamente a un coche de serie. Primero hacer pasadas limpias con el mismo coche y configuración, y comparar tiempos relativos y sectores; cualquier ajuste del tacto necesita prueba separada y no debe sobrescribir marcas anteriores.

### Segunda prueba: huellas, luces y freno
Tras la prueba física en iPhone, la cámara se mantiene. Las dos huellas toman el ancho, el eje trasero de referencia y la transformación de la skin visible; su grosor deja de usar el tamaño de un coche de circuito. Las luces siguen el contenedor y las coordenadas reales de escala, desplazamiento y giro de la skin, manteniendo las calibraciones por coche.
En el contrarreloj DEV de Arafo, el freno delantero sobre asfalto pasa de toque suave a frenada firme en ~0,48 s y no activa la marcha atrás durante la misma pulsación. No se toca el freno de mano, los circuitos ni el cronómetro. Durante esta prueba el tiempo figura en el informe de sesión, sin persistir marcas, fantasmas, premios o publicación online. Los registros previos quedan intactos; la DEV permite volver al freno anterior con `?arafoBrake=legacy`.

### Tercera prueba: toque corto y salida al informe
Con el AVENIR Gripline, Juanfran reportó que el toque seguía siendo demasiado fuerte. El nuevo perfil mantiene presión muy ligera los primeros 120 ms y llega a la fuerza firme anterior al cabo de 620 ms. Un toque a velocidad de maniobra no clava el coche. El tramo conserva la penalización del terreno sin cambiar de perfil de freno de golpe al rozar el borde del asfalto. No cambia la frenada de los circuitos ni el cronómetro. El informe de sesión oculta los instrumentos y controles de carrera; al salir al menú no deben quedar elementos superpuestos.
