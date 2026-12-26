#!/usr/bin/env bash
# Vérifie que scripts/bd ne peut rien envoyer sur le réseau. Usage : bash scripts/bd.test.sh
set -euo pipefail
cd "$(dirname "$0")/.."
ko() { echo "KO : $1"; exit 1; }
# 1. l'enveloppe fonctionne, et seule l'interface locale y existe
BD_BIN=/bin/true scripts/bd || ko enveloppe
[ "$(BD_BIN=cat scripts/bd /proc/net/dev | tail -n +3 | cut -d: -f1 | tr -d ' ')" = lo ] || ko reseau
for v in BD_DISABLE_METRICS=1 DO_NOT_TRACK=1 BD_DOLT_LOCAL_ONLY=1 \
  GIT_AUTHOR_EMAIL=bedenator@localhost GIT_COMMITTER_EMAIL=bedenator@localhost; do
  BD_BIN=env scripts/bd | grep -qx "$v" || ko "$v"; done
for v in GITHUB_TOKEN ANTHROPIC_API_KEY LINEAR_API_KEY JIRA_API_TOKEN; do
  if env "$v=secret" BD_BIN=env scripts/bd | grep -q "^$v="; then ko "$v transmis"; fi; done
# sans unshare utilisable, bd n'est pas lancé du tout
faux=$(mktemp -d); trap 'rm -rf "$faux"' EXIT
printf '#!/bin/sh\nexit 1\n' > "$faux/unshare"; chmod +x "$faux/unshare"
if sortie=$(PATH="$faux:$PATH" BD_BIN=/bin/echo scripts/bd lance); then ko 'repli sans unshare'; fi
[ -z "$sortie" ] || ko 'bd lancé sans unshare'
# 2. réglages
for r in 'dolt.local-only: true' 'dolt.auto-push: false' 'backup.enabled: false' 'no-git-ops: true'; do
  grep -qx "$r" .beads/config.yaml || ko "$r"; done
# 3. git suit l'export et les réglages, rien d'autre
# seul le .gitignore du projet compte : info/exclude (écrit par --stealth) n'existe que sur cette machine
suivis() { git ls-files -co --exclude-from=.gitignore -- "$@" | sort; }
[ "$(suivis .beads)" = $'.beads/config.yaml\n.beads/issues.jsonl' ] || ko 'fichiers suivis dans .beads'
[ -z "$(suivis .beads.gate.lock)" ] || ko '.beads.gate.lock non ignoré'
git check-ignore -q .beads/embeddeddolt/x || ko 'base suivie par git'
# aucune adresse e-mail personnelle dans l'export
[ -s .beads/issues.jsonl ] || ko 'export absent'
if grep -oE '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+' .beads/issues.jsonl | grep -qvx 'bedenator@localhost'; then ko "adresse e-mail dans l'export"; fi
# ni nom de personne : le dépôt est public
scripts/bd export -o .beads/issues.jsonl >/dev/null || ko 'bd export'
if grep -oE '"(created_by|assignee|owner|author|actor)":"[^"]*"' .beads/issues.jsonl | grep -qvE ':"(bedenator|bedenator@localhost|)"$'; then ko "nom dans l'export"; fi
# 4. beads répond et ne connaît aucun dépôt distant
scripts/bd list >/dev/null || ko 'bd list'
distant=$(scripts/bd config get sync.remote) || ko 'bd config get'
if grep -qE '://|@' <<<"$distant"; then ko 'dépôt distant'; fi
distants=$(scripts/bd dolt remote list) || ko 'bd dolt remote list'
[ "$distants" = 'No remotes configured.' ] || ko 'dépôt distant dolt'
