# Git Flow и релизный процесс StudyBuddy

## Ветки
- `main` — production. Только merge из `release/*` и `hotfix/*`.
- `develop` — интеграционная ветка.
- `feature/<краткое-описание>` — новая функциональность (от `develop`).
- `bugfix/<краткое-описание>` — исправления (от `develop`).
- `release/<semver>` — подготовка релиза (от `develop`).
- `hotfix/<semver>` — срочное исправление production (от `main`).

## Коммиты (Conventional Commits)
`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`, `ci:`
Пример: `feat(auth): add JWT refresh`

## Pull Request
- Любое изменение — через PR.
- `develop`: 1 approve + зелёный CI.
- `main`: 2 approve (или 1 при малой команде) + зелёный CI + только из `release/*` / `hotfix/*`.
- Стратегия merge: Squash and merge для `feature/*`, Merge commit для `release/*`.

## Конфигурации
- Секреты только в GitHub Secrets / Variables.
- `.env` не коммитится, только `.env.example`.
- Окружения: local, staging, production — разные БД и SMTP.

## Релизы (SemVer)
- `v1.0.0` — MVP.
- `v1.1.0` — новая функциональность.
- `v1.0.1` — hotfix.
- Перед релизом: обновить `CHANGELOG.md`, создать тег на `main`.
- Rollback: предыдущий Docker-образ/тег; миграции — только с бэкапом.

## Hotfix
1. Ветка `hotfix/x.y.z` от `main`.
2. PR в `main`, после merge — обязательный обратный PR `main` → `develop`.