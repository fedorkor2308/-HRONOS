# Chronos

Учебный проект: веб-календарь и планировщик (frontend + backend) на React, Node.js и MongoDB, запускается через Docker.

Пользователь регистрируется, получает основной календарь, создаёт свои календари и события трёх типов (встреча, напоминание, задача), делится календарями с другими людьми и приглашает их по email.

## Технологии

| Что | Чем |
|---|---|
| Тип приложения | Веб (браузер на компьютере, планшете, телефоне) |
| Frontend | React + React Router, сборка Vite |
| Backend | Node.js + Express |
| База данных | MongoDB |
| Работа с БД | Mongoose |
| Авторизация | bcrypt (хеш пароля) + JWT (токен) |
| Почта | Nodemailer (для разработки — тестовый SMTP: Ethereal / Mailtrap) |
| Запуск | Docker + Docker Compose: frontend, backend и mongo в отдельных контейнерах |
| Архитектура | Клиент–сервер, REST API; на сервере слои routes → controllers → services → models |
| Стиль кода | ESLint (Airbnb) + Prettier |

## MVP (Act: Basic, обязательно)

- Регистрация и вход
- Основной календарь создаётся автоматически при регистрации, его нельзя удалить или скрыть
- Дополнительные календари: создать, переименовать, описание, цвет, скрыть, удалить
- Встроенный календарь национальных праздников (внешний API)
- События трёх типов: `arrangement` (встреча, с длительностью по умолчанию), `reminder` (напоминание), `task` (задача)
- Создание события двумя способами: кликом по пустой клетке без перехода и через отдельную страницу
- Совместный доступ к календарю, у каждого участника свой цвет событий
- Приглашения по email: в календарь и на событие
- Права участников (роли owner / editor / viewer)
- Виды: неделя (с номером недели), месяц, год
- Поиск событий и фильтры по типу и календарю
- Превью события по клику, отображение по длительности
- Валидация всех полей, обработка ошибок, адаптивная вёрстка
- Docker: frontend и backend в своих контейнерах, всё поднимается одной командой

## Возможные фичи (Act: Creative, только после Basic)

- Email-уведомления о событиях
- Возможность поделиться отдельным событием
- Дополнительные виды: день, список (agenda), «мои задачи»
- Push-уведомления в браузере
- Чат внутри общего события
- Метки (категории) событий: работа, дом и т. д.
- Тёмная тема и кастомизация интерфейса
- Смена языка интерфейса


## Git-ветки и workflow

Используем упрощённый git-flow. Он нужен, чтобы трое работали параллельно и не ломали код друг другу.

### Основные ветки

- **`main`**
  - Стабильная ветка.
  - Здесь только версии, которые можно показывать проверяющим.
  - Никто не коммитит напрямую в `main`. Изменения попадают сюда только через Pull Request из `develop` (или из `hotfix/...`, если нашли критичный баг).
- **`develop`**
  - Основная ветка разработки. **На GitHub она стоит веткой по умолчанию**, поэтому новые PR сами открываются в неё.
  - Все новые задачи сначала попадают в `develop`.
  - Напрямую в `develop` тоже не пушим, только через Pull Request.

### Рабочие ветки

Для каждой задачи создаётся отдельная ветка от `develop`.

Формат имени: `<тип>/issue-<номер>-<коротко-через-дефис>`, латиницей, маленькими буквами.

| Тип | Когда | Пример |
|---|---|---|
| `feature/` | новая функция | `feature/issue-6-authentication` |
| `fix/` | исправление ошибки в `develop` | `fix/issue-31-week-number-sunday` |
| `docs/` | документация | `docs/issue-3-api-contract` |
| `chore/` | настройка, Docker, зависимости | `chore/issue-2-docker-compose` |
| `hotfix/` | срочное исправление в `main` | `hotfix/login-crash` |

Для задач **(shared)** добавляем часть: `feature/issue-14-events-backend` и `feature/issue-14-events-frontend`.

⚠ **Важно:** не создавайте ветки с названием просто `feature`, `fix` или `hotfix`. У ветки всегда конкретное имя задачи.

### Как работать с веткой задачи

1. Обновить `develop`:

```bash
git switch develop
git pull
```

2. Создать ветку для своей задачи:

```bash
git switch -c feature/issue-6-authentication
```

3. Писать код и делать коммиты (добавляйте конкретные файлы, а не всё подряд):

```bash
git status
git add путь/к/файлу
git commit -m "feat(auth): add login endpoint"
git push -u origin feature/issue-6-authentication   # первый раз
git push                                             # дальше
```

4. Каждое утро и перед открытием PR подтянуть свежий `develop` в свою ветку:

```bash
git switch develop
git pull
git switch feature/issue-6-authentication
git rebase develop
git push --force-with-lease
```

5. На GitHub открыть Pull Request **`feature/...` → `develop`**, в описании написать `Closes #6`.
6. После ревью и проверки автор сливает PR кнопкой **Squash and merge** и удаляет ветку.
7. Вернуться в `develop` и удалить локальную ветку:

```bash
git switch develop
git pull
git branch -d feature/issue-6-authentication
```

### Релиз: `develop` → `main`

Когда несколько задач готовы и всё стабильно (например, в конце цикла или перед показом):

1. Ответственный за инфраструктуру поднимает `develop` через `docker compose up` на чистой базе и проходит путь пользователя.
2. Открывает Pull Request **`develop` → `main`**, все трое смотрят.
3. Сливает кнопкой **Create a merge commit** (не squash), чтобы истории `main` и `develop` не расходились.

### Hotfix-ветки

Нужны редко, но для полноты:

- Создаются от `main`, если в стабильной версии нашли критичный баг: `hotfix/<что-чиним>`.
- PR `hotfix/...` → `main`.
- После слияния обязательно влить `main` обратно в `develop` (PR `main` → `develop`), чтобы исправление было и в текущей разработке.

### ❗ Коротко

1. Не пушим ни в `main`, ни в `develop`. Работаем через ветки задач.
2. Любая задача начинается с ветки от свежего `develop`.
3. Закончил задачу → Pull Request `feature/...` → `develop` с `Closes #N`.
4. Когда всё стабильно → релиз `develop` → `main`.

---

## Коммиты

Формат [Conventional Commits](https://www.conventionalcommits.org/ru/v1.0.0/): `<тип>(<область>): <что сделано>`

- **тип:** `feat`, `fix`, `docs`, `test`, `refactor`, `style`, `chore`
- **область:** `auth`, `events`, `calendar`, `docker`, `readme`…
- язык (английский или русский) выбираем один на всю команду

```
feat(events): add default duration for arrangements
fix(calendar): show ISO week number in week view
test(auth): cover login with wrong password
docs(readme): add docker run steps
chore(docker): add mongo volume
```

Один коммит = одно логическое изменение. Сообщения `fix`, `update`, `asdf`, `правки` не принимаются на ревью.

---

## Pull Request и ревью

- PR маленький: до ~300 строк изменений. Большую задачу разбейте на несколько.
- Заполните шаблон: `Closes #N`, что сделано, как проверить, скриншот для интерфейса.
- Нужно минимум **одно одобрение** другого участника. Сливает автор после одобрения.
- Ревьюер отвечает в течение **одного дня**: зависший PR — главный источник конфликтов.
- Ревьюер проверяет: запускается ли локально, есть ли валидация и обработка ошибок, понятны ли имена, нет ли секретов и лишних файлов, проходят ли линтер и тесты.
- Незаконченную работу можно открыть как **Draft PR**, чтобы команда видела, над чем вы работаете.

---

## Как работать с задачами (Issues) и доской

1. Каждый Issue = одна конкретная задача. Метки: `backend`, `frontend`, `infra`, `docs`, `basic`, `creative`, `bug`.
2. Для каждой задачи создаётся своя ветка: `feature/issue-<номер>-<коротко>`, например `feature/issue-6-authentication`, `feature/issue-11-month-view`.
3. В описании Pull Request пишем `Closes #<номер>`. Это:
   - привязывает PR к задаче;
   - закрывает Issue после слияния;
   - переносит задачу в колонку «Done» на доске GitHub Projects.

> `Closes #N` закрывает Issue автоматически, только когда PR сливается в ветку по умолчанию. Поэтому `develop` и стоит веткой по умолчанию.

Доска GitHub Projects: «To do» → «In progress» → «Review» → «Done». Взяли задачу: назначьте себя и перетащите в «In progress».

Короткий созвон 10–15 минут раз в 1–2 дня: что сделал, что дальше, где застрял.

---

## Как не получать конфликты

Конфликт появляется, когда двое меняют одни и те же строки одного файла.

1. **Работайте в своей зоне.** Backend — `backend/`, frontend — `frontend/`, инфраструктура — корень, `docs/`, `.github/`.
2. **Общие файлы** (`docker-compose.yml`, `.env.example`, `package.json`, `backend/src/app.js`, `frontend/src/App.jsx`, конфиги ESLint и Prettier) меняйте отдельным маленьким PR и предупреждайте в чате. Чтобы их почти не трогать, в первом цикле каркас сразу подключает все роуты и страницы как заглушки.
3. **Подтягивайте `develop` каждый день** (`git rebase develop`). Маленький конфликт сегодня проще огромного через неделю.
4. **Короткие ветки.** Не держите ветку дольше 3 дней без слияния.
5. **Маленькие PR и быстрое ревью.**
6. **Одно форматирование на всех (Prettier)** и «Format on Save» в редакторе. Иначе каждый коммит меняет отступы во всём файле.
7. **`package-lock.json` руками не правьте.** Пакеты ставьте только через `npm install имя-пакета`.
8. **Сначала контракт API в `docs/api.md`, потом код.** Тогда backend и frontend работают параллельно, frontend пока на тестовых данных.
9. **Одинаковые окончания строк** обеспечивает `.gitattributes`, поэтому Windows и macOS не «меняют» весь файл.

## Что делать, если конфликт всё-таки случился

Конфликт — это просто вопрос Git «какой вариант оставить?».

```bash
git status          # покажет файлы с конфликтом ("both modified")
```

В файле спорное место выглядит так:

```
<<<<<<< HEAD
код из develop
=======
ваш код
>>>>>>> feat(auth): add login endpoint
```

1. Оставьте нужный вариант (или объедините оба) и **удалите строки-маркеры** `<<<<<<<`, `=======`, `>>>>>>>`. В VS Code есть кнопки «Accept Current / Incoming / Both».
2. Проверьте, что код запускается.
3. Продолжите:

```bash
git add путь/к/файлу
git rebase --continue      # повторяйте, пока rebase не закончится
git push --force-with-lease
```

Запутались — всё отменяется одной командой: `git rebase --abort`.

**Если вместо rebase вы делали `git merge develop`:** после правки файлов `git add` → `git commit` → `git push`. Отменить: `git merge --abort`.

**Конфликт в `package-lock.json`:** не разбирайте руками. Сначала решите конфликт в `package.json` (если есть), затем:

```bash
git checkout --ours package-lock.json   # при rebase "ours" — версия из develop
npm install                              # npm допишет ваши пакеты
git add package-lock.json
git rebase --continue
```

**Конфликт в чужом коде:** не угадывайте, напишите автору и разберите вместе.

---

## Защита веток

Настраивает владелец репозитория один раз.

**Settings → General:**
- Default branch: **`develop`**
- Pull Requests: ✅ Allow squash merging, ✅ Allow merge commits, ✅ Automatically delete head branches

**Settings → Branches (или Rules → Rulesets)**, правило для `main` и `develop`:
- ✅ Require a pull request before merging, Require approvals: **1**
- ✅ Require conversation resolution before merging
- ✅ Require status checks to pass (когда появится CI, `#22`)
- ✅ Block force pushes
- ✅ Restrict deletions

**Settings → Collaborators:** добавить участников с правом **Write**.

> На бесплатном плане GitHub защита веток работает в публичных репозиториях; для приватных нужен GitHub Pro (бесплатно студентам через GitHub Education). Если защита недоступна, соблюдаем те же правила договорённостью.

---

## Первая настройка (один раз)

1. Установите [Git](https://git-scm.com/downloads), [Node.js LTS](https://nodejs.org/), [Docker Desktop](https://www.docker.com/products/docker-desktop/).
2. Представьтесь Git и включите удобные настройки:

```bash
git config --global user.name "Имя Фамилия"
git config --global user.email "почта@от.github"
git config --global pull.rebase true
git config --global rebase.autoStash true
```

3. Склонируйте репозиторий и создайте `.env`:

```bash
git clone https://github.com/OWNER/chronos.git
cd chronos
cp .env.example .env
```

Если Git просит пароль, войдите через [GitHub Desktop](https://desktop.github.com/) или [GitHub CLI](https://cli.github.com/) (`gh auth login`).

Файл `.env` хранит пароли и ключи. Он в `.gitignore` и **никогда не попадает в Git**.

## Запуск

> Раздел заполняется в задаче `#24`, когда будет готов `docker-compose.yml`.

```bash
docker compose up --build
```

Остановить: `Ctrl+C`, затем `docker compose down`.

---

## Чего нельзя делать

- ❌ Пушить напрямую в `main` или `develop`.
- ❌ `git push --force` без `-with-lease`, особенно в общие ветки.
- ❌ Коммитить `.env`, пароли, токены, `node_modules/`.
- ❌ Сливать свой PR без одобрения.
- ❌ Огромные PR «всё и сразу».

Если случайно закоммитили пароль, сразу скажите команде и смените пароль: удаление из истории его уже не спасает.

## Шпаргалка команд

| Что сделать | Команда |
|---|---|
| Что изменилось | `git status`, `git diff` |
| История кратко | `git log --oneline --graph -20` |
| Новая ветка от develop | `git switch develop && git pull && git switch -c feature/issue-N-name` |
| Подтянуть develop в ветку | `git switch develop && git pull && git switch - && git rebase develop` |
| Отменить правки в файле (до коммита) | `git restore путь/к/файлу` |
| Убрать файл из `git add` | `git restore --staged путь/к/файлу` |
| Исправить последний коммит (ещё не запушен) | `git commit --amend` |
| Отложить незаконченные правки | `git stash`, вернуть: `git stash pop` |
| Безопасно отменить запушенный коммит | `git revert <hash>` |

