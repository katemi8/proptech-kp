# AGENTS.md

PropTech MVP for cottage settlements (КП). Product docs live in `_pm_docs/`.

## Stage 1 scope

- Vite + React + TypeScript + Tailwind, `base: './'` for GitHub Pages
- Supabase schema and seed: `supabase/schema.sql`
- Validation helpers: `src/utils/validation.ts`
- Auth UI: `src/pages/AuthPage.tsx`

## Rules

- Isolate every query by `settlement_id`
- Keep plate search normalization separate from the stored plate value
- Use semantic `<form>` tags and password-manager `autoComplete` attributes
- Do not commit `.env` or the service role key

# Правила работы и экономии ресурсов (Strict Constraints)

1. **Запрет на субагентов и терминал:** Категорически запрещено запускать субагентов (subagents), фоновые воркеры, dev-серверы (`npm run dev`) и любые проверки сборки (`npm run build`, `tsc`) в терминале.
2. **Минимальный контекст:** Читай только те файлы, которые напрямую относятся к текущей задаче. Не сканируй весь репозиторий без явной необходимости.
3. **Точечные правки:** Не переписывай и не рефактори соседний рабочий код, не меняй форматирование файлов.
4. **Сохранность БД:** Не меняй схему таблиц и колонок Supabase, если это явно не указано в задаче.
5. **Стек и UX:** Придерживайся стандартов эвристик Нильсена (обязательные `maxLength`, понятные `placeholder` с примерами через «Например: ...», блокировка кнопок при отправке форм и сообщения об ошибках на русском языке).
