# Circuitos clásicos: primera revisión común

Imola reproducía un problema de la ampliación del rebufo: el controlador de adelantamiento lateral de Speed Ring también actuaba en prototipos estrechos. La línea blanca procedía de otra tangente y no coincidía con el asfalto real. El acabado de terreno usaba una fotografía rocosa como césped.

## Decisiones

- Se conservan los 13 clásicos (Imola, Bakú, Jeddah, Melbourne, Miami, Montecarlo, Sakhir, Shanghái, Chicane Vale, Forest Loop, Raven Hollow, Switchback Park y Technical Ridge). El test de rebufo conserva 2 o 4 pilotos. Cuando se elige un clásico con 17 seleccionados, el juego propone 4 e indica por qué. La parrilla de 17 no se promete para trazados todavía no validados; los circuitos oficiales la conservan.
- El rebufo mantiene el mismo cálculo para humano e IA, pero se desactiva en clásicos el cambio lateral diseñado para el óvalo. Los bots recuperan su trazada normal. El contacto suave y sin contacto siguen siendo opciones; no se deshabilitan colisiones ni se promete eliminarlas.
- La pintura usa la geometría del asfalto existente, con un pequeño margen hacia dentro. Se descartan segmentos invertidos o que no están sobre la calzada. Se omite en DEV la capa rocosa antigua que tapaba los materiales nuevos. La calzada y las bandas de césped se pintan una vez con formas vectoriales mates, sin capas fotográficas ni máscaras por tesela; Raven Hollow conserva su identidad de tierra sin pintura de circuito. Decoración, geometría, tiempos, física del coche y demás modos no cambian.
- Alcance DEV/PWA, sin nueva publicación nativa ni cambios en Elo, récords, premios, campañas, rallies o red.

## Verificación

- `node scripts/legacy-circuit-presentation-smoke.mjs`: bordes y pianos contenidos en los 13 trazados originales, sin mutarlos.
- `node scripts/circuit-draft-catalog-smoke.mjs`, después de instalar las fuentes de pista: 71 parrillas de prueba y 13 rechazos controlados de 17 en clásicos.
- Comparación con el controlador, la geometría y las puertas reales a 60 Hz en cuerpos Arcade simulados: los tres rivales completaron la vuelta en todos los clásicos sin excursiones en la configuración de cuatro coches. Imola, Bakú, Jeddah, Shanghái y Technical Ridge también completaron las tres vueltas de la prueba larga. La prueba de coche humano inmóvil detecta que aún puede haber contactos; no es una simulación de conducción táctil real.
