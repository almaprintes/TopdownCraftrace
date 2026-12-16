# Decorados cenitales de los 13 clásicos

Estilo de partida: el acabado ilustrado con volumen, luz y materiales de Santa Cruz. Ángulo aprobado: cenital de verdad, con la cámara a 90°, sin fachadas en perspectiva. La referencia de Daytona aporta ideas de composición (lago y tribuna) sin trasladar la forma de su trazado. Cada lugar tiene su propio arte estático, no una colección de objetos clonados.

Los 13 fondos de Bakú, Chicane Vale, Forest Loop, Imola, Jeddah, Melbourne, Miami, Montecarlo, Raven Hollow, Sakhir, Shanghái, Switchback Park y Technical Ridge se colocan detrás del trazado, desde `[0,0]` hasta `[worldW,worldH]`. El juego dibuja encima su asfalto o tierra, marcas, bordes y puertas originales. Se utiliza una reserva de hierba o tierra despejada, basada en el ancho y la forma reales del circuito; los fondos no contienen asfalto alternativo ni añaden colisiones.

Canarias, Tenerife, Américas, Atlántico, Santa Cruz y 7 Picos, con sus respectivas variantes, no reciben esta capa. Tampoco los óvalos nuevos ni los rallies.

En DEV se carga un WebP local por clásico, solo al entrar en carrera. No se suben las texturas al backend ni se cargan todas a la vez. Si una ilustración falta, se mantiene el fondo mate anterior. No se modifican las físicas, el cronometraje, los resultados, la parrilla, el modo online ni las builds nativas.

Validación: `node scripts/classic-illustrated-backdrop-smoke.mjs`, `node scripts/legacy-circuit-presentation-smoke.mjs`, `node scripts/stage-surface-topology-smoke.mjs` y revisión de composiciones superpuestas con el trazado exacto.

## Revisión a pie de pista

Las nuevas composiciones dejan un arcén estrecho y trasladan los motivos distintivos al encuadre del coche: por ejemplo, la grada y los jardines en Miami, los patios en Bakú y la cantera en Technical Ridge. Se cotejan las capas con los polígonos de la calzada original y en recortes cercanos al coche. La integración conserva una textura por circuito y no altera el zoom ni añade objetos, físicas o colisiones en tiempo de juego.
