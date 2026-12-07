# Список дел

Волков Сергей Юрьевич, логин Moodle `gentofluck`.


[Открыть приложение](https://todo.92.51.47.76.sslip.io/)

## Размещение

Для размещения я взял свой VPS. Приложение и база работают в двух Docker-контейнерах. Nginx принимает запросы по HTTPS и передаёт их приложению внутри VPS. Данные PostgreSQL лежат в отдельном томе.

### Другие варианты размещения

У Timeweb.com я рассмотрел шаред-хостинг. Приложения работают в общем окружении с ограничениями на запуск серверных процессов. Node.js доступен как консольная утилита, а постоянно работающий веб-сервер Express там запустить нельзя.
Helios — общий учебный сервер. Для отдельной роли преподавателя потребовались бы права на создание ролей или помощь администратора.
Связка Render и Supabase позволяет разместить приложение и базу бесплатно, но сервисы могут приостанавливаться при простое.
На своём VPS (Timeweb Cloud) я могу запускать оба контейнера постоянно и сам управлять доступом к базе.

| Площадка | Приложение | База данных | Условия оплаты |
| --- | --- | --- | --- |
| Timeweb.com, шаред-хостинг (Россия) | Общее окружение. Node.js доступен в консоли. Запуск Express как веб-сервера недоступен. | MySQL. Тариф Optimo включает 40 ГБ диска для аккаунта. Удалённый доступ к БД настраивается по IP клиента. | Платный тариф, пробный период 10 дней. [Тарифы](https://timeweb.com/ru/services/hosting/), [ограничения Node.js](https://timeweb.com/ru/docs/virtualnyj-hosting/prilozheniya-i-frejmvorki/ispolzovanie-node-js-i-npm/), [подключение к БД](https://timeweb.com/ru/docs/virtualnyj-hosting/bazy-dannyh/podklyuchenie-k-baze-dannyh/) |
| Helios, ИТМО | Общий учебный сервер с доступом по SSH | PostgreSQL `studs` на внутреннем хосте `pg` | Учебный доступ без отдельной платы. [Документация кафедры](https://se.ifmo.ru/courses/programming) |
| Render и Supabase | Render запускает Node.js по HTTPS. Бесплатный сервис останавливается после 15 минут без запросов. | PostgreSQL в Supabase, 500 МБ и до 60 прямых соединений. Прямое подключение по IPv6, по IPv4 через общий пулер. Проект может приостановиться после недели бездействия. | Бесплатные тарифы на оба сервиса. [Render](https://render.com/docs/free), [Supabase](https://supabase.com/pricing), [лимиты БД](https://supabase.com/docs/guides/platform/compute-and-disk), [подключение](https://supabase.com/docs/guides/database/connecting-to-postgres) |

Условия сверил по документации 7 декабря 2026 года. SSH-сервер Helios ответил с моего VPS. Персональный вход и доступ к учебной базе пока не подтверждены. Тестовые проекты на Timeweb.com, Render и Supabase не разворачивал.

## Устройство приложения

Интерфейс написан на HTML, CSS и JavaScript. Express отдаёт страницу и обрабатывает запросы API. После входа браузер отправляет токен в заголовке `Authorization`. Сервер берёт логин и ФИО из конфигурации, а при создании дела задаёт UUID, время записи и начальное состояние `done=false`. Все дела хранятся в таблице `tasks`. Список выбирается по логину владельца и группе `runId`.

| Поле API | Столбец `public.tasks` | Тип PostgreSQL |
| --- | --- | --- |
| `id` | `id` | `uuid`, первичный ключ |
| `ownerLogin` | `owner_login` | `text` |
| `title` | `title` | `text` |
| `done` | `done` | `boolean`, по умолчанию `false` |
| `runId` | `run_id` | `text` |
| `createdAt` | `created_at` | `timestamptz`, в API строка ISO 8601 в UTC |

## Запуск

На VPS использую Node.js 22.23.5, Express 5.2.1 и PostgreSQL 17.12. Docker собирает приложение командой `npm ci` по lock-файлу. При первом запуске контейнер БД применяет `db/schema.sql`, создаёт роли `todo_app` и `todo_reviewer` и выдаёт им права чтения, добавления, изменения и удаления строк в `public.tasks`.

Для локального запуска нужны Docker и Compose. Скопируйте настройки в `.env` и задайте отдельные случайные значения для `API_TOKEN`, `POSTGRES_PASSWORD`, `APP_DB_PASSWORD` и `REVIEWER_DB_PASSWORD`. Команда ниже создаёт локальный сертификат для PostgreSQL.

```sh
cp .env.example .env
chmod 600 .env
openssl rand -hex 32 # выполните отдельно для каждого из четырёх значений
mkdir -p tls
openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj '/CN=localhost' \
	-keyout tls/server.key -out tls/server.crt
docker compose up -d --build --wait
curl -i http://127.0.0.1:3310/login/
```

## Проверка

На опубликованном сайте в группе `manual` есть дело «Итоговая работа 24.10.2026: gentofluck». Для независимой проверки можно подключиться к PostgreSQL под ролью `todo_reviewer`. Создайте дело в отдельной группе, измените его отметку выполнения напрямую в таблице и обновите список в приложении. Интерфейс покажет новое состояние. Токен API и данные подключения передаю преподавателю личным сообщением.
