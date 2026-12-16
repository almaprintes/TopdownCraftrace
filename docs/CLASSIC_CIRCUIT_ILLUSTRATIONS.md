# Fondos ilustrados de los 13 clásicos

Aprobados: Bakú, Chicane Vale, Forest Loop, Imola, Jeddah, Melbourne, Miami, Montecarlo, Raven Hollow, Sakhir, Shanghái, Switchback Park y Technical Ridge. Se inventan entornos distintos, no se presentan como reconstrucciones exactas.

| Circuito | Motivo |
|---|---|
| Imola | Colinas verdes, villas de tejado de terracota, arboledas |
| Bakú | Paseo de piedra y dársenas |
| Jeddah | Palmeras, tonos de arena y cornisa marítima |
| Melbourne | Parque con lagos |
| Miami | Palmeras, jardines y pistas deportivas |
| Montecarlo | Marina y terrazas mediterráneas |
| Sakhir | Arena, rocas y pabellones |
| Shanghái | Jardines de agua y pabellones |
| Chicane Vale | Campos y granjas |
| Forest Loop | Bosque y cabañas de madera |
| Raven Hollow | Roca rojiza; conserva su calzada de tierra |
| Switchback Park | Laderas arboladas y miradores |
| Technical Ridge | Cantera y casetas técnicas |

La capa original de cada fondo dibuja un solo buffer de gráficos estáticos. No carga imágenes nuevas ni usa filtros, máscaras ni actualizaciones por cuadro. Los motivos de primer plano se distribuyen en las dos orillas y se verifican contra el ancho real de todos los segmentos: no entran en la calzada, ni en una rama cercana. Fondos, huellas y formas no crean colisiones. Bordes y asfalto conservan su propio renderer. Canarias, Tenerife, Américas, Atlántico, Santa Cruz, 7 Picos y sus inversas están fuera de la lista; los otros circuitos, rallies y el multijugador no cambian.

Pruebas: `node scripts/classic-circuit-scenery-smoke.mjs` y `node scripts/legacy-circuit-presentation-smoke.mjs`. Validación local apaisada de múltiples clásicos y una pista protegida con navegador móvil emulado, no Safari físico.
