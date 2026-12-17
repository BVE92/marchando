#!/usr/bin/env bash
# Despliegue de una app con docker compose en el servidor. Lo ejecuta el runner de
# GitHub Actions (self-hosted, en el propio servidor) desde la copia del repo que acaba
# de descargar el workflow. Es el mismo script en todos los repos; la copia de
# referencia vive en BVE92/servidor (deploy/deploy.sh).
#
# Orden: construir la imagen nueva sin tocar lo que está en marcha → parar la app →
# copia de seguridad (datos y código) → sincronizar el código → arrancar → comprobar
# salud. Si algo falla con la app ya parada, vuelve solo al código y a las imágenes
# anteriores. Los datos no se restauran solos: la copia queda en ~/deploy-backups.
#
# Variables (las pone .github/workflows/deploy.yml):
#   APP_DIR         carpeta de la app en el servidor (con su .env y sus datos)
#   PROJECT         nombre del proyecto de docker compose
#   HEALTH_URL      URL local que debe responder 2xx tras arrancar
#   EXTRA_PROTECT   rutas del servidor que el despliegue no toca, además de las comunes
#                   (formato rsync: "/ruta" anclada a APP_DIR, "/dir/" carpeta)
#   BACKUP_VOLUMES  volúmenes de docker que se copian antes de desplegar
#   BACKUP_PATHS    carpetas de APP_DIR que se copian antes de desplegar
#   BACKUP_EXCLUDE  patrones que se excluyen de esas copias (tar --exclude)
#   KEEP            despliegues que se conservan (copias e imágenes de rollback), 5
#   HEALTH_TIMEOUT  segundos de espera a que todo esté sano, 180
set -Eeuo pipefail

: "${APP_DIR:?Falta APP_DIR}" "${PROJECT:?Falta PROJECT}" "${HEALTH_URL:?Falta HEALTH_URL}"
KEEP="${KEEP:-5}"
HEALTH_TIMEOUT="${HEALTH_TIMEOUT:-180}"
SRC="$(pwd)"
SHA="$(git -C "$SRC" rev-parse --short HEAD)"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BACKUP_ROOT="$HOME/deploy-backups/$PROJECT"
BACKUP="$BACKUP_ROOT/$STAMP"
ROLLBACK_REPO="deploy-rollback/$PROJECT"

# Nunca se tocan en el servidor: secretos, datos, copias y restos de ediciones a mano.
PROTECT="/.env /.git/ /data/ /backups/ /node_modules/ *.bak-* ${EXTRA_PROTECT:-}"
RSYNC_EXCLUDES=()
for p in $PROTECT; do RSYNC_EXCLUDES+=("--exclude=$p"); done

PHASE=prepare
log() { printf '\n==> %s\n' "$*"; }
compose_live() { (cd "$APP_DIR" && docker compose -p "$PROJECT" "$@"); }

# Lo que hay en marcha ahora: "imagen id" de cada contenedor del proyecto.
snapshot_images() {
  local c
  for c in $(compose_live ps -aq); do
    docker inspect -f '{{.Config.Image}} {{.Image}}' "$c"
  done | sort -u
}

restore_image_tags() {
  local name id
  while read -r name id; do
    [ -n "$name" ] && docker tag "$id" "$name"
  done < "$BACKUP/images.txt"
}

# Comprueba los contenedores del proyecto (running, y healthy si tienen healthcheck)
# y que HEALTH_URL responda.
wait_healthy() {
  local deadline=$((SECONDS + HEALTH_TIMEOUT)) c state all_ok
  while ((SECONDS < deadline)); do
    all_ok=1
    for c in $(compose_live ps -aq); do
      state=$(docker inspect -f '{{.State.Status}}/{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$c")
      case "$state" in running/healthy | running/none) ;; *) all_ok=0 ;; esac
    done
    if ((all_ok)) && curl -fsS -o /dev/null --max-time 5 "$HEALTH_URL"; then
      return 0
    fi
    sleep 3
  done
  return 1
}

rollback() {
  trap - ERR
  set +e
  echo "::error::El despliegue de $SHA ha fallado en la fase '$PHASE'"
  restore_image_tags
  if [ "$PHASE" = live ]; then
    compose_live logs --tail=60
    log "Volviendo a la versión anterior"
    rsync -a --delete "${RSYNC_EXCLUDES[@]}" "$BACKUP/source/" "$APP_DIR/"
    compose_live up -d --no-build
    if wait_healthy; then
      echo "::warning::Versión anterior restaurada y funcionando. Copia de datos: $BACKUP"
    else
      echo "::error::La versión anterior tampoco arranca. Revisar a mano; copia de datos en $BACKUP"
    fi
  fi
  exit 1
}

cleanup() {
  rm -f "$SRC/.env"
}

trap rollback ERR
trap cleanup EXIT

[ -d "$APP_DIR" ] || { echo "::error::No existe $APP_DIR"; exit 1; }
umask 077
mkdir -p "$BACKUP"
printf '%s\n' "$SHA" > "$BACKUP/commit.txt"

log "Imágenes en marcha → etiqueta de rollback ($ROLLBACK_REPO:$STAMP-*)"
snapshot_images > "$BACKUP/images.txt"
n=0
while read -r name id; do
  n=$((n + 1))
  docker tag "$id" "$ROLLBACK_REPO:$STAMP-$n"
done < "$BACKUP/images.txt"
cat "$BACKUP/images.txt"

PHASE=build
log "Construyendo $SHA (la app sigue en marcha)"
# compose necesita el .env del servidor para interpolar variables; se borra al salir.
if [ -f "$APP_DIR/.env" ]; then install -m 600 "$APP_DIR/.env" "$SRC/.env"; fi
(cd "$SRC" && docker compose -p "$PROJECT" build)

PHASE=live
log "Parando $PROJECT"
compose_live stop

log "Copia de seguridad en $BACKUP"
uid_gid="$(id -u):$(id -g)"
tar_excludes=()
for e in ${BACKUP_EXCLUDE:-}; do tar_excludes+=("--exclude=$e"); done
for v in ${BACKUP_VOLUMES:-}; do
  docker run --rm -v "$v:/v:ro" -v "$BACKUP:/b" alpine:3 \
    sh -c "tar -C /v -czf /b/volume-$v.tgz . && chown $uid_gid /b/volume-$v.tgz"
done
for p in ${BACKUP_PATHS:-}; do
  out="path-${p//\//_}.tgz"
  docker run --rm -v "$APP_DIR:/a:ro" -v "$BACKUP:/b" alpine:3 \
    sh -c "tar -C /a ${tar_excludes[*]} -czf /b/$out $p && chown $uid_gid /b/$out"
done
mkdir -p "$BACKUP/source"
rsync -a "${RSYNC_EXCLUDES[@]}" "$APP_DIR/" "$BACKUP/source/"
ls -la "$BACKUP"

log "Sincronizando el código de $SHA en $APP_DIR"
rsync -a --delete --itemize-changes "${RSYNC_EXCLUDES[@]}" "$SRC/" "$APP_DIR/" > "$BACKUP/rsync.log"
{ grep -v '^\.' "$BACKUP/rsync.log" || true; } | head -100

log "Arrancando"
compose_live up -d --no-build

log "Esperando a que esté sano ($HEALTH_URL)"
if ! wait_healthy; then
  false # dispara el rollback
fi
compose_live ps
trap - ERR

log "Limpieza: se conservan los últimos $KEEP despliegues"
mapfile -t old < <(ls -1 "$BACKUP_ROOT" | sort -r | tail -n +"$((KEEP + 1))")
for s in "${old[@]}"; do
  rm -rf "${BACKUP_ROOT:?}/$s"
  for t in $(docker images "$ROLLBACK_REPO" --format '{{.Tag}}'); do
    case "$t" in "$s"-*) docker rmi "$ROLLBACK_REPO:$t" > /dev/null || true ;; esac
  done
done
docker image prune -f > /dev/null || true

if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
  {
    echo "### Desplegado $SHA en $PROJECT"
    echo "- Copia previa: \`$BACKUP\`"
    echo "- Salud: $HEALTH_URL OK"
  } >> "$GITHUB_STEP_SUMMARY"
fi
log "OK: $PROJECT en $SHA"
