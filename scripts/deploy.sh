#!/usr/bin/env bash
set -euo pipefail

image=${1:?Pass the release image digest}
if [[ ! "$image" =~ ^docker\.io/[a-z0-9_-]+/forward-progress@sha256:[a-f0-9]{64}$ ]]; then
  echo 'Expected a Forward Progress image pinned by digest.' >&2
  exit 1
fi

cd /opt/apps/forward-progress
umask 077
trap 'rm -f .compose.prod.yaml.next .release.env.next' EXIT
printf 'FORWARD_IMAGE=%s\n' "$image" > .release.env.next

candidate=(env "FORWARD_IMAGE=$image" docker compose --env-file .env -f .compose.prod.yaml.next)
"${candidate[@]}" config --quiet
"${candidate[@]}" pull app
"${candidate[@]}" run --rm --no-deps --workdir /app/apps/api app npm run db:migrate

if ! "${candidate[@]}" up -d --wait --wait-timeout 60 app; then
  echo 'The new release did not pass its local health check.' >&2
elif ! "${candidate[@]}" exec -T app node scripts/check-public-health.ts; then
  echo 'The new release did not pass its public HTTPS readiness check.' >&2
else
  mv .compose.prod.yaml.next compose.prod.yaml
  mv .release.env.next .release.env
  exit 0
fi

if [[ -f compose.prod.yaml && -f .release.env ]]; then
  env -u FORWARD_IMAGE docker compose --env-file .env --env-file .release.env \
    -f compose.prod.yaml up -d --wait --wait-timeout 60 app
else
  "${candidate[@]}" stop app
fi
exit 1
