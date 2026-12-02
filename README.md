# AI News

Агрегатор новостей об ИИ и популярных AI-репозиториев GitHub. 30 источников: блоги AI-компаний, tech-медиа, комьюнити разработчиков, Хабр. Сайт статический и живёт на GitHub Pages. Наполняет его агент на **Claude Code по вашей подписке**, без API-ключа Anthropic.

```
cron в GitHub Actions (раз в 6 ч) → node collect.mjs → claude -p (подписка) → docs/data.json → GitHub Pages
```

## Как устроено

1. `collect.mjs` (Node 20+, без зависимостей) забирает источники из `config.json`: RSS/Atom, Hacker News, HF Daily Papers и страницы без RSS (Anthropic, Meta AI). Ещё он ищет AI-репозитории на GitHub в четырёх категориях: новые за 30 дней и популярные.
2. Новые материалы уходят в `claude -p`. Claude отбирает то, что про ИИ, ставит тему и важность, переводит на `ru`/`en` и пишет сводку дня.
3. Результат пишется в `docs/data.json`, его читает сайт. В `state.json` хранится, что уже обработано.
4. `docs/index.html` — сам сайт: сводка; новости с фильтрами по источнику, теме, периоду и поиском; репозитории с фильтром категорий; переключатель «Оригинал / RU / EN».

Claude запускается без инструментов, MCP-серверов, хуков и плагинов (`--tools "" --safe-mode --strict-mcp-config`), поэтому текст из лент для него только данные. `ANTHROPIC_API_KEY` и `ANTHROPIC_AUTH_TOKEN` убираются из окружения: вызов всегда идёт через подписку.

## Запуск локально

Нужны Node 20+ и Claude Code с входом в аккаунт с подпиской (`claude`, затем `/login`).

```bash
node collect.mjs
```

```bash
python3 -m http.server -d docs 8000
```

Сайт откроется на http://localhost:8000. За один запуск Claude обрабатывает до 160 новых материалов, остальные дойдут в следующих запусках. Проверка парсера: `node collect.mjs --test`.

## Публикация на GitHub Pages

1. Запушьте проект в репозиторий на GitHub.
2. Получите токен подписки. Нужен план Pro, Max, Team или Enterprise, токен действует год:
   ```bash
   claude setup-token
   ```
3. Settings → Secrets and variables → Actions → **New repository secret**, имя `CLAUDE_CODE_OAUTH_TOKEN`.
4. Settings → Pages → Source: **GitHub Actions**.
5. Actions → collect → **Run workflow**. Дальше сбор и деплой идут сами каждые 6 часов.

По умолчанию используется модель вашего аккаунта. Другую можно задать переменной репозитория `CLAUDE_MODEL`, например `sonnet`.

## Чья подписка тратится

- Посетители сайта Claude не вызывают: они читают готовый `data.json`, и их число на расход не влияет.
- Тратится подписка владельца токена, и только на запуски по расписанию: от 1 до 6 вызовов `claude -p` за запуск.
- Форк работает на своей подписке: секреты в форки не копируются, владелец форка добавляет свой `CLAUDE_CODE_OAUTH_TOKEN`.
- Тратить подписку посетителей через сайт («войти через Claude») нельзя: Anthropic запрещает сторонним приложениям вход через claude.ai и запросы от имени чужих подписок.

Токен `claude setup-token` Anthropic документирует для CI и скриптов. При этом подписка рассчитана на обычное личное использование, а для сервисов и продуктов Anthropic предлагает API-ключи. Подробности: [Legal and compliance](https://code.claude.com/docs/en/legal-and-compliance), [Authentication](https://code.claude.com/docs/en/authentication).

## Настройка

Всё в `config.json`:

- `langs` — языки перевода и сводки.
- `sources` — источники новостей. `group`: `company`, `media`, `community` или `ru`. Типы:
  - без `type` — RSS или Atom по адресу `url`;
  - `"type": "page"` — страница без RSS. При первом запуске ссылки на ней запоминаются, потом новостью считается каждая новая ссылка. Работает, только если ссылки есть в HTML страницы (без JS-рендеринга);
  - `"type": "hn"` с `minPoints` — Hacker News; `"type": "hf"` с `top` — Hugging Face Daily Papers.
- `repoCategories` — категории репозиториев: название → темы GitHub через `OR`. Поиск GitHub разрешает не больше 5 `OR`, то есть до 6 тем.

## Ограничения

- Reddit и VentureBeat блокируют автоматические запросы, поэтому не подключены.
- В публичных репозиториях GitHub отключает cron после 60 дней без активности. Если это случилось, включите workflow во вкладке Actions.
