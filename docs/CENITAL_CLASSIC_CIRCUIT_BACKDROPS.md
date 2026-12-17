# Decorados cenitales de los 13 clásicos

Estilo de partida: el acabado ilustrado con volumen, luz y materiales de Santa Cruz. Ángulo aprobado: cenital de verdad, con la cámara a 90°, sin fachadas en perspectiva. La referencia de Daytona aporta ideas de composición (lago y tribuna) sin trasladar la forma de su trazado. Cada lugar tiene su propio arte estático, no una colección de objetos clonados.

Los 13 fondos de Bakú, Chicane Vale, Forest Loop, Imola, Jeddah, Melbourne, Miami, Montecarlo, Raven Hollow, Sakhir, Shanghái, Switchback Park y Technical Ridge se colocan detrás del trazado, desde `[0,0]` hasta `[worldW,worldH]`. El juego dibuja encima su asfalto o tierra, marcas, bordes y puertas originales. Se utiliza una reserva de hierba o tierra despejada, basada en el ancho y la forma reales del circuito; los fondos no contienen asfalto alternativo ni añaden colisiones.

Canarias, Tenerife, Américas, Atlántico, Santa Cruz y 7 Picos, con sus respectivas variantes, no reciben esta capa. Tampoco los óvalos nuevos ni los rallies.

En DEV se carga un WebP local por clásico, solo al entrar en carrera. No se suben las texturas al backend ni se cargan todas a la vez. Si una ilustración falta, se mantiene el fondo mate anterior. No se modifican las físicas, el cronometraje, los resultados, la parrilla, el modo online ni las builds nativas.

Validación: `node scripts/classic-illustrated-backdrop-smoke.mjs`, `node scripts/legacy-circuit-presentation-smoke.mjs`, `node scripts/stage-surface-topology-smoke.mjs` y revisión de composiciones superpuestas con el trazado exacto.

## Revisión a pie de pista

Las nuevas composiciones dejan un arcén estrecho y trasladan los motivos distintivos al encuadre del coche: por ejemplo, la grada y los jardines en Miami, los patios en Bakú y la cantera en Technical Ridge. Se cotejan las capas con los polígonos de la calzada original y en recortes cercanos al coche. La integración conserva una textura por circuito y no altera el zoom ni añade objetos, físicas o colisiones en tiempo de juego.

## Encuadre y parrilla de 17

A petición del jugador, solo en DEV los 13 clásicos tienen un 12 % más de ancho de calzada y un zoom de carrera un 13 % menor. Se conservan el recorrido, sus puntos de cronometraje longitudinales, la escala del coche y las pistas excluidas. La grada de Miami mira a la recta. En Circuito → Contra la IA, el modo de rebufo sin Elo permite 2, 4 y 17 pilotos; el de 17 usa salida real sin contacto entre coches. Volver de cualquier prueba conserva el circuito y vuelve al selector completo. El ensayo reproducible `node scripts/classic-full-grid-audit.mjs` usa 13 circuitos, toda la colección de coches en parrilla y tres modelos con dos vueltas válidas por rival.


## Codo de Monte Carlo

El trazado cerrado ya une su último punto con el primero. Eliminar el punto final duplicado y redondear el vértice suroeste evita el repliegue del borde que atravesaba la calzada. Se valida sobre los límites reales ensanchados en DEV, no sobre un croquis. El decorado se replantea desde arriba manteniendo un margen claro para los edificios cercanos. Los fondos ilustrados usan filtrado lineal, sin cambiar el muestreo de coches, señalización ni HUD.


## Rediseño de entornos a escala de carrera

Se inspeccionaron los trece clásicos con la cinta ancha ya instalada, y un coche de referencia superpuesto a escala del mundo. En los doce decorados con elementos sobredimensionados se recompusieron las parcelas, interiores y puntos de referencia desde un plano nuevo, conservando el formato cenital y cada trazado. El coche y la cámara no se modifican. Un banco o sombrilla normal debe leerse por debajo de un coche; los tejados, las gradas y la vegetación se juzgan por su función y no por un escalado uniforme de toda la ilustración.

Monte Carlo pasa de un jardín monumental a un barrio costero con manzanas pequeñas y transiciones irregulares de tierra, grava y vegetación baja. Los doce WebP se comprobaron sobre su cinta real y conservan la carga de una sola textura. Raven Hollow conserva sus formaciones naturales: allí el cambio se limita a la [tierra y su comportamiento en DEV](DEV_LOOSE_DIRT.md). Los seis circuitos excluidos siguen intactos.

