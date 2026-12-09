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
