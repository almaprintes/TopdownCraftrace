# Jinámar online · beta DEV
Ruta: **Elige cómo jugar → Online · BETA**. Dos cuentas permanentes, un código privado,
Hélix Spark de serie y sin bots. Ambos pilotos marcan Listo; el anfitrión
inicia el duelo; ambos arrancan el motor. La salida se programa tras la
confirmación de carga de los dos pilotos en el canal privado.

Cada piloto usa sus propias puertas de salida, sector y meta, intercambia
de carril tras la primera pasada, y solo registra un total tras la segunda.
Los coches remotos se dibujan sin influir en la física local y la profundidad
del puente se decide por la aproximación de cada coche. La comparativa usa
el resultado de los dos miembros guardado por el servidor, no el estado
del coche remoto. La revancha abre una sala nueva y conserva la anterior.
Jinámar sin conexión permanece en Rally.
Ninguna otra pista pasa a estar disponible online por este cambio.

Los resultados son amistosos: el servidor autentica el puesto y congela la
primera recepción, pero no vuelve a simular las maniobras de los clientes.
Por eso no concede Elo, récords ni materiales. No requiere migraciones en
producción ni otra infraestructura. Para desbloquear premios hace falta una
prueba deportiva independiente y un registro de cobros por cuenta.

El cliente Realtime se carga desde el paquete fijado en la compilación
de la PWA. No depende de cargar JavaScript de un CDN ajeno al abrir la
sala. El servidor de CraftRace sigue siendo el mismo.
