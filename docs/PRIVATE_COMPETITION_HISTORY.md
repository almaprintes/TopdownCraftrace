# Top Down RACE · Jugar con colegas

## Primer recorrido que debe funcionar en la PWA

1. Desde el informe de una carrera homologada, **Retar a un colega** crea un reto privado de un tramo. Si la carrera era local o incompatible, se inicia un intento válido en lugar de importar el tiempo.
2. El enlace abre el tramo correcto en la PWA. Tras iniciar sesión y aceptar la invitación, el destinatario corre con el coche y reglamento fijados. No hace falta coincidir online.
3. Tras el cierre, **Jugar con colegas → Historial** y el enlace del reto abren la misma clasificación. **Piloto → Palmarés**, junto al avatar y nombre existentes, muestra participaciones, resultados, victorias y podios de esa cuenta.
4. **Revancha** abre una edición nueva con las mismas reglas; nunca reemplaza la anterior. Los campeonatos usan la misma base, con tramos ordenados y suma del mejor tiempo válido de cada uno (incluidas las penalizaciones).

Entrenamientos, abandonos y sesiones locales no cuentan como victorias ni como récords oficiales. Un piloto sin todos los tramos queda sin puesto, y una edición con un solo clasificado no concede victoria ni podio. Los empates exactos comparten puesto. Conservar milisegundos enteros; no redondear para clasificar.

## Qué introduce esta entrega

La migración aditiva contiene la persistencia, la separación de resultados validados y clasificaciones cerradas, los permisos por pertenencia y la vista del palmarés calculada a partir del historial. La función de cierre se puede reintentar sin duplicar resultados, y serializa el cierre con las llegadas válidas. Las pruebas ejercitan la base con pilotos diferentes, penalizaciones, resultados incompletos y una revancha.

Esto no aplica la migración en ningún servidor ni enciende un menú nuevo. La PWA usa cuentas existentes; no se cambia a otro origen de autenticación ni se mezclan las posiciones temporales de Live4 con el historial. No se archivan muestras de posición para el palmarés.

## Tres condiciones antes de habilitar el flujo

- **Creación, invitación y acceso:** con sesión real, emitir un token aleatorio de invitación, no usar el identificador de la competición como permiso. Canjearlo para registrar la pertenencia antes de mostrar los datos; un enlace de una competición terminada solo permite consultar a sus miembros.
- **Cronometraje:** asociar cada intento a la cuenta, edición, tramo y revisión de reglas homologadas (coche, trazado, sentido, ajustes compartidos), y validar el paso ordenado por salida, controles y meta. No aceptar un número, un informe HTML ni una marca personal como prueba de una carrera. La migración no concede escritura al navegador. No asumir que una validación de plausibilidad es una simulación autoritativa.
- **Cierre y experiencia móvil:** accionar la clasificación tras el plazo mediante una tarea del servidor o una lectura que solicite su cierre; probar registro y consulta con dos cuentas, después de reiniciar la PWA, y confirmar que un tercero queda fuera. Solo después activar **Jugar con colegas** en el menú inicial. Ninguna prueba requiere publicar Android, iOS ni tocar Live4.

## Prueba local reproducible

```sh
npm install --prefix /tmp/tdr-history-qa --no-audit --no-fund @electric-sql/pglite@0.6.3
TDR_PGLITE_MODULE=/tmp/tdr-history-qa/node_modules/@electric-sql/pglite/dist/index.js \
  node scripts/tdr-private-competition-history-smoke.mjs
```

La prueba usa un PostgreSQL local en memoria con las funciones de sesión simuladas; no se conecta a Supabase. Repetir con sesiones y permisos reales en el entorno de pruebas antes del despliegue de datos.
