# Copiloto de rally: continuidad de la indicación (27/12/2026)

El propietario volvió a informar de ausencia de flechas en El Boquerón–Valle de Guerra en iPhone con la DEV 1.4.427. Se auditó la escena real a través del menú Rally, arranque e instanciación de los 28 tramos cronometrados A→B (excluida la pista de duelo Jinámar, que utiliza dos rutas distintas).

**Hallazgo reproducido:** en El Boquerón el primer aviso clasificado está a 544 m; a partir de la salida no se veía ninguna flecha hasta aproximadamente 485 m en la prueba. En 764 posiciones espaciadas 10 m, la DEV anterior mostraba indicación en 160 y permanecía oculta en 604 (79 %), aunque las 22 curvas estaban correctamente medidas. No se demostró un fallo exclusivo de Safari; no se ha probado el teléfono físico.

**Cambio:** en un tramo cronometrado, cuando no hay un aviso de curva clasificada cercano, la tarjeta presenta una traza neutra de los próximos aproximadamente 55 m, calculada sobre el recorrido real. Conserva los colores de severidad y la distancia de aviso dependiente de velocidad. Las maniobras obligatorias y la chicane tienen prioridad. El cursor longitudinal sigue actualizándose durante esos avisos; no se toca el reloj, las físicas, los controles, el trazado ni las clasificaciones. La tarjeta adopta dimensiones SVG explícitas, viewBox positivo y tamaño acorde con el aviso de rotonda. Circuitos cerrados sin cambios.

**Verificación:**
- Node: 140.826 muestras en los 28 tramos, con variación lateral y de velocidad, 1.721/1.721 avisos de curva y prioridad del 360° en El Boquerón. Pruebas existentes conservadas en siete circuitos en ambos sentidos (144 avisos).
- Chromium en paisaje móvil: 28 escenas reales, 28.175/28.175 posiciones con el indicador presente, ninguna caja SVG de tamaño cero ni error longitudinal >10 m. Simulación del progreso mediante posiciones de la ruta real, no conducción física completa. El Boquerón 764/764 frente a 160/764.
- WebKit de escritorio, perfil de iPhone 932×430 con DPR 3: El Boquerón pasó 764/764 posiciones con SVG visible y geometría positiva.

La prueba física de Safari/PWA en el iPhone del propietario sigue pendiente. Publicación exclusiva en DEV mediante GitHub Actions/Pages; no binarios nativos.
