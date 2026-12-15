# Pipelines CI/CD de la API de notas

Este repositorio tiene dos pipelines equivalentes:

- `Jenkinsfile`: pipeline declarativo de Jenkins.
- `.github/workflows/ci.yml`: workflow de GitHub Actions.

Ninguno de los dos contiene lógica propia de comprobación. Ambos llaman a los mismos scripts de `ci/`, así que las comprobaciones son idénticas y cambiarlas en un sitio las cambia en los dos.

## Fases

| Fase | Jenkins (stage) | GitHub Actions (step) | Qué hace y cuándo falla |
| --- | --- | --- | --- |
| Clonado | `Checkout` (`checkout scm`) | `actions/checkout` v7.0.1 sin credenciales persistentes | Obtiene el commit que se construye. |
| Instalación | `Instalación` | `pnpm/action-setup` v6.1.1 + `actions/setup-node` v7.2.0 (Node 24, caché pnpm) | Node 24 y la versión de pnpm fijada en `packageManager`. `pnpm install --frozen-lockfile` falla si `pnpm-lock.yaml` no corresponde a `package.json`. |
| Tests | `Tests` | `Tests` | `pnpm test`: Jest con cobertura. Falla si falla un test **o** si la cobertura queda por debajo del `coverageThreshold` de `jest.config.js` (95 % sentencias, ramas y líneas; 85 % funciones). Es la única política de cobertura del proyecto. |
| Calidad | `Calidad` | `Calidad` | `ci/calidad.sh`: `node --check` sobre todo el JavaScript de `src/`, `tests/` y `ci/`, y ESLint 10.17.0 (versión exacta, con `pnpm dlx`) con `eslint.config.mjs` y `--max-warnings 0`. Falla con cualquier error o aviso. |
| Imagen | `Imagen Docker` | `Imagen Docker` | `"$DOCKER" build --pull` en Jenkins (parámetro `DOCKER`, por defecto `docker`) y `docker build --pull` en Actions, con el `Dockerfile` multietapa. |
| Política y humo | `Política y humo del contenedor` | `Política y humo del contenedor` | `ci/humo-contenedor.sh`: verifica la política de despliegue y prueba la API real dentro del contenedor (ver abajo). Hereda `DOCKER` si está definido. |
| Publicación | `Publicar en Docker Hub` o, solo con opt-in, `Publicar en Docker Hub (sesión del agente local)` | `Publicar en Docker Hub` | `ci/publicar.sh`: publica **la misma imagen probada** (por su ID, sin reconstruir) solo si se cumplen todas las condiciones de la sección «Publicación». Los dos stages de Jenkins son excluyentes. |

Jenkins guarda `coverage/lcov.info` con `archiveArtifacts`; Actions lo sube con `actions/upload-artifact` v7.0.2.

Las acciones de `ci.yml` se fijan por el SHA completo del commit de su etiqueta, con la versión en un comentario. Así una etiqueta movida no cambia el código que se ejecuta. Para actualizarlas, resuelve la nueva etiqueta a su commit y cambia el SHA y el comentario a la vez.

## Imagen Docker

- Base `node:24-alpine` fijada por digest. Una etapa instala las dependencias de producción exactas del lockfile (hoy ninguna: Jest es solo de desarrollo). La imagen final solo contiene `package.json`, `src/` y `node_modules`.
- `.dockerignore` funciona como lista blanca: `.git`, `node_modules`, `coverage`, los ficheros `.env` y las credenciales nunca llegan al contexto de construcción.
- `USER 1000:1000`, en forma numérica para que las políticas `runAsNonRoot` puedan verificarla. El código pertenece a root y el proceso solo puede leerlo.
- `HEALTHCHECK` con una petición HTTP real a `/` y `CMD ["node", "src/server.js"]`, en el puerto `PORT` (3000 por defecto).

## Política de despliegue verificada en cada ejecución

`ci/humo-contenedor.sh IMAGEN` arranca la imagen tal y como se desplegaría con restricciones: `--read-only --cap-drop ALL --security-opt no-new-privileges:true --network none --pids-limit 64 --memory 128m`. Falla si no se cumple alguna de estas comprobaciones:

1. El `USER` de la imagen no es root (vacío, `0` o `root`).
2. La configuración que Docker aplicó de verdad (`docker inspect`) coincide con la restringida: sistema de archivos raíz de solo lectura, sin capacidades, sin escalada de privilegios y sin red.
3. El `HEALTHCHECK` llega a `healthy` en 30 s o menos.
4. El proceso corre con un uid distinto de 0, y ni `/app` ni `/tmp` admiten escritura.
5. Seis peticiones HTTP reales (`ci/humo-peticiones.mjs`) devuelven el código y el cuerpo JSON exactos: `/`, `/media`, `/calificacion`, un 400, un 404 y un 405.

### Alcance: controles defensivos, no análisis de vulnerabilidades

Estos pipelines **no** ejecutan análisis de vulnerabilidades (por ejemplo Trivy) ni análisis estático de servidor (por ejemplo SonarQube). Fue una decisión de alcance de este trabajo. La seguridad que cubren es de configuración defensiva:

- base fijada por digest y contexto mínimo;
- usuario sin privilegios y ejecución de solo lectura, sin capacidades ni red, comprobadas en un arranque real;
- instalación con lockfile congelado;
- credenciales gestionadas por defecto, o una sesión de Docker ya iniciada solo con opt-in explícito, sin leerla ni cerrarla;

ESLint solo aplica reglas de corrección (variables no definidas o sin usar, código inalcanzable, comparaciones erróneas, `case` sin `break`…) y de mantenibilidad (complejidad ciclomática ≤ 10, anidamiento ≤ 3, ≤ 4 parámetros, `===`, `const`, sin `var`). No incluye reglas ni plugins de seguridad. `pnpm dlx` fija la versión de ESLint, pero no sus dependencias transitivas, que no están en `pnpm-lock.yaml`.

Ninguno de estos controles detecta CVE en los paquetes de la imagen. Si se exige ese análisis, hay que añadirlo como fase independiente antes de la publicación.

## Publicación en Docker Hub

La imagen se publica como `<espacio>/cesa7000-api-notas:<commit de 12 caracteres>`. El espacio de nombres es configurable y debe ser **un único Docker ID**: entre 4 y 30 minúsculas o dígitos, sin `/`. Esa es la regla de Docker para los Docker ID; si se usa una organización con otro formato, hay que ajustar la validación. No se publica `latest`.

Docker Hub permite mover una etiqueta existente, así que la etiqueta de commit no es inmutable por sí misma. `ci/publicar.sh` comprueba antes de publicar, con `manifest inspect` del cliente elegido, si esa etiqueta ya existe, y en ese caso falla sin sobrescribirla. Si la comprobación no puede responder (error de red o de autenticación), también falla. La comprobación no es atómica: dos ejecuciones simultáneas del mismo commit podrían competir. Para reducir ese riesgo, Jenkins usa `disableConcurrentBuilds()`. En Actions, `cancel-in-progress` lo decide el run que entra y solo cancela runs del mismo grupo. Por eso un `workflow_dispatch` (incluida la publicación) usa el grupo `publicar-<ref>` y un push o una pull request usan `ci-<ref>`. Un push no puede cancelar una publicación en curso. Un segundo `workflow_dispatch` tampoco la cancela: espera, porque ese evento deja `cancel-in-progress` en falso.

Solo se publica cuando se cumplen **todas** estas condiciones:

| Condición | Jenkins | GitHub Actions |
| --- | --- | --- |
| Rama de confianza | Credencial gestionada: `branch 'main'` (solo un job **Multibranch Pipeline**; en un job simple esa fase se omite). Sesión local: el apartado de más abajo. | `github.ref == 'refs/heads/main'` |
| Activación explícita | parámetro `PUBLICAR=true` (por defecto `false`) | ejecución manual `workflow_dispatch` con `publicar: true` (por defecto `false`); ni un push ni una pull request publican |
| Fases previas superadas | los stages se ejecutan en orden; un fallo omite los siguientes | los steps se ejecutan en orden; un fallo detiene el job |
| Credenciales | `CREDENCIALES_DOCKER=jenkins-dockerhub` (primera opción y valor por defecto): credencial *Username with password* con id `dockerhub`, inyectada con `withCredentials`. La alternativa `sesion-agente-local` no es el valor por defecto; ver abajo. | secreto `DOCKERHUB_TOKEN` y variables `DOCKERHUB_USER` y `DOCKERHUB_NAMESPACE` del repositorio, visibles solo en el step de publicación |
| Espacio de nombres | parámetro `DOCKERHUB_NAMESPACE` | variable `DOCKERHUB_NAMESPACE` |
| Cliente Docker | parámetro `DOCKER` (por defecto `docker`). En WSL sin integración de Docker Desktop: `docker.exe`. | `docker` del runner |

`ci/publicar.sh IMAGEN ESPACIO COMMIT12` valida primero, **antes de cualquier llamada a `docker`**:

- el número de argumentos;
- el espacio de nombres (no vacío, un único Docker ID);
- la etiqueta (exactamente 12 caracteres hexadecimales);
- el modo de autenticación.

El modo por defecto (`PUBLICAR_SESION_AGENTE` ausente o `0`) exige `DOCKERHUB_USER` y `DOCKERHUB_TOKEN` no vacíos. Rechaza un cliente cuyo nombre termina en `.exe` (sin distinguir mayúsculas): un `docker.exe` de Windows invocado desde WSL no escribe su configuración en un `DOCKER_CONFIG` de Linux, así que el `login` y el `logout` tocarían la sesión del usuario. Con un cliente que sí aísla `DOCKER_CONFIG`, inicia sesión con `--password-stdin` en un directorio temporal, publica y hace `logout` al terminar. Ese directorio se borra.

`PUBLICAR_SESION_AGENTE=1` no lee `DOCKERHUB_USER` ni `DOCKERHUB_TOKEN`, no hace `login` ni `logout`, y solo acepta el espacio `manuelcozar55`. Usa la sesión que el cliente Docker ya tenga iniciada.

Después, en los dos modos, comprueba con `manifest inspect` que la etiqueta no exista, etiqueta el ID de la imagen probada, lo publica y muestra el digest. Si la etiqueta ya existe, o si la comprobación no puede responder, falla sin sobrescribir. El repositorio de destino siempre es `<espacio>/cesa7000-api-notas`.

### Puesta en marcha

1. **Docker Hub**: crea el repositorio `cesa7000-api-notas` en tu espacio de nombres y un *Personal access token* con permiso de lectura y escritura.
2. **Jenkins**: agente con Node 24 (con Corepack), Git y cliente Docker con acceso a un daemon. Crea la credencial `dockerhub` y un job *Multibranch Pipeline* sobre el repositorio de GitHub. Para publicar con esa credencial, lanza un build de `main` con `PUBLICAR=true`, `CREDENCIALES_DOCKER=jenkins-dockerhub` (el valor por defecto) y `DOCKERHUB_NAMESPACE=<espacio>`. No hace falta cambiar `DOCKER` si el agente tiene un cliente Linux llamado `docker`.
3. **GitHub**: en *Settings → Secrets and variables → Actions* crea el secreto `DOCKERHUB_TOKEN` y las variables `DOCKERHUB_USER` y `DOCKERHUB_NAMESPACE`. Para publicar: *Actions → CI API de notas → Run workflow* sobre `main` con «publicar» marcado.

Nunca escribas el token en el código, en los parámetros de un build ni en los logs.

### Sesión de Docker Desktop ya iniciada (solo Jenkins, opt-in)

Por defecto no se usa. Hace falta `PUBLICAR=true` y `CREDENCIALES_DOCKER=sesion-agente-local`. En ese caso el stage de la credencial gestionada no corre.

Solo publica si la rama es main y el commit es el de `origin/main`:

- Multibranch Pipeline: `BRANCH_NAME` es `main`. En un job Pipeline simple, `BRANCH_NAME` está ausente o vacío. En otro caso el stage no corre.
- En los dos casos el paso exige que `HEAD` sea `refs/remotes/origin/main`. Si el checkout no trajo esa referencia, o el commit no coincide, falla y no publica. El job tiene que traer esa referencia (el refspec por defecto de un Multibranch Pipeline lo hace).

El espacio efectivo es `manuelcozar55`. Si `DOCKERHUB_NAMESPACE` está vacío, el stage usa ese valor; si trae otro Docker ID, `ci/publicar.sh` rechaza la publicación.

`DOCKER` elige el cliente (por defecto `docker`). En WSL sin la integración de Docker Desktop el cliente que habla con el daemon es `docker.exe`; hay que indicarlo en el parámetro. Ese cliente solo vale en este modo. El stage borra `DOCKERHUB_USER` y `DOCKERHUB_TOKEN` del entorno antes de llamar al script, y el script no hace `login` ni `logout`. Quien lance el build tiene que haber iniciado sesión antes en ese cliente y acepta que el push use esa sesión. `PUBLICAR` sigue en `false`: ni Jenkins ni Actions publican solos.

## Etiqueta de la imagen durante la ejecución

- Jenkins: `cesa7000-api-notas:ci-<BUILD_TAG saneado>`. `BUILD_TAG` combina trabajo, rama y número de build, de modo que dos ramas que comparten daemon Docker no pisan su imagen. Al terminar, `post` borra la imagen local.
- Actions: `cesa7000-api-notas:ci-<run_id>-<run_attempt>`, en un runner efímero.

## Modo `instantanea-local` (solo pruebas)

El parámetro `MODO` vale `scm` por defecto. `MODO=instantanea-local` existe únicamente para ejecutar este mismo Jenkinsfile en un Jenkins aislado de pruebas, que no tiene Git, ni daemon Docker, ni credenciales. En este modo:

- se copia una instantánea de solo lectura (`INSTANTANEA`, por defecto `/entrada/notas`) en lugar de hacer `checkout scm`;
- Instalación, Tests y Calidad se ejecutan de verdad;
- `Checkout`, `Imagen Docker`, `Política y humo del contenedor` y las dos fases de publicación aparecen como *skipped due to when conditional*, y `post` lo repite por escrito: esas fases **no se ejecutaron**, no se superaron.

La imagen, la política y la prueba de humo se validaron aparte, con el mismo script `ci/humo-contenedor.sh` sobre Docker local.

## Comprobación local

```sh
pnpm install --frozen-lockfile && pnpm test && sh ci/calidad.sh
docker build -t cesa7000-api-notas:local .
sh ci/humo-contenedor.sh cesa7000-api-notas:local    # DOCKER=/ruta/docker para otro cliente
docker run --rm -v "$PWD:/repo" --workdir /repo rhysd/actionlint:1.7.12 .github/workflows/ci.yml
shellcheck -s sh ci/*.sh
```
