#!/usr/bin/env bash
# One-time: upload the release signing key to GitHub Actions secrets so CI builds a release-signed
# APK + Play Store bundle that always installs over the previous version. Run it yourself from the
# repo root:   bash scripts/set-signing-secrets.sh
# The key itself stays in C:\Users\ANSH\bisaat-signing (never in the repo).
set -euo pipefail
DIR="${BISAAT_SIGNING_DIR:-/c/Users/ANSH/bisaat-signing}"
REPO="${BISAAT_REPO:-Maverick-Ansh/bisaat}"
PW="$(sed -n 's/^password (store and key): //p' "$DIR/KEY-INFO.txt")"
[ -n "$PW" ] || { echo "no password found in $DIR/KEY-INFO.txt"; exit 1; }
base64 -w0 "$DIR/bisaat-release.jks" | gh secret set BISAAT_KEYSTORE_B64 -R "$REPO"
printf '%s' "$PW" | gh secret set BISAAT_KEYSTORE_PASSWORD -R "$REPO"
printf '%s' "$PW" | gh secret set BISAAT_KEY_PASSWORD -R "$REPO"
printf 'bisaat' | gh secret set BISAAT_KEY_ALIAS -R "$REPO"
gh secret list -R "$REPO"
echo "Done. The next tag builds a release-signed APK (uninstall the debug build once before installing it)."
