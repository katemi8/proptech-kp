import { Database, KeyRound } from 'lucide-react'

export function SetupScreen() {
  return (
    <main className="mx-auto box-border flex min-h-svh w-full max-w-xl flex-col justify-center overflow-x-clip px-3 py-8 sm:px-4 sm:py-10">
      <section className="rounded-3xl border border-pine-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-pine-100 text-pine-700">
          <Database className="h-6 w-6" aria-hidden />
        </div>
        <h1 className="text-2xl font-semibold text-pine-900">Нужно подключить Supabase</h1>
        <p className="mt-2 text-stone-600">
          Приложение собрано как статический сайт для GitHub Pages. Ключи читаются из переменных
          окружения Vite и не хранятся в репозитории.
        </p>
        <ol className="mt-5 list-decimal space-y-3 pl-5 text-sm text-stone-700">
          <li>
            Создайте проект на{' '}
            <a className="font-medium text-pine-700 underline" href="https://supabase.com" target="_blank" rel="noreferrer">
              supabase.com
            </a>
            .
          </li>
          <li>
            Откройте <strong>SQL Editor</strong> и выполните файл <code>supabase/schema.sql</code>.
          </li>
          <li>
            В корне проекта скопируйте <code>.env.example</code> в <code>.env</code>.
          </li>
          <li>
            Вставьте значения из <strong>Project Settings → API</strong>:
            <pre className="mt-2 overflow-x-auto rounded-xl bg-pine-50 p-3 text-xs text-pine-900">
{`VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...`}
            </pre>
          </li>
          <li>
            Перезапустите <code>npm run dev</code> или пересоберите сайт: переменные Vite
            подставляются на этапе сборки.
          </li>
        </ol>
        <p className="mt-5 rounded-xl bg-sand-100 p-3 text-sm text-stone-700">
          <KeyRound className="mr-2 inline h-4 w-4 align-text-bottom" aria-hidden />
          Используйте только ключ <strong>anon public</strong>. Service role ключ в браузер класть нельзя.
        </p>
      </section>
    </main>
  )
}
