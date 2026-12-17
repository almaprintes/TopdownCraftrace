# Superficie de tierra en DEV: Raven Hollow y Jinámar

Raven Hollow usa agarre lateral reducido en toda la pista. Jinámar aplica la misma respuesta de tierra solo donde la ruta activa declara grava; las zonas de aproximación asfaltada conservan su agarre. La pista sigue contando como zona válida para puertas y resultados. No se toca la gestión de sala o la simulación online.

La reducción de agarre aumenta el ángulo de deslizamiento; al enderezar el volante se recupera progresivamente el control. El asfalto general y los estados de fuera de pista no cambian. Raven Hollow presenta una capa de polvo y rodada; Jinámar usa texturas livianas de detalle, hechas una vez por entrada y retiradas al salir. El puente y el trazado conservan sus capas.

Pruebas: `node scripts/raven-hollow-dirt-smoke.mjs`, `node scripts/jinamar-dirt-smoke.mjs` y los smoke tests de manga nativa, decoración y online.
