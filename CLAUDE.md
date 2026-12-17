# Marchando

Repo **público**: no subas nunca secretos, datos reales ni `.env`. Ver README.md y AGENTS.md.
Comprobaciones: las de `.github/workflows/ci.yml` (lint, typecheck, tests, build, e2e).

## Producción

- Servidor: `~/docker/marchando` (proyecto compose `marchando`: db, api, web), puerto local 8083,
  salud en `/api/health`.
- Datos: volumen `marchando_marchando-db-data` (Postgres). Copia en
  `~/deploy-backups/marchando/<fecha>/` en cada despliegue.
- `.env` solo existe en el servidor (JWT_SECRET, contraseñas).
- Los workflows de PRs de otras personas necesitan aprobación manual: hay un runner en el
  servidor y no debe ejecutar código ajeno.

## Flujo de trabajo: git + despliegue automático

Este repo se despliega solo. **No se despliega a mano** (nada de subir `.tgz`, `scp` ni
`docker compose up` por SSH): eso deja el servidor distinto de GitHub.

1. Al empezar (sea cual sea el PC o el chat): `git fetch` y `gh pr list`, por si hay
   trabajo a medias de otra sesión. Si lo hay, continúa en esa rama.
2. Trabaja en una rama desde `main` actualizado: `feat/…`, `fix/…`, `chore/…`.
   Nunca hagas commit directo en `main`.
3. Commits pequeños con Conventional Commits en español (`feat: …`, `fix: …`) y
   `git push -u origin <rama>` a menudo: lo que no está en GitHub se pierde al cambiar de PC.
4. Abre el PR con `gh pr create` y una descripción que sirva a la siguiente sesión
   (qué cambia, por qué, qué falta). CI pasa los tests en GitHub.
5. El usuario revisa y hace merge. Haz merge tú solo si te lo pide expresamente.
6. Merge a `main` → CI → workflow **Deploy** en el runner del servidor. Seguimiento:
   `gh run list --workflow Deploy` y `gh run watch <id>`.

Si el despliegue falla, el script vuelve solo a la versión anterior. Para deshacer un
cambio ya desplegado: `git revert` en una rama y PR (o, si es urgente, en `main`).
Detalles del servidor y de los runners: repo `BVE92/servidor`.
