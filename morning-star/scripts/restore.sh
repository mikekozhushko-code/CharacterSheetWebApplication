#!/bin/bash
set -e

# Вимикає автоконвертацію Unix-шляхів у Windows-шляхи в Git Bash (MSYS) —
# інакше "/app/media" перетворюється на "C:/Program Files/Git/app/media" і т.п.
export MSYS_NO_PATHCONV=1

SQL_FILE=$1

if [ -z "$SQL_FILE" ]; then
    echo "❌ Вкажи файл бекапу бази даних:"
    echo "   bash scripts/restore.sh backups/backup_20260628_144538.sql"
    exit 1
fi

if [ ! -f "$SQL_FILE" ]; then
    echo "❌ Файл не знайдено: $SQL_FILE"
    exit 1
fi

# Резолвимо шлях в абсолютний ДО того, як перейдемо в інший каталог —
# інакше відносний шлях (../backups/...) зламається після cd.
SQL_FILE="$(cd "$(dirname "$SQL_FILE")" && pwd)/$(basename "$SQL_FILE")"

# Шукаємо пару медіа-бекапу з тим самим таймстампом (media_<timestamp>.tar.gz)
TIMESTAMP=$(basename "$SQL_FILE" .sql | sed 's/^backup_//')
MEDIA_FILE="$(dirname "$SQL_FILE")/media_$TIMESTAMP.tar.gz"

# Завжди працюємо від кореня проєкту, незалежно від того, звідки викликали скрипт
cd "$(dirname "$0")/.."

# Підтягуємо DB_USER/DB_NAME з .env проєкту, а не покладаємось на те, що вони
# випадково експортовані в поточному шелі.
if [ -f .env ]; then
    set -a
    source .env
    set +a
fi

DB_USER_="${DB_USER:-postgres}"
DB_NAME_="${DB_NAME:-morningstar}"

echo "⚠️  Відновлення бази з: $SQL_FILE"
if [ -f "$MEDIA_FILE" ]; then
    echo "    + медіафайли з:   $MEDIA_FILE"
else
    echo "    (медіа-бекап $MEDIA_FILE не знайдено — файли відновлені не будуть, лишаться поточні)"
fi
echo ""
echo "⚠️  ПОТОЧНІ дані бази будуть ПОВНІСТЮ ВИДАЛЕНІ і замінені вмістом бекапу."
echo "    Перед цим автоматично зробимо страховий бекап поточного стану."
read -r -p "Введи 'yes' щоб продовжити: " CONFIRM
CONFIRM="${CONFIRM%$'\r'}"  # прибираємо \r, якщо ввід прийшов з Windows-джерела (CRLF)
if [ "$CONFIRM" != "yes" ]; then
    echo "Скасовано."
    exit 0
fi

echo ""
echo "0/5 Переконуюсь, що контейнери запущені..."
docker compose up -d db backend
sleep 3

echo "1/5 Страховий бекап поточного стану..."
SAFETY_TS=$(date +"%Y%m%d_%H%M%S")
mkdir -p backups
docker compose exec -T db pg_dump -U "$DB_USER_" "$DB_NAME_" > "backups/pre_restore_safety_$SAFETY_TS.sql"
docker compose exec -T backend tar czf - -C /app/media . > "backups/pre_restore_safety_media_$SAFETY_TS.tar.gz"
echo "    Збережено: backups/pre_restore_safety_$SAFETY_TS.sql (+ media)"

echo "2/5 Зупиняю backend..."
docker compose stop backend

echo "3/5 Очищую поточну схему БД..."
docker compose exec -T db psql -U "$DB_USER_" -d "$DB_NAME_" -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;" > /dev/null

echo "4/5 Відновлюю базу даних (падає одразу при першій реальній помилці)..."
# ON_ERROR_STOP=1 — на відміну від старої версії скрипта, тепер справжня помилка
# зупинить відновлення й поверне ненульовий код замість тихого продовження.
# ВАЖЛИВО: цей файл читається байт-в-байт через `<` всередині bash — ніколи не
# передавай дамп через PowerShell-пайп (Get-Content | ...), це ламає кирилицю.
docker compose exec -T db psql -U "$DB_USER_" -d "$DB_NAME_" -v ON_ERROR_STOP=1 < "$SQL_FILE"

echo ""
echo "Запускаю backend (застосує нові міграції автоматично)..."
docker compose up -d backend
sleep 3

if [ -f "$MEDIA_FILE" ]; then
    echo "5/5 Відновлюю медіафайли..."
    # НЕ чистимо /app/media перед розпаковкою: розпаковуємо архів поверх
    # поточних файлів. Якщо цього не робити (як раніше — з find -delete),
    # усе, що завантажили ПІСЛЯ бекапу (наприклад, table images гравців),
    # видаляється безповоротно, хоч бекап тут ні до чого. Мінус такого
    # підходу — файли, видалені з БД між бекапом і рестором, лишаться
    # сиротами на диску, але це набагато безпечніше за втрату свіжих даних.
    docker compose exec -T backend tar xzf - -C /app/media < "$MEDIA_FILE"
else
    echo "5/5 Медіа-бекап не знайдено, пропускаю (поточні медіафайли лишаються як є)."
fi

echo ""
echo "Перевірка результату:"
docker compose exec -T db psql -U "$DB_USER_" -d "$DB_NAME_" -c \
    "SELECT (SELECT count(*) FROM accounts_customuser) AS users, (SELECT count(*) FROM characters_character) AS characters, (SELECT count(*) FROM table_gamesession) AS sessions;"

echo "Готово! Якщо щось пішло не так — страховий бекап лежить у backups/pre_restore_safety_$SAFETY_TS.sql"
