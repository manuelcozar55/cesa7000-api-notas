#!/bin/sh
# Calidad estática sin ejecutar el código: sintaxis (node --check) y ESLint con versión exacta y eslint.config.mjs.
set -eu
ESLINT_VERSION=10.17.0
n=0
for f in $(find src tests ci -type f \( -name '*.js' -o -name '*.mjs' \) | sort); do
  node --check "$f"
  n=$((n + 1))
done
[ "$n" -gt 0 ] || { echo "FALLO: no se encontró JavaScript que comprobar"; exit 1; }
echo "OK sintaxis: $n ficheros"
corepack pnpm dlx "eslint@$ESLINT_VERSION" --max-warnings 0 .
echo "OK ESLint $ESLINT_VERSION: sin errores ni avisos"
