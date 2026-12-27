# Copiloto de rally: continuidad visual y severidad geométrica

Pedido 27/12/2026: el iPhone real confirmó la flecha adaptativa de DEV 1.4.430, pero las transiciones eran abruptas y una curva cerrada de 90° aparecía amarilla.

- La flecha conserva un único elemento visible y morfea su recorrido/halo desde el último fotograma mostrado. Rotación por el arco angular corto, sin colapso al invertir dirección. El color de severidad del objetivo es exacto e inmediato.
- Rojo: giro mayor compacto (75° sostenidos a radio efectivo ≤35 m) o inversión compacta anterior. Un barrido adicional de 44 m verifica giros próximos a 90° separados por irregularidades de digitalización. Las curvas abiertas no cambian de color. Las rotondas completas siguen fuera de la regla roja automática y conservan sus avisos obligatorios.
- Ninguna modificación a trazados, física, controles, cronómetro o resultados. El motor de indicaciones mantiene sus 1.721 entradas y direcciones.

## Auditoría por tramo

| ID de trazado | Indicaciones | Azul | Amarillo | Rojo | Amarillo → rojo |
|---|---:|---:|---:|---:|---:|
| rally-arafo-los-loros | 43 | 11 | 7 | 25 | 12 |
| rally-isora-cueva-polvo | 56 | 20 | 19 | 17 | 17 |
| rally-isora-aripe-chio | 50 | 35 | 5 | 10 | 6 |
| rally-isora-alcala-playa-san-juan | 101 | 48 | 17 | 36 | 26 |
| rally-granadilla-atogo | 28 | 16 | 7 | 5 | 2 |
| rally-granadilla-fronton-martela | 129 | 50 | 28 | 51 | 34 |
| rally-granadilla-la-cisnera | 46 | 22 | 8 | 16 | 9 |
| rally-laguna-boqueron-valle-guerra | 22 | 12 | 3 | 7 | 5 |
| rally-laguna-tejina-socorro | 13 | 10 | 2 | 1 | 0 |
| rally-laguna-villa-tegueste | 47 | 24 | 10 | 13 | 11 |
| rally-laguna-valle-guerra | 33 | 16 | 8 | 9 | 8 |
| rally-laguna-tacoronte-rosario | 43 | 22 | 3 | 18 | 14 |
| rally-laguna-candelaria | 47 | 23 | 10 | 14 | 9 |
| rally-adeje-costa-adeje | 30 | 12 | 3 | 15 | 10 |
| rally-adeje-arona-san-miguel-vilaflor | 75 | 31 | 15 | 29 | 9 |
| rally-adeje-karting-club-tenerife-recalvi-short | 20 | 1 | 4 | 15 | 8 |
| rally-adeje-atogo | 27 | 15 | 7 | 5 | 2 |
| rally-adeje-granadilla-vilaflor | 78 | 28 | 18 | 32 | 20 |
| rally-adeje-guia-de-isora-repsol | 66 | 27 | 19 | 20 | 15 |
| rally-norte-los-realejos-aguamansa | 147 | 69 | 16 | 62 | 39 |
| rally-norte-la-corona-montefrio-llanito-perera | 126 | 54 | 27 | 45 | 37 |
| rally-norte-el-amparo-la-montaneta-el-tanque | 37 | 22 | 6 | 9 | 7 |
| rally-norte-san-juan-de-la-rambla | 66 | 27 | 15 | 24 | 17 |
| rally-isla-tabaiba-igueste | 57 | 27 | 10 | 20 | 17 |
| rally-isla-poris-arico-viejo | 98 | 51 | 17 | 30 | 25 |
| rally-isla-icor-fasnia | 108 | 36 | 16 | 56 | 48 |
| rally-isla-arafo-los-loros | 86 | 32 | 19 | 35 | 23 |
| rally-isla-la-esperanza-casas-altas | 42 | 21 | 3 | 18 | 14 |
| **Total** | **1721** | **762** | **322** | **637** | **444** |

La segunda medición independiente en ventanas de 44 m encontró cero giros compactos de ≥85° sin aviso rojo (excepción: carouseles intencionados >240°). No significa que la clasificación perceptual de cada curva esté validada físicamente.

## Pruebas

- Cobertura de 140.826 muestras en DOM y 93.889 muestras en el renderer de iPhone simulado, las 1.721 indicaciones alcanzadas; prioridad 360°, pausa, diagnóstico y limpieza intactos.
- Prueba de morfología: 2.100 fotogramas a 30/60/120 fps; máximo avance de cada transición 35,8 % de un salto directo.
- Chromium y WebKit: recorrido simulado completo de Aripe–Chío con los módulos reales, 15.315 fotogramas por motor, 524 cambios, 283 transiciones intermedias no triviales, 61 lecturas de píxeles positivos, 50/50 indicaciones y ninguna ocultación. La prueba física de esta nueva versión sigue pendiente.
