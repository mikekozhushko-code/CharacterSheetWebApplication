#!/bin/bash
# Створює .env з .env.example, генерує випадкові SECRET_KEY/DB_PASSWORD
# і підставляє IP сервера в ALLOWED_HOSTS/CORS/FRONTEND_URL.
# Поля, які неможливо згенерувати (email-креденшли, Google Client ID),
# лишаються плейсхолдерами - їх треба заповнити вручну.
# Запускати з середини morning-star/: bash scripts/init_env.sh
set -euo pipefail

cd "$(dirname "$0")/.."

if [ -f .env ]; then
    echo ".env вже існує — нічого не роблю (видали файл вручну, якщо хочеш перегенерувати з нуля)."
    exit 0
fi

echo "Створюю .env з .env.example..."
cp .env.example .env

SECRET_KEY=$(openssl rand -base64 45 | tr -d '\n')
DB_PASSWORD=$(openssl rand -hex 16)
SERVER_IP=$(curl -s -4 ifconfig.me || hostname -I | awk '{print $1}')

sed -i "s|your-secret-key-here|${SECRET_KEY}|"                             .env
sed -i "s|your-db-password|${DB_PASSWORD}|"                                .env
sed -i "s|ALLOWED_HOSTS=.*|ALLOWED_HOSTS=localhost,127.0.0.1,${SERVER_IP}|" .env
sed -i "s|CORS_ALLOWED_ORIGINS=.*|CORS_ALLOWED_ORIGINS=http://${SERVER_IP}|" .env
sed -i "s|FRONTEND_URL=.*|FRONTEND_URL=http://${SERVER_IP}|"                .env

echo ""
echo "Готово! Згенеровано автоматично:"
echo "  SECRET_KEY, DB_PASSWORD          — випадкові"
echo "  ALLOWED_HOSTS / CORS_ALLOWED_ORIGINS / FRONTEND_URL — під IP: ${SERVER_IP}"
echo ""
echo "Залишилось заповнити вручну в .env:"
echo "  EMAIL_HOST_USER, EMAIL_HOST_PASSWORD, DEFAULT_FROM_EMAIL  — Gmail-адреса + App Password"
echo "  GOOGLE_CLIENT_ID                                         — коли з'явиться домен"
