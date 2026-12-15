#!/bin/sh
# Publica en Docker Hub la misma imagen ya probada (por su ID), sin reconstruirla.
# Uso: DOCKERHUB_USER=… DOCKERHUB_TOKEN=… ci/publicar.sh IMAGEN_PROBADA ESPACIO COMMIT12
set -eu
export LC_ALL=C
[ "$#" -eq 3 ] || { echo "uso: $0 IMAGEN_PROBADA ESPACIO COMMIT12" >&2; exit 2; }
IMAGEN="$1"
ESPACIO="$2"
ETIQUETA="$3"
falla() { echo "FALLO: $*" >&2; exit 1; }

# Todo se valida antes de la primera llamada a docker: un espacio vacío o con «/» cambiaría el repositorio de destino.
case "$ESPACIO" in
  '' | *[!a-z0-9]*) falla "espacio de nombres de Docker Hub inválido: '$ESPACIO' (un único Docker ID: minúsculas y dígitos)" ;;
esac
[ "${#ESPACIO}" -ge 4 ] && [ "${#ESPACIO}" -le 30 ] || falla "el espacio de nombres '$ESPACIO' debe tener entre 4 y 30 caracteres"
case "$ETIQUETA" in
  '' | *[!0-9a-f]*) falla "etiqueta '$ETIQUETA' inválida: se esperan los 12 primeros caracteres hexadecimales del commit" ;;
esac
[ "${#ETIQUETA}" -eq 12 ] || falla "etiqueta '$ETIQUETA' inválida: debe tener 12 caracteres"
[ -n "${DOCKERHUB_USER:-}" ] || falla "falta DOCKERHUB_USER"
[ -n "${DOCKERHUB_TOKEN:-}" ] || falla "falta DOCKERHUB_TOKEN"
REPO="$ESPACIO/cesa7000-api-notas"

id=$(docker image inspect -f '{{.Id}}' "$IMAGEN")
# Configuración de Docker efímera: la sesión de Docker Hub no queda en el perfil del agente.
DOCKER_CONFIG=$(mktemp -d)
export DOCKER_CONFIG
trap 'docker logout >/dev/null 2>&1 || true; rm -rf "$DOCKER_CONFIG"' EXIT
printf '%s' "$DOCKERHUB_TOKEN" | docker login --username "$DOCKERHUB_USER" --password-stdin

# Docker Hub permite mover etiquetas: se rechaza publicar si la del commit ya existe.
if salida=$(docker manifest inspect "$REPO:$ETIQUETA" 2>&1); then
  falla "$REPO:$ETIQUETA ya existe en Docker Hub; no se sobrescribe"
fi
case "$salida" in
  *'no such manifest'*) ;;
  *) falla "no se pudo comprobar si existe $REPO:$ETIQUETA: $salida" ;;
esac

docker tag "$id" "$REPO:$ETIQUETA"
docker push "$REPO:$ETIQUETA"
echo "Publicada la imagen probada $id como $REPO:$ETIQUETA (sin latest)"
docker image inspect -f '{{join .RepoDigests "\n"}}' "$REPO:$ETIQUETA"
