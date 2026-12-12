# Фактические проверки внешних API — этап 1

Дата: **08.12.2026**, часовой пояс отчёта **Europe/Moscow**. Проверялись публичные примерные запросы; личные данные владельца не использовались. Никакие сетевые адаптеры приложения ещё не созданы.

## Метод и границы

Проверки выполнены через PowerShell `Invoke-WebRequest` с заголовком `Origin: https://example.github.io`, таймаутом 20–30 секунд, без ключей и авторизации. Ответы разбирались как JSON; сохраняются только итоги и перечни полей, без копирования исходных статей в репозиторий.

Это **HTTP-проверка**, а не выполненный браузерный `fetch`, E2E-тест или проверка опубликованного GitHub Pages. Совпадающий CORS-заголовок подтверждает ответ сервера на этот запрос; итоговую работу браузера, CSP и будущего origin ещё предстоит проверить.

## Новости

| Запрос | Фактический результат | CORS | Наблюдение |
| --- | --- | --- | --- |
| [SNAPI: 2 статьи](https://api.spaceflightnewsapi.net/v4/articles/?limit=2) | HTTP 200, `application/json`, Date `08 Dec 2026 13:31:32 GMT` (16:31:32 МСК) | `Access-Control-Allow-Origin: *` | Массив `results`; поля первой статьи: `id`, `title`, `authors`, `url`, `image_url`, `news_site`, `summary`, `published_at`, `updated_at`, `featured`, `launches`, `events`. `summary` непустой. `published_at` первого результата — `2026-12-08T08:16:43Z`. |
| [HN Algolia: 2 записи](https://hn.algolia.com/api/v1/search_by_date?tags=story&hitsPerPage=2) | HTTP 200, `application/json`, Date `08 Dec 2026 13:31:33 GMT` | `Access-Control-Allow-Origin: https://example.github.io` | Массив `hits`; `created_at` первого результата — `2026-12-08T13:30:05Z`. |
| [HN Algolia: 20 записей](https://hn.algolia.com/api/v1/search_by_date?tags=story&hitsPerPage=20) | HTTP 200, Date `08 Dec 2026 13:34:04 GMT` (16:34:04 МСК) | `Access-Control-Allow-Origin: https://example.github.io` | 20 записей, у 19 был `url`; только у 1 из этих 19 был непустой `story_text`. Наличие описания обычной статьи не гарантировано. |
| [GDELT: technology / 24h / 2 результата](https://api.gdeltproject.org/api/v2/doc/doc?query=technology&mode=ArtList&format=json&maxrecords=2&timespan=24h&sort=DateDesc) | HTTP 200, `application/json; charset=utf-8`, Date `08 Dec 2026 13:33:45 GMT` (16:33:45 МСК) | `Access-Control-Allow-Origin: *` | Тело `{}`. Пригодного массива статей не получено; причина пустого ответа не установлена. |

У SNAPI подтверждён пригодный ответ с реальными датированными материалами; это не доказывает постоянство доступности и полноты полей всех будущих карточек. У HN проверка показала конкретное ограничение описаний. GDELT нельзя объявить ни надёжным выбранным источником, ни целиком неработающим на основании одного `{}`.

Первый локальный вывод результата GDELT завершился ошибкой форматирования: PowerShell вернул тело как `byte[]`, а проверочный скрипт попытался вызвать `Substring`. Проверка повторена с явным UTF-8 декодированием, после чего получен зафиксированный выше 200 / `{}`. Ошибка скрипта не трактуется как сбой API.

## Погода

Для проверок использован публичный пример города **Berlin**, а не местоположение пользователя.

| Запрос | Фактический результат | CORS | Наблюдение |
| --- | --- | --- | --- |
| [Open-Meteo: прогноз Berlin](https://api.open-meteo.com/v1/forecast?latitude=52.52&longitude=13.41&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,weather_code&forecast_days=7&timezone=Europe%2FBerlin) | HTTP 200, `application/json; charset=utf-8`, Date `08 Dec 2026 13:31:33 GMT` | `Access-Control-Allow-Origin: *` | Есть `current`, `current_units`, `daily`, `daily_units`, `timezone`, `utc_offset_seconds` и координаты. |
| [Open-Meteo: геокодирование Berlin](https://geocoding-api.open-meteo.com/v1/search?name=Berlin&count=1&language=ru&format=json) | HTTP 200, `application/json; charset=utf-8`, Date `08 Dec 2026 13:31:34 GMT` | `Access-Control-Allow-Origin: *` | Есть `results`; ключ API не использовался. |

## Проверенные первичные документы

- [SNAPI OpenAPI / Swagger](https://api.spaceflightnewsapi.net/v4/docs/): endpoint `articles`, схема Article, описание бесплатного API.
- [FAQ SNAPI](https://github.com/TheSpaceDevs/Tutorials/blob/main/faqs/faq_SNAPI.md): бесплатный доступ, ключ не требуется, тематический охват, периодичность импорта.
- [FAQ / условия The Space Devs](https://github.com/TheSpaceDevs/Tutorials/blob/main/faqs/faq_TSD.md): допустимое использование, поощряемая атрибуция, рекомендация кеширования.
- [HN Search API](https://hn.algolia.com/api): страница документации использует JavaScript; HTTP-контракты дополнительно исследованы на действующих JSON endpoint. Численный лимит в статическом HTML отдельно не подтверждён, поэтому он не заложен как гарантия.
- [GDELT DOC 2.0](https://blog.gdeltproject.org/gdelt-doc-2-0-api-debuts/): назначение ArticleList, формат JSON, временные фильтры.
- [Open-Meteo Terms & Privacy](https://open-meteo.com/en/terms): некоммерческое ограничение бесплатного hosted API, квоты, технические журналы с координатами.
- [Open-Meteo Geocoding API](https://open-meteo.com/en/docs/geocoding-api): поля результата, городской поиск и атрибуция GeoNames.

## Что ещё не проверено

- Настоящий браузерный `fetch` с localhost и будущего GitHub Pages origin.
- Работа API из сети конечного пользователя, в мобильных браузерах и при региональных ограничениях.
- Поведение адаптеров при 429, 5xx, таймауте, некорректном JSON, пустом ответе и offline.
- Production-параметры, ограничение размеров, дедупликация, очистка кеша и сохранение избранного.
- PWA, уведомления, загрузка после установки и работа service worker.

Эти пункты являются будущими сценариями тестирования, а не выполненными проверками. Решение об интеграции и границы передачи данных описаны в [EXTERNAL_SERVICES.md](EXTERNAL_SERVICES.md).

## Повторная проверка — 09.12.2026

Отдельный прогон перед реализацией разрешённого этапа 2. Итоги 08.12.2026 выше сохранены как исторические факты. Метод тот же: PowerShell `Invoke-WebRequest`, `Origin: https://example.github.io`, только публичные GET, без ключей, аккаунтов, cookies и личных данных владельца. Таймаут каждого запроса — 15 секунд. Статус и JSON-поля проверены локальным скриптом; браузерных запросов на этой проверке не выполнялось.

| Источник и запрос | HTTP / CORS | Фактическое содержимое / время ответа |
| --- | --- | --- |
| [SNAPI, limit=2](https://api.spaceflightnewsapi.net/v4/articles/?limit=2) | 200; `Access-Control-Allow-Origin: *`; `application/json` | Два результата, оба с непустым `summary`. Первый `published_at = 2026-12-09T15:37:07Z`. Date: `09 Dec 2026 16:21:44 GMT` = 19:21:44 МСК. |
| [DEV latest, per_page=5](https://dev.to/api/articles/latest?per_page=5) | 200; CORS `*`; `application/json; charset=utf-8` | Пять записей, у всех непустой `description`. Поля включают `id`, `title`, `description`, `published_at`, `url`, `canonical_url`, `tag_list`, `user`, `language`. Первый `published_at = 2026-12-09T16:21:32Z`. Date: `09 Dec 2026 16:21:45 GMT`. |
| [DEV public, per_page=5](https://dev.to/api/articles?per_page=5) | 200; CORS `*`; `application/json; charset=utf-8` | Пять записей, у всех непустой `description`. Первый `published_at = 2026-12-06T13:50:17Z`: этот список не доказан как строго хронологическая лента. Date: `09 Dec 2026 16:21:45 GMT`. |
| [HN Algolia, hitsPerPage=5](https://hn.algolia.com/api/v1/search_by_date?tags=story&hitsPerPage=5) | 200; `Access-Control-Allow-Origin: https://example.github.io`; `application/json` | Пять `hits`. Наличие описания каждого материала этим прогоном не проверялось; вчерашнее наблюдение об отсутствии описаний не отменяется. Date: `09 Dec 2026 16:21:46 GMT`. |
| [GDELT, technology / 24h / 2](https://api.gdeltproject.org/api/v2/doc/doc?query=technology&mode=ArtList&format=json&maxrecords=2&timespan=24h&sort=DateDesc) | **429**; `Access-Control-Allow-Origin` и `Content-Type` отсутствовали | Текстовое сообщение об ограничении частоты, JSON не получен. Date: `09 Dec 2026 16:21:57 GMT`. Повторы после 429 не запускались. |
| [Open-Meteo forecast, Berlin](https://api.open-meteo.com/v1/forecast?latitude=52.52&longitude=13.41&current=temperature_2m&daily=temperature_2m_max,temperature_2m_min&forecast_days=7&timezone=Europe%2FBerlin) | 200; CORS `*`; `application/json; charset=utf-8` | Есть `current`, `daily`, units, timezone и координаты. Date: `09 Dec 2026 16:22:01 GMT` = 19:22:01 МСК. |
| [Open-Meteo geocoding, Berlin](https://geocoding-api.open-meteo.com/v1/search?name=Berlin&count=1&language=ru&format=json) | 200; CORS `*`; `application/json; charset=utf-8` | Есть `results`; выбранный публичный пример города не является местоположением пользователя. Date: `09 Dec 2026 16:22:01 GMT`. |

У DEV проверены default JSON-ответы без дополнительного `api-key` или специального version-header; соответствие конкретной версии и production-параметров адаптера ещё требует отдельного теста. «У всех пяти есть описание» относится только к полученной выборке и не является гарантией для всех публикаций.

Дополнительное чтение большого HTML Forem через PowerShell не завершилось выводом и было остановлено; документация Forem выше фактически прочитана через web-инструмент. Этот вспомогательный сбой не меняет зафиксированные успешные GET article endpoint и не выдаётся за проверку адаптера.

### Повторная сверка первичных условий

- [SNAPI FAQ](https://github.com/TheSpaceDevs/Tutorials/blob/main/faqs/faq_SNAPI.md) и [The Space Devs FAQ](https://github.com/TheSpaceDevs/Tutorials/blob/main/faqs/faq_TSD.md) повторно прочитаны: free/no-key подтверждены; рекомендация кеширования и узкий космический охват сохраняются. Ключ и подписка не создавались.
- [Forem API v1](https://developers.forem.com/api/v1) описывает публичные article endpoint и описания публикаций. Это техническая документация, а не установленное разрешение зеркалировать любые чужие материалы.
- [DEV Terms, Use License](https://dev.to/terms) содержат ограничения публичного показа и коммерческого использования. API-specific разрешение, снимающее их для нашего сценария, не найдено в изученных документах. Поэтому доступность GET не превращена в утверждение о разрешённом production-использовании. Сервису не писали.
- [Open-Meteo Terms & Privacy](https://open-meteo.com/en/terms) повторно прочитаны: free hosted API ограничен некоммерческим использованием, квоты и раскрытие координат в технических журналах сохраняются.
- [MET Norway Terms](https://docs.api.met.no/doc/TermsOfService) и [FAQ](https://docs.api.met.no/doc/FAQ) изучены только как документация потенциальной коммерческой альтернативы. Origin может идентифицировать простой браузерный запрос; custom User-Agent не следует подделывать. Не установлен готовый адаптер Dayverse и не принято решение о подключении; запросов к сервису не выполнялось.
- [GitHub: What is GitHub Pages?](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) повторно подтверждает статический HTML/CSS/JS hosting и адрес проектного сайта `/<repositoryname>`. Это проверка архитектурной совместимости, не выполненная публикация приложения.

### Решение по результатам

SNAPI остаётся базовым кандидатом для этапа 3, с открытым указанием тематики и языка. DEV — технический дополнительный кандидат только после прояснения разрешения на показ метаданных. HN и GDELT не выбраны заменой основного источника с описаниями. Для погоды сохраняется некоммерческий Open-Meteo на этапе 5; автоматической смены на платный сервис или backend нет.

Браузерный `fetch`, настоящий origin GitHub Pages, schema validation будущих адаптеров, cache/error/offline и полнота контракта карточки остаются непроверенными в рамках этого HTTP-прогона. Это не препятствует разработке основы этапа 2 и не означает приёмки новостного функционала этапа 3.

## Подготовительная проверка этапа 3 — 12.12.2026

Это исследование источника перед будущим новостным блоком; оно не является реализацией четвёртого блока и не меняет согласованную последовательность работ. Факты 08–09.12.2026 сохранены выше. Личные данные владельца не использовались; новые аккаунты, ключи, платные сервисы и backend не создавались.

### Сверка доступных документов

Прочитаны исходное сообщение владельца, текущий REQUIREMENTS и новое приложение «Вставленный текст.txt» с согласованием этапа 3. Проверен список файлов рабочей папки, включая скрытые имена, с исключением зависимостей, Git metadata, сборки, кешей и результатов тестов. Отдельных документов с оригинальным тестовым заданием CashFactories и общими требованиями работодателя в доступных материалах и проектных файлах **не обнаружено**. Найденные REQUIREMENTS, REQUIREMENTS_AUDIT и остальные Markdown — подготовленная в проекте спецификация, а не независимый оригинал работодателя. Поиск по личным папкам за пределами workspace не выполнялся; вне него прочитан только явно переданный файл приложения.

Поэтому повторная сверка возможна по тексту владельца и новому приложению. Независимое подтверждение соответствия не предоставленным отдельным employer-файлам не заявляется. Новое приложение сохраняет обязательные модули, уточняет многокатегорийность новостей и порядок выполнения; дополнительные задачи/цели и этапы 4–8 остаются в плане, их реализация этим исследованием не начиналась.

### Фактический HTTP-запрос

Метод: PowerShell `Invoke-WebRequest`, публичный GET, заголовок `Origin: https://example.github.io`, таймаут 20 секунд, без ключа, авторизации и cookies. Выполнен один запрос; исходные статьи не копировались в проект.

| Параметр проверки | Полученный результат |
| --- | --- |
| Endpoint | [SNAPI: 100 последних статей](https://api.spaceflightnewsapi.net/v4/articles/?limit=100&ordering=-published_at) |
| HTTP | 200 |
| Content-Type | `application/json` |
| CORS | `Access-Control-Allow-Origin: *` |
| Cache-Control | `max-age=600` |
| Rate-limit / Retry-After заголовки | Не обнаружены; отсутствие не трактуется как отсутствие ограничений |
| Date ответа | `Sat, 12 Dec 2026 10:17:53 GMT` = **13:17:53 МСК** |
| Количество результатов | 100 |
| Непустые заголовки / описания / даты / источники | По 100 из 100 для каждого поля |
| HTTPS-ссылки на оригиналы | 100 из 100 |
| Различные значения `news_site` | 5 |
| Первая дата публикации | `2026-12-12T06:00:24Z` |
| Поля первой статьи | `id`, `title`, `authors`, `url`, `image_url`, `news_site`, `summary`, `published_at`, `updated_at`, `featured`, `launches`, `events` |

Эта выборка подтверждает наличие требуемых метаданных в конкретном ответе, а не гарантированную полноту/достоверность всех материалов API. В проверенной схеме нет готовых category/tag полей; тематические массивы приложения должны вычисляться локально и проверяться отдельно. Реальная многокатегорийность будущего классификатора не тестировалась этим HTTP-запросом.

### Первичные источники, повторно прочитанные 12.12.2026

- [SNAPI FAQ](https://github.com/TheSpaceDevs/Tutorials/blob/main/faqs/faq_SNAPI.md): бесплатный доступ, ключ не требуется, космическая тематика, импорт с интервалом примерно десять минут.
- [The Space Devs FAQ и условия](https://github.com/TheSpaceDevs/Tutorials/blob/main/faqs/faq_TSD.md): использование данных, поощряемая атрибуция, рекомендация кеширования; численный лимит Launch Library 2 не переносится на SNAPI.
- [SNAPI OpenAPI / Swagger](https://api.spaceflightnewsapi.net/v4/docs/): публичная документация endpoint и Article; реальные имена полей дополнительно проверены по JSON-ответу выше.

Численного гарантированного лимита именно SNAPI в этих документах не установлено. Успешный GET и CORS не являются SLA и не гарантируют доступ из любой сети. Полные статьи, изображения и чужие логотипы по этому исследованию не зеркалируются.

### Что остаётся проверить при реализации новостей

- Настоящий браузерный `fetch` из production preview, в том числе при имитированном вложенном пути GitHub Pages. Подставленный Origin в PowerShell это не заменяет.
- Валидацию и нормализацию каждого ответа; неполные записи; категории массивом; совпадение нескольких интересов без дублей карточек.
- Свежесть, кеш, 429/5xx, таймаут, offline, повторный запрос, объяснение актуальности сохранённой выдачи.
- Отсутствие передачи интересов/истории пользователя и отсутствие fixtures в реальной ленте.
- Опубликованный origin GitHub Pages — только после отдельного разрешения владельца; сейчас публикация не выполнялась.

Ограничение выбранного источника сохраняется: космос и преимущественно английские оригиналы. DEV не подключается при неустановленном разрешении повторного показа. Проверка погоды и поиск исторических/праздничных API в этом прогоне не выполнялись.

## Реализованный браузерный источник — 12.12.2026

В отличие от подготовительной HTTP-пробы выше, это настоящий browser-fetch приложения без route-подмен и без fixtures. Изолированные новые Chrome-контексты, ru-RU, Europe/Moscow; профиль владельца не использовался.

| Проверка | Dev 19:59 МСК | Production 20:28 МСК |
| --- | --- | --- |
| Адрес | localhost:5173/#/news | localhost:4173/test-repo/#/news |
| Внешних запросов до opt-in | 0 | 0 |
| После opt-in | 1 фиксированный GET SNAPI limit=100 | 1 такой же GET |
| Отображено реальных карточек | 100 | 100 |
| Первая статья | ESA Confirms First Themis Flight Test Will Not Take Place in 2026 | Та же в этой выборке |
| Издание первой статьи | European Spaceflight | European Spaceflight |
| Дата первой статьи | 12.12.2026 09:00 МСК | 12.12.2026 09:00 МСК |
| requestfailed / console errors / pageerror | 0 / 0 / 0 | 0 / 0 / 0 |

Endpoint — тот же публичный URL из подготовки; GET не содержит тело, профиль, интересы, оценки или поисковую строку. Cookies/authorization отсутствуют, referrer пуст. Полные исходные публикации и изображения не зеркалируются. В карточках есть original URL, источник, исходное описание, дата и массив категорий локальных правил v1. Последующая адаптация меняет порядок только локально.

Численная гарантированная квота и SLA по-прежнему не установлены. Retry-After читается только если сервер открыл заголовок через CORS; иначе при 429 применяется пауза 60 секунд. Контракт ошибки/TTL и классификатор — NEWS.md и исходники. HTTP429/сбои/невалидный ответ проверены fixtures в E2E отдельно от этой реальной сети. Опубликованный GitHub Pages origin, погода и другие источники не проверялись этим browser-прогоном.
