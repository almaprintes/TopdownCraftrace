# Rebufo común de circuitos · DEV sin Elo

## Evidencia y traducción al juego

- Romberg, Chianese y Lajoie (1971), [ensayo de NASCAR en túnel de viento](https://doi.org/10.4271/710213): las fuerzas cambian al rodar en fila y durante el adelantamiento; no se trata de un aumento de potencia.
- Jacuzzi y cols. (2019), [CFD de NASCAR Xfinity con validación en túnel](https://www.sciencedirect.com/science/article/abs/pii/S0167610518309474): el efecto varía con la separación y la carrocería; demasiado cerca puede aparecer un aumento de resistencia en el seguidor (drag bubble).
- Newbon, Sims-Williams y Dominy (2017), [estudio de Durham sobre posición longitudinal y lateral en la estela](https://durham-repository.worktribe.com/output/1374025/aerodynamic-analysis-of-grand-prix-cars-operating-in-wake-flows): la resistencia y la carga no se recuperan al mismo ritmo al salir de la estela. De aquí se toma el desvanecimiento por desplazamiento lateral, no coeficientes de F1.
- [Código fuente de TORCS, módulo aerodinámico](https://torcs.sourceforge.net/api/aero_8cpp_source.html): referencia de implementación. Modela la resistencia con velocidad al cuadrado y modula la estela por distancia/alineación; aquí no se ha copiado código ni se usa su reducción de resistencia del coche delantero.

Se reduce progresivamente solo la resistencia longitudinal de serie al acelerar sobre la calzada detrás de otro coche. La distancia, el desplazamiento lateral, el ángulo y la velocidad modulan el beneficio. El ajuste arcade del 24% es el máximo de reducción del coeficiente longitudinal efectivo, no un porcentaje de velocidad ni una constante NASCAR. A baja velocidad el ahorro crece aproximadamente con el cuadrado de la velocidad antes de saturarse. Muy cerca se difumina el beneficio en vez de añadir una penalización específica de carrocería; tramos de calzada discontinuos invalidan la estela. La estela visual conserva el formato corto, difuso y de baja opacidad. No se combinan varias estelas, no hay empuje artificial, pérdida de agarre ni side drafting. Los dos tipos de piloto usan la misma corrección.

El límite interior de seguridad del motor no cambia y es mayor que la punta que consigue el coche en aire limpio. Para adelantar se gana velocidad sobre esa punta real al vencer menos resistencia, no al subir el límite. La velocidad extra se pierde gradualmente al volver a aire limpio. Prueba de recta aislada desde la punta real con una estela ideal: Hélix Spark +9,1 / +10,7 km/h y AVENIR Gripline +10,2 / +11,1 km/h a 1 y 2 segundos respectivamente; no son promesas para una recta concreta de carrera.

## Alcance y QA

Circuito → Contra la IA → elegir pista → Probar rebufo · Sin Elo. La disponibilidad sigue el catálogo de circuitos cerrados y visibles, incluidas variantes y futuras altas, sin lista especial de óvalos. Circuitos disponibles solo para probar no se promocionan a oficiales. No cambia el Rally, Jinámar, Campaña, online, tiempos guardados, progresión, Elo ni física en la carrera normal.

- `node scripts/speed-ring-draft-smoke.mjs`: estela, pruebas de recta, comparamos aire limpio y estela a partir de la punta, frenada y rollback suave.
- `VERIFY=1 node scripts/speed-ring-draft-racecraft-audit.mjs`: ritmo, contacto y adelantamientos de la IA en Speed Ring, con las puertas reales y cuerpos Arcade simulados.
- `node scripts/circuit-draft-catalog-smoke.mjs` tras instalar las fuentes de pista: valida todas las parrillas de 2/4/17 y el aislamiento de las pruebas.
