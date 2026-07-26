#!/bin/bash
# Ідемпотентний деплой: перший запуск ставить Docker і генерує .env,
# кожен наступний — git pull + rebuild + restart.
# Запускати з середини morning-star/ на сервері: bash scripts/deploy.sh
set -euo pipefail

if [ "$EUID" -ne 0 ]; then SUDO="sudo"; else SUDO=""; fi

# ── Docker ────────────────────────────────────────────────────────────────
if ! command -v docker &> /dev/null; then
    echo "Docker не знайдено — встановлюю..."
    curl -fsSL https://get.docker.com | $SUDO sh
    $SUDO systemctl enable --now docker
fi

if ! docker compose version &> /dev/null; then
    echo "Docker Compose plugin не знайдено — встановлюю..."
    $SUDO apt-get update -qq
    $SUDO apt-get install -y docker-compose-plugin
fi

# ── Фаєрвол (тільки IP:port, без домену/SSL поки що) ────────────────────────
if command -v ufw &> /dev/null; then
    $SUDO ufw allow OpenSSH  > /dev/null 2>&1 || true
    $SUDO ufw allow 80/tcp   > /dev/null 2>&1 || true
    $SUDO ufw --force enable > /dev/null 2>&1 || true
fi

# ── .env: генеруємо один раз при першому деплої ─────────────────────────────
SERVER_IP=$(curl -s -4 ifconfig.me || hostname -I | awk '{print $1}')

if [ ! -f .env ]; then
    echo ".env не знайдено — створюю з .env.example і генерую секрети для IP ${SERVER_IP}..."
    cp .env.example .env
    SECRET_KEY=$(openssl rand -base64 45 | tr -d '\n')
    DB_PASSWORD=$(openssl rand -hex 16)
    sed -i "s|your-secret-key-here|${SECRET_KEY}|"                  .env
    sed -i "s|your-db-password|${DB_PASSWORD}|"                     .env
    sed -i "s|ALLOWED_HOSTS=.*|ALLOWED_HOSTS=localhost,127.0.0.1,${SERVER_IP}|" .env
    sed -i "s|CORS_ALLOWED_ORIGINS=.*|CORS_ALLOWED_ORIGINS=http://${SERVER_IP}|" .env
    echo "Готово. DEBUG лишається False (як у .env.example) — не вмикай на проді."
fi

# ── Код ──────────────────────────────────────────────────────────────────────
if [ -d .git ]; then
    echo "Оновлюю код (git pull)..."
    git pull --ff-only
fi

# ── Збірка і запуск ──────────────────────────────────────────────────────────
echo "Збираю образи..."
docker compose build

echo "Перезапускаю контейнери..."
docker compose up -d

echo "Прибираю старі образи..."
docker image prune -f > /dev/null

echo ""
echo "Готово! Сайт має бути доступний на: http://${SERVER_IP}"
