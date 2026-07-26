#!/bin/bash
set -e

# Вимикає автоконвертацію Unix-шляхів у Windows-шляхи в Git Bash (MSYS) —
# інакше "/app/media" перетворюється на "C:/Program Files/Git/app/media" і т.п.
export MSYS_NO_PATHCONV=1

# Завжди працюємо від кореня проєкту, незалежно від того, звідки викликали скрипт
cd "$(dirname "$0")/.."

# Підтягуємо DB_USER/DB_NAME з .env проєкту, а не покладаємось на те, що вони
# випадково експортовані в поточному шелі.
if [ -f .env ]; then
    set -a
    source .env
    set +a
fi

BACKUP_DIR="./backups"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
SQL_FILE="$BACKUP_DIR/backup_$TIMESTAMP.sql"
MEDIA_FILE="$BACKUP_DIR/media_$TIMESTAMP.tar.gz"

mkdir -p "$BACKUP_DIR"

echo "1/2 Створюємо бекап бази даних..."
docker compose exec -T db pg_dump \
    -U "${DB_USER:-postgres}" \
    "${DB_NAME:-morningstar}" > "$SQL_FILE"
echo "    БД збережено: $SQL_FILE"

echo "2/2 Створюємо бекап медіафайлів (аватарки, карти тощо)..."
docker compose exec -T backend tar czf - -C /app/media . > "$MEDIA_FILE"
echo "    Медіа збережено: $MEDIA_FILE"

echo ""
echo "Готово! Пара файлів для відновлення:"
echo "  $SQL_FILE"
echo "  $MEDIA_FILE"
