# El Boquerón–Valle de Guerra · maniobra obligatoria (DEV)

[AMBAS · NÚCLEO/UI], distribución exclusivamente PWA DEV por GitHub Pages.
El rutómetro 12º Rallye Ciudad de La Laguna 2026, página impresa 14,
viñeta 17 (km 5,83), indica una vuelta de 360° en la rotonda TF-156/TF-16.
Fuente: https://rallyeciudaddelalaguna.com/wp-content/uploads/2026/06/ROADBOOK_RCDLL26.pdf

Se conserva íntegramente el eje, anchura, salida, meta, sectores, física y trazado de IA.
La metadata del TC1 especifica entrada, cuatro puertas radiales, salida y núcleo
interior prohibido, al margen de la proyección longitudinal y sectores.
Cruzar por orden y sentido es obligatorio antes de homologar el resultado;
si se sale antes, se debe volver a la entrada. El reloj no se detiene ni se añade
una penalización arbitraria; la clasificación y cómputo existentes se someten
al mismo control. El panel del copiloto avisa con flecha circular y 360°, cuatro
indicadores, SALIDA al completar los cuatro pasos, y confirmación tras la salida.
Se oculta en pausa/STOP y se limpia al salir de la escena. El módulo permite
más maniobras con metadata explícita, sin convertir todas las rotondas en 360°.

La revisión de TC1 y la edición Laguna cambian por la nueva regla de homologación;
los mejores tiempos antiguos permanecen históricos y no se borran. No se altera
la revisión de otros tramos. Un rally Laguna inconcluso de la edición anterior
no se homologa como la nueva edición. La IA de rally usa distancia ordenada por
la trazada completa; se comprueba la ruta canónica antes de simular los resultados.
El protocolo online actual excluye los tramos A→B; no se modifica PrediSync.

Pruebas: `scripts/mandatory-stage-turn-smoke.mjs` incluye paso correcto, atajo,
sentido contrario, corte por el islote, regreso y reanudación, rechazo de meta,
récord y duelo; simula 32 trayectorias IA reales del modo rally/campaña. Pruebas
`rally-competition-smoke.mjs` y `rally-stage-records-smoke.mjs` verifican historial,
27 tramos y 6 ediciones. Confirmación física iPhone pendiente. No se publica APK,
AAB o build iOS nativa ni se cambia Supabase.
