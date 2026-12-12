# Модель данных Dayverse

Статус: целевая модель всего продукта, актуализирована 12.12.2026. Реализованные типы определены в `src/domain/models.ts`, `newsTypes.ts` и проверяются `snapshot.ts`/`news.ts`. Описанные ниже дополнительные сущности остаются контрактами Dayverse 2.0, а не полями текущего snapshot. Связанные документы: [архитектура](../ARCHITECTURE.md), [рекомендации](RECOMMENDATIONS.md).

## Текущая структура — snapshot 4

Envelope: schemaVersion=4, installationId, revision, updatedAt, data. Реальные поля data: `profile`, `settings`, `onboardingDismissed`, `events`, `habits`, `habitChecks`, `dailyResults`, `newsState`. Схема 2 добавила календарь/привычки, 3 — ежедневные результаты, 4 — новости. Миграции последовательные и не меняют исходную строку до успешного сохранения. Неподдерживаемая/повреждённая схема открывает recovery, не заменяется пустым профилем.

Событие — одна дата и необязательное локальное время, название/описание. Привычка имеет versions с effectiveFrom и расписанием daily/weekdays/everyNDays; прежние периоды не переписываются. Отметка уникальна по habitId/date; новая запись содержит timeZoneAtCompletion для устойчивой истории при смене часового пояса. Сегодняшняя выполненная версия при редактировании расписания защищается переносом новой версии на завтра.

DailyResult хранит date/contentVersion, quoteId, массив гороскопов по знакам и nullable tarot/dice. До явного действия tarot/dice равны null. Правила и каталог: [DAILY_CONTENT](DAILY_CONTENT.md).

NewsArticle содержит обязательные описание/источник/HTTPS URL, массив неповторяющихся categoryIds и nullable publishedAt. Невалидная дата не заменяется временем получения. NewsPersonalization хранит алгоритм/классификатор v1, epoch, interactions, snapshots избранного, aliases, журнал и явный lastRankingAt. Первоначальный voteUpdatedAt — ISO epoch 1970, пока нет явной оценки; view/bookmark его не меняют. Веса вычисляются, а не накапливаются кликами. Сброс адаптации очищает interactions/audit и повышает epoch, сохраняя профиль/избранное.

Отдельные localStorage-ключи в namespace origin/path: личный state, bootstrap темы, news-cache и news-consent. Выбранная дата — sessionStorage; аватар — namespace IndexedDB. Consent не часть экспорта и привязан к installationId. Кеш не является историей предпочтений. Полный перенос с файлами и импорт запланированы на этап 6; текущая JSON-выгрузка — диагностическая копия без бинарного аватара.

## Целевая модель следующих этапов

## 1. Общие типы и envelope

```ts
type EntityId = string;     // crypto.randomUUID(); не подпись и не индекс массива
type LocalDate = string;    // строгая действительная дата YYYY-MM-DD
type LocalTime = string;    // HH:mm
type Instant = string;      // UTC ISO-8601
type TimeZone = string;     // IANA, например Europe/Moscow
type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7; // понедельник = 1

interface Entity {
  id: EntityId;
  createdAt: Instant;
  updatedAt: Instant;
  revision: number;
}

interface StoredEnvelope {
  schemaVersion: number;    // исходный формат v1
  revision: number;         // меняется после успешной команды
  installationId: string;   // только локально
  updatedAt: Instant;
  data: AppData;
}
```

Непустые ID уникальны внутри коллекций; ссылки указывают на существующие записи либо допустимые архивные tombstones. Схема backup имеет собственный `backupFormatVersion`, не смешанный с версией данных и версией приложения. Дата/время создания не определяют идентичность записи.

```ts
interface AppData {
  profile: Profile;
  settings: Settings;
  categories: Category[];
  events: CalendarEvent[];
  eventOverrides: EventOccurrenceOverride[];
  habits: Habit[];
  habitChecks: HabitCheck[];
  dailyResults: DailyResult[];
  newsState: NewsPersonalization;
  tasks: Task[];
  taskOverrides: TaskOccurrenceOverride[];
  goals: Goal[];
  goalAchievements: GoalAchievement[];
  transactions: MoneyTransaction[];
  budgets: MonthlyBudget[];
  savingsGoals: SavingsGoal[];
  journalEntries: JournalEntry[];
  healthEntries: HealthEntry[];
  healthMetrics: HealthMetric[];
  learningItems: LearningItem[];
  learningSessions: LearningSession[];
  applications: JobApplication[];
  projects: Project[];
  reminders: Reminder[];
  inAppNotifications: InAppNotification[];
  focusSessions: FocusSession[];
  assetMetadata: AssetMetadata[];
  weatherPreference?: WeatherPreference;
}
```

Публичный cache новостей/погоды отделён от пользовательского snapshot: он ограничен и может очищаться без потери избранного. Избранная статья хранит минимальную копию заголовка, описания, даты, источника и ссылки, чтобы сохранение не исчезало вместе с cache. Статистика, календарная повестка, возраст и проценты — вычисляемые проекции, а не дополнительные редактируемые источники истины.

## 2. Даты, время и периоды

- `LocalDate` валидируется как настоящая дата (включая високосные годы), а не только regex. Дата рождения не может быть в будущем; отсутствие даты допустимо.
- Selected day хранится отдельно от фактического today. Today определяется через выбранную IANA timezone; смена timezone не переносит задним числом записи с day key на другую дату.
- День/неделя/месяц/год — полуоткрытые интервалы `[start, end)`. Неделя начинается в понедельник. Годовой отчёт использует календарный год, а не последние 365 дней.
- Временные события хранят local date/time и timezone; напоминания получают вычисленный instant. Для переходов летнего времени неоднозначное время требует явного выбора смещения, несуществующее время не принимается молча. При изменении timezone пересчитывается только явно запрошенное будущее расписание.
- Длительности — целое число секунд/минут, а не дата. Округление выполняется только при отображении.
- Год рождения используется для возраста с проверкой, был ли день рождения в текущем году. Для 29 февраля правило возраста на невисокосный год — 1 марта; это правило документируется в UI. Для календарного ежегодного напоминания пользователь может выбрать 28 февраля или 1 марта.

## 3. Профиль, категории и настройки

| Сущность | Основные поля | Правила |
| --- | --- | --- |
| `Profile` | `displayName`, `avatarAssetId?`, `birthDate?`, `interestCategoryIds[]` | Все поля необязательны, кроме безопасного имени по умолчанию. Возраст/знак вычисляются. |
| `Category` | `id`, `scope`, `label`, `color`, `iconKey`, `archivedAt?`, `isSystem` | Scope: task/goal/finance/health/learning/news. Удаление используемой категории требует выбора замены или снятия ссылок. Системные новостные ID стабильны. |
| `Settings` | `productDisplayName`, `locale`, `timeZone`, `theme`, `accent`, `background`, `hiddenModuleIds[]`, `widgets[]`, `currency`, `notificationPreferences` | Themes: light/dark/system. Скрытый модуль не теряет данные. Валюта по умолчанию не переписывает валюты существующих операций. |
| `WidgetPreference` | `widgetId`, `enabled`, `order`, `size` | Каждый ID встречается один раз; новые widgets добавляются безопасно в конец; order нормализуется. |

Настройки оформления отделены от пользовательских записей: «восстановить оформление» сбрасывает только визуальные preferences и layout, полный сброс — отдельное подтверждаемое действие. Разрешение Notifications читается у браузера и не подменяется сохранённым флагом.

`Settings.background` — discriminated union: `{ kind: 'solid', color }`, `{ kind: 'gradient', presetId }` либо `{ kind: 'image', assetId, overlayOpacity }`. Изображение фона выбирается локальным файлом; произвольный внешний URL не загружается. Ссылка assetId валидируется и входит в backup вместе с изображением.

Согласие на сетевые источники хранится отдельно от импортируемого Settings, по умолчанию false для news/weather. После импорта оно остаётся выключенным до отдельного подтверждения в текущем браузере. Автоматический доступ к геолокации не предусмотрен. Имена физических storage keys/баз включают namespace развёртывания, а не изменяемое displayName.

## 4. Календарь и события

`CalendarEvent`: `title`, `description?`, `startDate`, `endDateExclusive`, `allDay`, `startTime?`, `endTime?`, `timeZone?`, `recurrence?`, `categoryId?`, `reminderIds[]`.

Для all-day интервал — целые даты; для события на один день конец равен следующему дню. Для timed события требуется конец после начала. Повторения имеют общий контракт (раздел 7). Исключение повторяющегося события идентифицируется `seriesId + originalOccurrenceDate`; перенос не меняет этот ключ.

`EventOccurrenceOverride` хранит seriesId, originalOccurrenceDate, изменённые границы/текст и `cancelled`; значение override применяется только к этому экземпляру. Общие правила разделения серии совпадают с задачами.

`CalendarItem` — временная read model: `kind`, `sourceId`, `occurrenceKey?`, `date`, `label`, `status`, `route`. Типы: event/task/habit/birthday/interview/reminder. Изменение из календаря вызывает команду исходного модуля. Повестка прошлых дней доступна; клики по будущему дню не создают выполнения привычек.

## 5. Привычки

```ts
interface Habit extends Entity {
  title: string;
  description?: string;
  color: string;
  startDate: LocalDate;
  archivedAt?: LocalDate;
  scheduleVersions: HabitScheduleVersion[];
}
interface HabitScheduleVersion {
  effectiveFrom: LocalDate;
  schedule:
    | { kind: 'daily' }
    | { kind: 'weekdays'; days: Weekday[] }
    | { kind: 'everyNDays'; interval: number; anchor: LocalDate };
}
interface HabitCheck {
  habitId: EntityId;
  date: LocalDate;
  completedAt: Instant;
}
```

Уникальный ключ выполнения — `habitId|date`, повторное нажатие снимает отметку. `interval` — положительное целое, weekdays непустые и без дублей. До startDate, после архивации и вне расписания отметки не принимаются без отдельного режима исправления истории. Будущие выполнения не разрешаются. При изменении расписания по умолчанию создаётся версия с today; прошлые версии остаются. Нельзя создавать две версии с одинаковым `effectiveFrom`.

Сама команда `setCompletion(habitId, date, completed: boolean)` идемпотентна: повторный вызов с `true` не снимает отметку и не создаёт дубликат. UI-toggle вычисляет и передаёт желаемое следующее состояние; повторная доставка команды не равна новому клику пользователя.

**Серии:** считаются последовательные запланированные дни, календарные выходные без планирования не разрывают и не увеличивают серию. Невыполненный завершившийся запланированный день разрывает серию. Текущий день до окончания суток не обнуляет текущую серию; его выполнение увеличивает её. `bestStreak` вычисляется по истории. Архивирование сохраняет историю, полное удаление привычки и её отметок подтверждается.

**Процент за период:** completed scheduled opportunities / scheduled opportunities × 100, без будущих дней. При нулевом знаменателе UI показывает «Нет запланированных дней», а не 100%. Незавершившийся текущий день можно показывать отдельно как «сегодня»; отчёт явно указывает, включён ли он в знаменатель. Основной отчёт включает today, но не будущие даты, и подписывает период. Годовые показатели считаются по реальному расписанию, не по фиксированным 365 дням.

## 6. Ежедневные развлечения

`DailyResult`: `id = date|widgetType|generation`, `date`, `widgetType` (`quote`, `horoscope`, `tarot`, `dice`), `contentVersion`, `generation`, `seed`, `generatedAt`, `result`, `inputSnapshot?`.

Карта, установка и гороскоп по умолчанию имеют одну сохранённую генерацию на selected day. Повторный вход/перезагрузка не меняет результат. При первом открытии используется seed от даты + типа + локального installation seed + version; результат сохраняется. Личный профиль не входит в seed; для гороскопа сохраняется использованный zodiac ID, и изменение даты рождения не переписывает старые результаты. При необходимости новая генерация — только явная кнопка с увеличением generation.

Кубик допускает повторные броски: каждый бросок получает отдельный generation и результат 1–6, история дня сохраняется с ограничением количества. Анимация визуализирует уже полученный результат, не определяет его. Для тестов генератор случайных чисел внедряется как зависимость. Весь контент помечается «Развлечение»; это не прогноз и не основание для финансовых/медицинских решений.

## 7. Задачи и повторения

`Task`: `title`, `description?`, `categoryId?`, `priority` (low/normal/high), `status` (todo/inProgress/done/cancelled), `plannedDate?`, `dueDate?`, `dueTime?`, `timeZone?`, `parentTaskId?`, `goalId?`, `milestoneId?`, `recurrence?`, `completedAt?`, `archivedAt?`. milestone ID допустим только внутри указанной цели.

Подзадачи — задачи с `parentTaskId`; циклы запрещены. Первая версия ограничивает вложенность одним уровнем для простого UX. Отметка родителя не скрывает невыполненные подзадачи: форма явно предлагает завершить их, а не делает это незаметно. Просрочка вычисляется по сроку и завершённости. Перенос меняет plannedDate/dueDate по явному выбору, сохраняя createdAt и связь с целью.

`RecurrenceRule`: `frequency` (daily/weekly/monthly/yearly), `interval`, `anchorDate`, `weekdays?`, `dayOfMonth?`, `month?`, `monthOverflow` (`skip` или `lastDay`), `ends` (`never`, `untilDate`, `count`). `interval` положительный; конец не раньше anchor. Для 31 числа пользователь видит, пропускаются ли короткие месяцы или используется последний день; значение по умолчанию — `skip`.

Серия не материализует бесконечный набор задач. Экземпляры генерируются только для запрошенного диапазона с лимитом. `occurrenceKey = seriesId + '|' + originalOccurrenceDate`. Отдельная запись `TaskOccurrenceOverride` хранит `status`, `plannedDate?`, `dueDate?`, `completedAt?`, `skipped`, `updatedAt`, `revision`. Перенос сохраняет original key. Повторное завершение не создаёт дубликат.

Для recurring task состояние done/completedAt хранится только у экземпляров, не у шаблона серии. Остановка серии задаётся концом recurrence либо архивированием, а не завершением одного дня.

Редактирование предлагает «только этот экземпляр» или «этот и будущие»; второй вариант делит серию на дату, сохраняя прошлую историю. Удаление предлагает экземпляр/будущую серию/всю серию с ясным подтверждением. Тот же механизм используется для повторяющихся событий, но модели event и task не смешиваются.

## 8. Цели и достижения

`Goal`: `title`, `description?`, `categoryId?`, `horizon` (month/year/multiyear/custom), `startDate?`, `targetDate?`, `status` (active/paused/achieved/archived), `milestones[]`, `progressMode` (milestones/tasks/manual), `manualProgress?`, `imageAssetIds[]`, `achievedAt?`.

`Milestone`: `id`, `title`, `weight` (положительное число), `completed`, `completedAt?`. Прогресс milestones = сумма весов завершённых / сумма всех весов. Для task mode учитываются уникальные активные связанные задачи; parent+subtasks не учитываются одновременно: считаются только конечные task leaves. Повторяющиеся задачи входят только через ограниченный сроком цели набор экземпляров, иначе процент не имеет конечного знаменателя. В v1 их связывание для расчёта требует заданной targetDate.

При пустом знаменателе — 0% с объяснением «Добавьте этапы/задачи». Manual прогресс — 0…100. Режимы не суммируются. Достижение фиксируется отдельным событием `GoalAchievement { goalId, achievedAt, progressSnapshot }`; если цель снова открыта, история сохраняется. Удаление цели не удаляет связанные задачи: ссылки снимаются после подтверждения.

## 9. Финансы

`MoneyTransaction`: `kind` (income/expense), `amountMinor` (положительное безопасное целое), `currency`, `date`, `categoryId?`, `note?`, `savingsGoalId?`. Знак определяется kind, а не отрицательным amount. Дробные знаки валюты определяются её правилами; ввод проверяется до преобразования. Денежные значения не рассчитываются через float `0.1 + 0.2`.

`MonthlyBudget`: `id = month|currency`, `month` (`YYYY-MM`), `currency`, `limitMinor`, `categoryLimits[]`. Накопления отражаются `SavingsGoal { targetMinor, currency, targetDate?, contributions[] }`; вклад имеет свой ID, дату и сумму. Вклад с привязанной транзакцией ссылается на неё и не считается второй расходной операцией. Самостоятельная сумма накоплений не объявляется банковским балансом.

Сравнения выполняются по одной валюте. Конвертация и банковские API не предусмотрены. Пользовательская смена валюты влияет на новые записи, не переоценивает старые.

## 10. Дневник, здоровье и обучение

| Сущность | Поля и связи |
| --- | --- |
| `JournalEntry` | `date`, `title?`, `body`, `mood?` (1…5), `daySummary?`, tags. Несколько записей за день допустимы; настроение дня — последний явно сохранённый day summary, а не случайная запись. |
| `HealthEntry` | discriminated union: water `{ amountMl }`, sleep `{ startAt, endAt, durationMinutes }`, activity `{ activityType, durationMinutes, note? }`, custom `{ metricId, value, unit }`; `date`, `createdAt`. |
| `HealthMetric` | `id`, `label`, `unit`, `valueType`, `target?`; пользовательские показатели добавляются без изменения общей схемы. |
| `LearningItem` | `kind` (language/course/book/project), `title`, `url?`, `status`, `targetDate?`, `progressMode`, `completedUnits`, `totalUnits?`, `goalId?`, `notes?`. |
| `LearningSession` | `learningItemId`, `startedAt`, `durationSeconds`, `date`, `focusSessionId?`. |

Вода — положительные мл, активность — положительные минуты, сон требует end > start и может пересекать полночь; day key задаётся датой пробуждения. Нереалистичные величины требуют исправления/подтверждения и не превращаются в диагностику. Пользовательские показатели могут быть десятичными: денежные ограничения на них не распространяются. Прогресс обучения с totalUnits проверяет `0 ≤ completed ≤ total`; без total отображается количество и статус вместо выдуманного процента. Одна focus session не добавляется повторно в учебное время.

## 11. Работа и карьера

`JobApplication`: `company`, `position`, `salaryText?`, `vacancyUrl?`, `appliedDate?`, `contactName?`, `contactEmail?`, `contactPhone?`, `notes?`, `status` (saved/applied/interview/test/offer/rejected/withdrawn), `interviews[]`, `testAssignments[]`, `statusHistory[]`, `order`.

`Interview`: `id`, local date/time, timezone, format, link/location, note, optional reminder ID. `TestAssignment`: `id`, title, deadline, status, link, optional task ID. Контакты остаются локальными; приложение не пишет работодателям автоматически. Таблица и Kanban редактируют одни записи; перенос карточки добавляет statusHistory только при фактической смене статуса. История содержит `from`, `to`, `changedAt`.

`Project`: `title`, `kind` (personal/work), `status`, `description?`, `url?`, `goalId?`, `taskIds[]`. URL только допустимых протоколов. Зарплата в первой версии хранится как вводимый текст диапазона, чтобы не выдумывать сравнение разных валют/периодов; структурированный диапазон можно добавить отдельной миграцией.

## 12. Напоминания, погода, Pomodoro

`Reminder`: `title`, `targetKind`, `targetId?`, `occurrenceKey?`, `triggerDate`, `triggerTime?`, `timeZone`, `recurrence?`, `channels` (inApp/system), `enabled`, `acknowledgedOccurrenceKeys[]`. Внутреннее уведомление имеет устойчивый occurrence ID; повторный запуск не создаёт дубль. Удаление исходной задачи снимает напоминание. Центр уведомлений отделяет «сработало», «прочитано» и browser permission.

`WeatherPreference`: `locationLabel`, `latitude`, `longitude`, `timeZone`, `providerId`; `WeatherCache`: `fetchedAt`, `expiresAt`, нормализованные current/hourly/daily значения и единицы. В backup достаточно preference; cache можно не включать. Погода определяется фактическим прогнозом поставщика, а не подменяется выбранной исторической датой календаря.

`FocusSession`: `taskId?`, `learningItemId?`, `phase` (work/shortBreak/longBreak), `plannedSeconds`, `startedAt`, `expectedEndAt?`, `pausedAt?`, `accumulatedSeconds`, `status` (running/paused/completed/cancelled), `completedAt?`. Одновременно активна одна session. Work/break настройки положительны и ограничены разумными пределами UI. Перерыв не считается рабочим временем; завершение имеет idempotency по session ID. После закрытия вкладки elapsed time пересчитывается, а факт реальной работы пользователь может подтвердить.

## 13. Assets и backup

`AssetMetadata`: `id`, `kind` (avatar/goalImage/backgroundImage), `mimeType`, `byteLength`, `width`, `height`, `createdAt`. Содержимое `Blob` хранится в IndexedDB по тому же ID. В интерфейсе до сохранения показываются допустимые типы и лимит; исходные предложения лимитов: avatar 2 MiB, goal image 5 MiB, background image 5 MiB, импорт 25 MiB. Эти продуктовые лимиты подтверждаются при реализации и не являются гарантией доступной browser quota.

В JSON backup assets кодируются base64 вместе с metadata. Валидация проверяет реальный декодируемый файл, длину, тип, разрешение, уникальность и все ссылки; импорт не доверяет расширению. Большие копии сначала отклоняются до полного parse по размеру файла. Копия не содержит служебных разрешений браузера, кеша service worker и чужих storage keys.

## 14. Общие инварианты и удаления

Команды не принимают неизвестные enum, отрицательные длительности, бесконечные числа, некорректные даты и циклические parent links. Длины строк и объёмы списков ограничиваются в схемах и формах согласованно. Пустое необязательное значение нормализуется в `undefined`, а не несколько разных sentinel strings.

Удаление записи показывает последствия для связанных сущностей. Архив сохраняет историю; каскадное удаление используется только после явного подтверждения. Редактирование сущности обновляет revision и timestamp; повторное идемпотентное действие не создаёт дополнительную историю. Статистика не содержит отдельного редактируемого счётчика, который может разойтись с источниками.

На этапе реализации каждый инвариант получает unit-тест там, где он защищает данные или важный расчёт. UI-тесты покрывают пересечение модулей, сохранение после reload, импорт и ошибки хранения. Ни один тест ещё не выполнен на основании этой модели.

## 15. Производные отчёты

Статистика хранит только preferences периода, а не дублирующие вручную изменяемые итоги. Каждый отчёт показывает использованные даты и timezone. Задачи считаются по запланированным экземплярам периода, done/total; задачи без даты показываются отдельным числом и не увеличивают дневной знаменатель. Отменённые экземпляры исключаются из возможностей выполнения, пропущенные запланированные считаются невыполненными. Цели показывают прогресс выбранного режима и число зафиксированных достижений; достижение не угадывается только по времени.

Привычки используют правило scheduled opportunities из раздела 5. Учебная активность — сумма уникальных learning sessions, исключая дубли focusSessionId. Финансы — income, expense и разница по каждой валюте; графики не добавляют savings contributions как повторный расход. Настроение — дневная оценка 1…5 с количеством заполненных дней; отсутствие записи не заменяется нулём. Среднее настроение показывается как описательный показатель, без медицинской интерпретации. Сравнение периодов подписывает длину интервалов, чтобы неполный текущий месяц не выглядел полным.
