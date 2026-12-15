#!/bin/sh
# Publica en Docker Hub la misma imagen ya probada (por su ID), sin reconstruirla.
# Uso: DOCKERHUB_USER=… DOCKERHUB_TOKEN=… ci/publicar.sh IMAGEN_PROBADA ESPACIO COMMIT12
# Agente local dedicado y de confianza: PUBLICAR_SESION_AGENTE=1 ci/publicar.sh IMAGEN_PROBADA manuelcozar55 COMMIT12
#   usa la sesión ya iniciada del cliente Docker: no hace login ni logout y no lee credenciales.
# DOCKER permite otro cliente (por ejemplo docker.exe en WSL).
set -eu
export LC_ALL=C
[ "$#" -eq 3 ] || { echo "uso: $0 IMAGEN_PROBADA ESPACIO COMMIT12" >&2; exit 2; }
IMAGEN="$1"
ESPACIO="$2"
ETIQUETA="$3"
DOCKER="${DOCKER:-docker}"
SESION_AGENTE="${PUBLICAR_SESION_AGENTE:-0}"
ESPACIO_SESION_AGENTE=manuelcozar55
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
case "$SESION_AGENTE" in
  0)
    [ -n "${DOCKERHUB_USER:-}" ] || falla "falta DOCKERHUB_USER"
    [ -n "${DOCKERHUB_TOKEN:-}" ] || falla "falta DOCKERHUB_TOKEN"
    # Un cliente de Windows (nombre terminado en .exe) invocado desde WSL no aísla DOCKER_CONFIG
    # en un directorio Linux: el login y el logout tocarían la sesión del usuario.
    cliente=$(printf '%s' "$DOCKER" | tr '[:upper:]' '[:lower:]')
    case "$cliente" in
      *.exe) falla "las credenciales gestionadas necesitan un cliente que respete DOCKER_CONFIG; con $DOCKER usa PUBLICAR_SESION_AGENTE=1" ;;
    esac
    ;;
  1)
    [ "$ESPACIO" = "$ESPACIO_SESION_AGENTE" ] || falla "con la sesión del agente solo se publica en $ESPACIO_SESION_AGENTE/cesa7000-api-notas, no en '$ESPACIO'"
    # No leer ni propagar credenciales, y no hacer login ni logout.
    unset DOCKERHUB_USER DOCKERHUB_TOKEN
    ;;
  *) falla "PUBLICAR_SESION_AGENTE debe ser 0 o 1" ;;
esac
REPO="$ESPACIO/cesa7000-api-notas"

id=$("$DOCKER" image inspect -f '{{.Id}}' "$IMAGEN")
if [ "$SESION_AGENTE" = 0 ]; then
  # Configuración de Docker efímera: la sesión de Docker Hub no queda en el perfil del agente.
  DOCKER_CONFIG=$(mktemp -d)
  export DOCKER_CONFIG
  trap '"$DOCKER" logout >/dev/null 2>&1 || true; rm -rf "$DOCKER_CONFIG"' EXIT
  printf '%s' "$DOCKERHUB_TOKEN" | "$DOCKER" login --username "$DOCKERHUB_USER" --password-stdin
else
  echo "Sesión existente del cliente Docker del agente: sin login ni logout"
fi

# Docker Hub permite mover etiquetas: se rechaza publicar si la del commit ya existe.
if salida=$("$DOCKER" manifest inspect "$REPO:$ETIQUETA" 2>&1); then
  falla "$REPO:$ETIQUETA ya existe en Docker Hub; no se sobrescribe"
fi
case "$salida" in
  *'no such manifest'*) ;;
  *) falla "no se pudo comprobar si existe $REPO:$ETIQUETA: $salida" ;;
esac

"$DOCKER" tag "$id" "$REPO:$ETIQUETA"
"$DOCKER" push "$REPO:$ETIQUETA"
echo "Publicada la imagen probada $id como $REPO:$ETIQUETA (sin latest)"
"$DOCKER" image inspect -f '{{join .RepoDigests "\n"}}' "$REPO:$ETIQUETA"
