#!/usr/bin/env bash
# Tarik kode terbaru dari GitHub lalu deploy ke server Ubuntu.
# Pemakaian: ./deploy.sh
# Variabel opsional: DEPLOY_BRANCH (default main), APP_DOMAIN (default _),
# DEPLOY_REPO (default https://github.com/sekolahislammumtaz/akunting.git).

set -euo pipefail

APP_NAME="akunting"
APP_PORT="3014"
APP_BIND="0.0.0.0"
BRANCH="${DEPLOY_BRANCH:-main}"
SERVER_NAME="${APP_DOMAIN:-_}"
REPO_URL="${DEPLOY_REPO:-https://github.com/sekolahislammumtaz/akunting.git}"
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

log() { printf '\n==> %s\n' "$*"; }
fail() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }

cd "$APP_DIR"

# --- 1. Prasyarat ---
command -v node >/dev/null 2>&1 || fail "Node.js belum terpasang."
command -v npm >/dev/null 2>&1 || fail "npm belum terpasang."
command -v git >/dev/null 2>&1 || fail "git belum terpasang."

NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
if [ "$NODE_MAJOR" -lt 22 ]; then
  fail "Butuh Node.js 22 atau lebih baru karena aplikasi memakai node:sqlite. Versi sekarang: $(node -v)"
fi

if ! command -v pm2 >/dev/null 2>&1; then
  log "PM2 belum ada, memasang lewat npm global"
  sudo npm install -g pm2
fi

# --- 2. Pull dari GitHub ---
# Server bisa saja hanya punya salinan zip skrip ini, tanpa .git.
if [ ! -d "$APP_DIR/.git" ]; then
  log "Belum ada repo git di $APP_DIR, mengambil salinan dari $REPO_URL"
  TMP_DIR="$(mktemp -d)"
  trap 'rm -rf "$TMP_DIR"' EXIT
  git clone --branch "$BRANCH" "$REPO_URL" "$TMP_DIR/repo"
  # deploy.sh diganti lewat mv supaya inode skrip yang sedang berjalan tetap hidup.
  tar -C "$TMP_DIR/repo" --exclude=./deploy.sh -cf - . | tar -C "$APP_DIR" -xf -
  cp -a "$TMP_DIR/repo/deploy.sh" "$APP_DIR/deploy.sh.new"
  mv -f "$APP_DIR/deploy.sh.new" "$APP_DIR/deploy.sh"
  rm -rf "$TMP_DIR"
  trap - EXIT
fi

log "Menarik kode dari origin/$BRANCH"
git fetch origin "$BRANCH"
git checkout "$BRANCH"
git pull --ff-only origin "$BRANCH"

# --- 3. Dependensi dan build ---
log "Memasang dependensi"
npm ci

log "Menjalankan build bila ada"
npm run build --if-present

# --- 4. SESSION_SECRET ---
# Sesi HMAC butuh secret tetap, kalau tidak semua sesi hangus tiap restart.
if [ ! -f .env ]; then
  log "Membuat .env dengan SESSION_SECRET acak"
  umask 077
  printf 'SESSION_SECRET=%s\n' "$(node -e 'process.stdout.write(require("node:crypto").randomBytes(32).toString("hex"))')" > .env
fi

set -a
# shellcheck disable=SC1091
. ./.env
set +a

# --- 5. PM2 ---
log "Menjalankan aplikasi lewat PM2 dengan nama $APP_NAME"
HOST="$APP_BIND" PORT="$APP_PORT" pm2 startOrReload ecosystem.config.cjs --update-env
pm2 save
pm2 describe "$APP_NAME" >/dev/null || fail "PM2 gagal menjalankan $APP_NAME."

log "Menunggu aplikasi siap di 127.0.0.1:$APP_PORT"
READY=0
for _ in $(seq 1 30); do
  if curl -fsS -o /dev/null "http://127.0.0.1:$APP_PORT/"; then
    READY=1
    break
  fi
  sleep 1
done
[ "$READY" -eq 1 ] || fail "Aplikasi tidak merespons di port $APP_PORT. Cek: pm2 logs $APP_NAME"
log "Aplikasi siap"

# --- 6. UFW ---
# Dijalankan sebelum Nginx supaya port aplikasi tetap terbuka walau Nginx gagal.
if command -v ufw >/dev/null 2>&1; then
  log "Membuka port $APP_PORT/tcp dan 80/tcp di UFW"
  sudo ufw allow "$APP_PORT/tcp" comment "$APP_NAME app"
  sudo ufw allow 80/tcp comment "nginx http"
else
  log "UFW tidak ditemukan, langkah firewall dilewati"
fi

# --- 7. Nginx ---
NGINX_CONFIG="$(
  cat <<EOF
server {
    listen 80;
    listen [::]:80;
    server_name $SERVER_NAME;

    client_max_body_size 20m;

    location / {
        proxy_pass http://127.0.0.1:$APP_PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 120s;
    }
}
EOF
)"

if [ -d /etc/nginx/sites-available ]; then
  log "Menulis konfigurasi Nginx /etc/nginx/sites-available/$APP_NAME"
  printf '%s\n' "$NGINX_CONFIG" | sudo tee "/etc/nginx/sites-available/$APP_NAME" >/dev/null
  sudo ln -sfn "/etc/nginx/sites-available/$APP_NAME" "/etc/nginx/sites-enabled/$APP_NAME"
  sudo nginx -t
  sudo systemctl reload nginx
elif [ -d /www/server/panel/vhost/nginx ]; then
  log "Menulis konfigurasi Nginx panel /www/server/panel/vhost/nginx/$APP_NAME.conf"
  printf '%s\n' "$NGINX_CONFIG" | sudo tee "/www/server/panel/vhost/nginx/$APP_NAME.conf" >/dev/null
  sudo /www/server/nginx/sbin/nginx -t
  sudo systemctl reload nginx
else
  log "PERINGATAN: direktori konfigurasi Nginx tidak dikenali, langkah Nginx dilewati"
fi

log "Deploy selesai. Aplikasi berjalan di http://$APP_BIND:$APP_PORT"
