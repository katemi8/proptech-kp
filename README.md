# Кабинет коттеджного посёлка

Адаптивное веб-приложение для жителей и УК: авторизация, whitelist, пропуска, новости и заявки.
Стек: React + TypeScript + Vite + Tailwind CSS + Supabase. Сборка рассчитана на GitHub Pages (`base: './'`).

## Этап 1–2

Каркас, схема, авторизация и рабочие кабинеты УК и жителя. Если база уже создана по `schema.sql`, дополнительно выполните `supabase/stage2.sql`.

## Запуск

1. Создайте проект в [Supabase](https://supabase.com).
2. В **SQL Editor** выполните целиком [`supabase/schema.sql`](supabase/schema.sql). Если проект уже был создан раньше, выполните ещё [`supabase/stage2.sql`](supabase/stage2.sql).
3. Скопируйте `.env.example` в `.env` и вставьте **Project URL** и **anon public** ключ:

```bash
cp .env.example .env
```

4. Установите зависимости и запустите:

```bash
npm install
npm run dev
```

Если `.env` пустой, приложение покажет экран с инструкцией, куда вставить ключи.

## Тестовые доступы (после seed)

| Роль | Логин | Пароль |
| --- | --- | --- |
| УК | `uk@sosna.ru` | `123456` |
| Житель уч. №42 | `+7 (999) 123-45-67` | `123456` |

- Инвайт: `?invite=SOSNA-2026`
- Новый житель для активации: `+7 (999) 765-43-21`, участок №15
- Кодовое слово УК: `СОСНА`
- Телефон жителя есть в двух КП — после входа появится выбор посёлка

## Сборка для GitHub Pages

```bash
npm run build
```

Каталог `dist/` можно публиковать как статический сайт. В настройках репозитория: **Settings → Pages → GitHub Actions** или выкладка `dist` в ветку `gh-pages`.

Перед сборкой задайте `VITE_SUPABASE_URL` и `VITE_SUPABASE_ANON_KEY` (в `.env` или в CI). На GitHub Pages ключи попадают в клиентский бандл — используйте только anon key и RLS.

## Проверки

```bash
npm run test:validation
npm run build
```
