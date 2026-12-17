#!/usr/bin/env bash
# Despliegue de una app con docker compose en el servidor. Lo ejecuta el runner de
# GitHub Actions (self-hosted, en el propio servidor) desde la copia del repo que acaba
# de descargar el workflow. Es el mismo script en todos los repos; la copia de
# referencia vive en BVE92/servidor (deploy/deploy.sh).
#
# Orden: construir la imagen nueva sin tocar lo que está en marcha → parar la app →
# copia de seguridad (datos y código) → sincronizar el código → arrancar → comprobar
# salud. Si algo falla (o se cancela el job) con la app ya parada, vuelve solo al código
# y a las imágenes anteriores. Los datos no se restauran solos: la copia queda en
# ~/deploy-backups/<proyecto>/<fecha>/.
#
# Variables (las pone .github/workflows/deploy.yml):
#   APP_DIR         carpeta de la app en el servidor (con su .env y sus datos)
#   PROJECT         nombre del proyecto de docker compose
#   HEALTH_URL      URL local que debe responder 2xx tras arrancar
#   EXTRA_PROTECT   rutas del servidor que el despliegue no toca, además de las comunes
#                   (formato rsync: "/ruta" anclada a APP_DIR, "/dir/" carpeta, "dir/" en cualquier nivel)
#   BACKUP_VOLUMES  volúmenes de docker que se copian antes de desplegar
#   BACKUP_PATHS    carpetas de APP_DIR que se copian antes de desplegar (también quedan protegidas)
#   BACKUP_EXCLUDE  patrones que se excluyen de esas copias (tar --exclude)
#   KEEP            despliegues que se conservan (copias e imágenes de rollback), 5
#   HEALTH_TIMEOUT  segundos de espera a que todo esté sano, 180
set -euo pipefail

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
for p in ${BACKUP_PATHS:-}; do PROTECT="$PROTECT /${p#/}/"; done
RSYNC_EXCLUDES=()
for p in $PROTECT; do RSYNC_EXCLUDES+=("--exclude=$p"); done

# prepare → build → live → done. Decide qué hay que deshacer si algo falla.
PHASE=prepare

log() { printf '\n==> %s\n' "$*"; }
compose_live() { (cd "$APP_DIR" && docker compose -p "$PROJECT" "$@"); }

# Lo que hay en marcha ahora: "imagen id" de cada contenedor del proyecto.
snapshot_images() {
  local ids c
  ids="$(compose_live ps -aq)"
  for c in $ids; do
    docker inspect -f '{{.Config.Image}} {{.Image}}' "$c"
  done | sort -u
}

restore_image_tags() {
  local name id
  [ -f "$BACKUP/images.txt" ] || return 0
  while read -r name id; do
    [ -n "$name" ] && docker tag "$id" "$name"
  done < "$BACKUP/images.txt"
}

# Sano = al menos un contenedor en marcha; todos running (y healthy si tienen healthcheck),
# salvo los que terminaron con código 0 (tareas de un solo uso); y HEALTH_URL responde 2xx.
wait_healthy() {
  local deadline=$((SECONDS + HEALTH_TIMEOUT)) ids c state running all_ok code
  while ((SECONDS < deadline)); do
    all_ok=1
    running=0
    ids="$(compose_live ps -aq 2> /dev/null)" || ids=""
    for c in $ids; do
      state=$(docker inspect -f '{{.State.Status}}/{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}/{{.State.ExitCode}}' "$c" 2> /dev/null) || state=gone
      case "$state" in
        running/healthy/* | running/none/*) running=$((running + 1)) ;;
        exited/none/0) ;;
        *) all_ok=0 ;;
      esac
    done
    if ((all_ok && running > 0)); then
      code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "$HEALTH_URL" || true)
      case "$code" in 2??) return 0 ;; esac
    fi
    sleep 3
  done
  return 1
}

rollback() {
  set +e
  echo "::error::El despliegue de $SHA ha fallado en la fase '$PHASE'"
  restore_image_tags
  [ "$PHASE" = live ] || return 0
  compose_live logs --tail=60
  if [ -f "$BACKUP/source.ok" ]; then
    log "Volviendo al código anterior"
    rsync -a --checksum --delete "${RSYNC_EXCLUDES[@]}" "$BACKUP/source/" "$APP_DIR/"
  else
    echo "::warning::La copia del código no llegó a completarse; el código de $APP_DIR no se ha tocado"
  fi
  log "Arrancando la versión anterior"
  compose_live up -d --no-build
  if wait_healthy; then
    echo "::warning::Versión anterior restaurada y funcionando. Copia de datos: $BACKUP"
  else
    echo "::error::La versión anterior tampoco arranca. Revisar a mano; copia de datos en $BACKUP"
  fi
}

on_exit() {
  local rc=$?
  # Las traps no deben actuar en subshells, solo en el proceso principal.
  [ "$BASHPID" = "$$" ] || exit "$rc"
  trap - EXIT INT TERM HUP
  rm -f "$SRC/.env"
  if [ "$rc" -ne 0 ] && [ "$PHASE" != done ]; then
    rollback
  fi
  exit "$rc"
}
trap on_exit EXIT
# Cancelar el job (o su timeout) también pasa por on_exit y su vuelta atrás.
trap 'exit 143' INT TERM HUP

[ -d "$APP_DIR" ] || { echo "::error::No existe $APP_DIR"; exit 1; }
umask 077
mkdir -p "$BACKUP"
printf '%s\n' "$SHA" > "$BACKUP/commit.txt"
for v in ${BACKUP_VOLUMES:-}; do
  docker volume inspect "$v" > /dev/null || { echo "::error::No existe el volumen $v"; exit 1; }
done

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
# compose necesita el .env del servidor para interpolar variables; on_exit lo borra.
if [ -f "$APP_DIR/.env" ]; then install -m 600 "$APP_DIR/.env" "$SRC/.env"; fi
(cd "$SRC" && docker compose -p "$PROJECT" build)

PHASE=live
log "Parando $PROJECT"
compose_live stop

log "Copia de seguridad en $BACKUP"
uid_gid="$(id -u):$(id -g)"
tar_excludes=""
for e in ${BACKUP_EXCLUDE:-}; do tar_excludes="$tar_excludes --exclude=$e"; done
for v in ${BACKUP_VOLUMES:-}; do
  docker run --rm -v "$v:/v:ro" -v "$BACKUP:/b" alpine:3 \
    sh -c "tar -C /v -czf /b/volume-$v.tgz . && chown $uid_gid /b/volume-$v.tgz"
done
for p in ${BACKUP_PATHS:-}; do
  out="path-${p//\//_}.tgz"
  docker run --rm -v "$APP_DIR:/a:ro" -v "$BACKUP:/b" alpine:3 \
    sh -c "tar -C /a $tar_excludes -czf /b/$out $p && chown $uid_gid /b/$out"
done
mkdir -p "$BACKUP/source"
rsync -a "${RSYNC_EXCLUDES[@]}" "$APP_DIR/" "$BACKUP/source/"
touch "$BACKUP/source.ok"
ls -la "$BACKUP"

log "Sincronizando el código de $SHA en $APP_DIR"
# --checksum: a changed file with the same size and mtime must still be copied.
rsync -a --checksum --delete --itemize-changes "${RSYNC_EXCLUDES[@]}" "$SRC/" "$APP_DIR/" > "$BACKUP/rsync.log"
{ grep -v '^\.' "$BACKUP/rsync.log" || true; } | head -100

log "Arrancando"
compose_live up -d --no-build

log "Esperando a que esté sano ($HEALTH_URL)"
wait_healthy || { echo "::error::No está sano tras ${HEALTH_TIMEOUT}s"; exit 1; }
compose_live ps
PHASE=done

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
