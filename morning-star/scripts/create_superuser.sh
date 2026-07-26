#!/bin/bash
set -e

echo "Створення суперкористувача Django..."
docker compose exec backend python manage.py createsuperuser
