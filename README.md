# API de notas

Aplicación de ejemplo para el trabajo de CESA7000. Es un pequeño servidor HTTP en Node.js, sin dependencias de ejecución (Jest solo se usa en desarrollo), que hace cálculos sobre notas de 0 a 10.

## Requisitos

Node.js 24 y pnpm 10.25.0 (fijado en `packageManager`).

## Cómo arrancarla

```
pnpm install --frozen-lockfile
pnpm start
```

El servidor escucha en http://localhost:3000. El puerto se puede cambiar con la variable de entorno `PORT`.

## Rutas

| Ruta | Ejemplo | Respuesta |
| --- | --- | --- |
| `/` | `/` | `{"mensaje":"API de notas CESA7000"}` |
| `/media` | `/media?notas=5,7,9` | `{"media":7,"aprobado":true}` |
| `/calificacion` | `/calificacion?nota=7.5` | `{"nota":7.5,"calificacion":"Notable"}` |

Las notas se escriben con punto para los decimales (6.5) y, en `/media`, separadas por comas.

Si los datos no son válidos (falta la nota, lista vacía, una nota fuera de 0 a 10, texto en lugar de números), responde con el código 400 y un mensaje de error. Una ruta que no existe devuelve 404, y cualquier método que no sea GET, 405.

## Estructura

```
src/notas.js      funciones de cálculo: media, aprobado y calificación
src/server.js     servidor HTTP que publica las funciones
tests/            tests unitarios de notas.js y tests HTTP reales de server.js
```

La escala de calificaciones es la habitual: Suspenso (menos de 5), Aprobado (de 5 a menos de 6), Bien (de 6 a menos de 7), Notable (de 7 a menos de 9) y Sobresaliente (9 o más).

## Tests

Jest 30.5.2 está fijado de forma exacta en `devDependencies` y en `pnpm-lock.yaml`; la configuración está en `jest.config.js`.

```
pnpm test
```

Ejecuta todos los tests con cobertura de `src/` (informe de texto en consola y `coverage/lcov.info`).

| Fichero | Qué comprueba |
| --- | --- |
| `tests/notas.test.js` | Los tres tests de ejemplo originales, sin cambios. |
| `tests/notas.unit.test.js` | `media`, `aprobado` y `calificacion`: redondeo, límites de cada calificación (4.99/5, 5.99/6, 6.99/7, 8.99/9), extremos 0 y 10 y validación de datos. |
| `tests/server.http.test.js` | Peticiones HTTP reales contra el servidor en un puerto libre: 200, 400, 404 y 405 con su cuerpo JSON, y arranque real de `node src/server.js` con `PORT`. |

## Comportamiento conocido: redondeo de la media

El código original no se ha modificado, y estos casos están fijados en los tests tal como se comportan hoy:

- `media` redondea a dos decimales **antes** de que se decida el aprobado. Por eso `/media?notas=4.99,5` responde `{"media":5,"aprobado":true}`, aunque la media exacta (4,995) es menor que 5. Se ha observado lo mismo con `media([4.995])` y `media([4.999])`; el límite exacto depende de la representación binaria de cada valor.
- El redondeo usa `Math.round(x * 100) / 100` sobre coma flotante binaria, así que algunos valores terminados en 5 se redondean hacia abajo: `media([1.005])` devuelve `1`, no `1.01`.

Si la regla académica fuera «aprobado solo con media exacta ≥ 5», habría que cambiar `src/notas.js` y estos tests. Es una decisión funcional, no una corrección de pruebas.

## Integración y despliegue continuos

Los pipelines de Jenkins y GitHub Actions se describen en [PIPELINES.md](PIPELINES.md).
