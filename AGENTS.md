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
