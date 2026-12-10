# CraftRace: Elo local contra la IA (regla 1)

- El piloto humano empieza automáticamente en 1350 por cuenta o perfil invitado y dispositivo. Las IA mantienen su Elo al entrar en la nueva regla. El Elo online y los duelos pasando el dispositivo son independientes.
- Solo cuenta una clasificación válida y completa en la competición local IA. El selector de dificultad solo existe en Práctica contra la IA; ahí la carrera va al historial, pero no mueve ningún Elo. En competición la base del controlador es fija y las IA toman decisiones según el Elo de la parrilla local y sus dados. Un tramo puntuable suelto cuenta una vez; un rally completo, una vez al finalizar todos sus tramos, según el acumulado. Las prácticas, repeticiones de vídeo y abandonos no puntúan.
- Para cada pareja se comparan los tiempos finales en milisegundos. Por delante = 1, empate = 0,5, por detrás = 0. La expectativa del primero es 1/(1+10^(D/400)), con D = Elo rival menos Elo propio, limitada a ±400. Se usan los Elos anteriores a la prueba para todas las comparaciones de esa prueba.
- Para un piloto, variación = 24 × media de (resultado − expectativa) frente al resto de clasificados. Se conserva la precisión al calcular. La variación visible es la diferencia entre los Elos enteros que se muestran. Con un rival del mismo Elo: +12 al ganar, 0 al empatar, −12 al perder; contra un favorito una sorpresa mueve más puntos.
- No se asigna Elo del jugador a carreras antiguas: antes solo puntuaban las IA entre sí. Los resultados antiguos que se importen tarde no modifican variaciones ya mostradas.

Inspirado en la lógica de resultado frente a expectativa de FIDE, pero con su propia fórmula de expectativa, Elo inicial y adaptación a parrillas.
