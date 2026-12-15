#!/bin/sh
# Verificación de la política de despliegue y prueba de humo de una imagen ya construida.
# Uso: ci/humo-contenedor.sh IMAGEN   (DOCKER permite otra ruta del cliente docker)
set -eu
IMAGEN="$1"
DOCKER="${DOCKER:-docker}"
NOMBRE="humo-cesa7000-api-notas-$$"
DIR=$(dirname "$0")

usuario=$("$DOCKER" image inspect -f '{{.Config.User}}' "$IMAGEN")
case "$usuario" in
  '' | 0 | 0:* | root | root:*) echo "FALLO política: la imagen se ejecuta como root (USER='$usuario')"; exit 1 ;;
esac
echo "OK política: USER de la imagen = $usuario"

# Ejecución restringida: raíz de solo lectura, sin capacidades, sin escalada, sin red externa y con límites.
"$DOCKER" run -d --name "$NOMBRE" --read-only --cap-drop ALL --security-opt no-new-privileges:true \
  --network none --pids-limit 64 --memory 128m "$IMAGEN" >/dev/null
trap '"$DOCKER" rm -f "$NOMBRE" >/dev/null 2>&1 || true' EXIT

aplicada=$("$DOCKER" inspect -f 'ReadonlyRootfs={{.HostConfig.ReadonlyRootfs}} CapDrop={{.HostConfig.CapDrop}} SecurityOpt={{.HostConfig.SecurityOpt}} NetworkMode={{.HostConfig.NetworkMode}}' "$NOMBRE")
echo "Configuración aplicada: $aplicada"
case "$aplicada" in
  *'ReadonlyRootfs=true CapDrop=[ALL] SecurityOpt=[no-new-privileges:true] NetworkMode=none'*) echo "OK política: configuración de ejecución restringida" ;;
  *) echo "FALLO política: la configuración aplicada no es la esperada"; exit 1 ;;
esac

i=0
estado=starting
while [ "$estado" = starting ] && [ "$i" -lt 30 ]; do
  sleep 1
  i=$((i + 1))
  estado=$("$DOCKER" inspect -f '{{.State.Health.Status}}' "$NOMBRE")
done
if [ "$estado" != healthy ]; then
  echo "FALLO humo: HEALTHCHECK en estado '$estado' tras ${i}s"
  "$DOCKER" logs "$NOMBRE"
  exit 1
fi
echo "OK humo: HEALTHCHECK healthy tras ${i}s"

uid=$("$DOCKER" exec "$NOMBRE" id -u)
[ "$uid" != 0 ] || { echo "FALLO política: el proceso corre con uid 0"; exit 1; }
echo "OK política: uid efectivo del proceso = $uid"

for ruta in /app/escritura /tmp/escritura; do
  if "$DOCKER" exec "$NOMBRE" touch "$ruta" 2>/dev/null; then
    echo "FALLO política: $ruta es escribible"
    exit 1
  fi
  echo "OK política: $ruta no es escribible"
done

"$DOCKER" exec -i "$NOMBRE" node --input-type=module - <"$DIR/humo-peticiones.mjs"
echo "Registro del contenedor:"
"$DOCKER" logs "$NOMBRE"
echo "OK prueba de humo y política de despliegue: $IMAGEN"
