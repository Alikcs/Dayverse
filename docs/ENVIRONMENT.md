# Проверка среды разработки

Фактическая проверка: 08.12.2026, дата пользователя, Europe/Moscow. Все команды выполнялись из `[WORKSPACE]`. Это журнал исследования среды, а не отчёт об установке приложения.

## Рабочая папка и Git

При первом `Get-ChildItem -Force` папка не содержала файлов. `git rev-parse --show-toplevel` сообщил, что репозитория нет. Затем выполнена команда `git init -b main`: репозиторий создан непосредственно в рабочем корне, без дополнительной папки проекта. `git status --short --branch` подтвердил `No commits yet on main`; `git remote -v` не вывел remote.

Проверены `AGENTS.md` в исходно пустой рабочей папке, `[LOCAL_USER]\Desktop` и `[LOCAL_USER]`; файлы в этих местах не обнаружены. Файлы вне рабочей папки читались только как инструкции/инструменты; проектные файлы за её пределами не создавались.

| Инструмент | Фактическая версия | Вывод |
| --- | --- | --- |
| PowerShell | 7.7.0 | Доступен |
| Node.js | v24.21.0 | Доступен |
| npm | 11.19.0 | Доступен через `npm.cmd` |
| Git | 2.45.1.windows.1 | Доступен |
| ripgrep | 15.2.0 | Доступен |

Глобальные установки и настройки инструментов не менялись. В следующем этапе npm-кеш и при необходимости браузеры Playwright следует направлять в игнорируемые `.cache/npm` и `.playwright` внутри рабочего корня. Это позволит соблюдать запрет на запись проектных артефактов за пределы папки.

## Проверка npm registry

Публичные JSON metadata прочитаны через `Invoke-RestMethod https://registry.npmjs.org/<package>/latest`. npm install не запускался. Полученные значения — снимок `latest` на дату проверки, **не согласованный lockfile и не доказательство совместной работы**.

| Пакет | Полученная версия | `engines.node`, если задан |
| --- | --- | --- |
| react | 19.3.1 | >=0.10.0 |
| typescript | 7.0.2 | >=16.20.0 |
| vite | 8.4.2 | ^20.19.0 или >=22.12.0 |
| @vitejs/plugin-react | 6.3.1 | ^20.19.0 или >=22.12.0 |
| react-router-dom | 7.18.7 | >=20.0.0 |
| framer-motion | 15.0.2 | Не задан |
| recharts | 3.11.3 | >=18 |
| lucide-react | 1.89.0 | Не задан |
| vitest | 5.1.2 | ^22.12.0 или ^24.0.0 или >=26.0.0 |
| @playwright/test | 1.65.2 | >=20 |
| vite-plugin-pwa | 2.0.0 | >=20.19.0 |
| zod | 4.6.7 | Не задан |

Источники: [Vite в registry](https://registry.npmjs.org/vite/latest), [Vitest](https://registry.npmjs.org/vitest/latest), [React](https://registry.npmjs.org/react/latest), [Playwright](https://registry.npmjs.org/@playwright/test/latest), [PWA plugin](https://registry.npmjs.org/vite-plugin-pwa/latest). Остальные запрошены тем же публичным маршрутом с именем пакета из таблицы.

Node 24.21.0 удовлетворяет полученным ограничениям `engines.node` из таблицы. Дополнительно прочитаны `peerDependencies` у plugin-react, Framer Motion, Recharts, vite-plugin-pwa и Vitest: указанные версии допускают соответствующие основные версии React/Vite. Это только предварительная проверка metadata, включая дополнительные/optional peers; решение о конкретном наборе принимается по успешной установке, typecheck, unit и build. `react-dom`, `react-is`, типы React/Node и тестовое окружение добавляются по фактическим требованиям зависимостей на этапе 2.

## Что не выполнялось

- Не создавались `package.json`, lockfile и node_modules.
- Не проверялись `npm ci`, разрешение всех зависимостей, runtime, browser engines и production.
- Не устанавливались браузеры Playwright и PWA.
- Не создавались Git commits/remotes; push/deploy не выполнялись.

Эти пункты ожидают соответствующего этапа, а не считаются успешными проверками.

## 09.12.2026 — установка основы этапа 2

Предыдущие разделы сохраняют факты этапа 1. После разрешения владельца создан package.json и package-lock.json; выполнены `npm install --no-audit`, затем чистый `npm ci --no-audit`: оба завершились успешно, установлено по 97 пакетов с учётом зависимостей. Прямые версии закреплены в package.json/lockfile; исключение — диапазон типов Node 24, конкретная версия 24.19.4 зафиксирована lockfile.

Фактически установлены React/ReactDOM 19.3.1, TypeScript 7.0.2, Vite 8.4.2, plugin-react 6.3.1, React Router 7.18.7, Framer Motion 15.0.2, Lucide 1.89.0, Recharts 3.11.3, Zod 4.6.7, Vitest 5.1.2 и Playwright 1.65.2. PWA plugin пока не устанавливался: его настройка относится к этапу 6.

`npm audit --omit=dev --audit-level=high` и полный `npm audit --audit-level=high` сообщили `found 0 vulnerabilities`. Это результат реестра на момент запуска, а не гарантия отсутствия любых уязвимостей.

Загрузка отдельного Chromium с CDN была начата, но из-за медленного прогресса остановлена. Для браузерных проверок доступен установленный Google Chrome 158.0.8127.108; Playwright wrapper выбирает его на Windows. Кеши/временные файлы/browser profiles тестового процесса направляются в игнорируемые каталоги проекта. Конкретные результаты браузерных проверок фиксируются в TESTING.md после выполнения.

Для единообразного оформления добавлен dev-only Prettier 3.10.2 и конфигурация .prettierrc.json; повторная чистая npm ci после изменения lockfile установила 98 пакетов. npm run check (typecheck + 20 unit + build) прошёл и на окончательном наборе зависимостей. Полный npm audit после добавления форматтера снова сообщил 0 известных уязвимостей.
