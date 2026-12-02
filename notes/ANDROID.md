# Android-версия: реклама AdMob и покупки Google Play

Сборка идёт в облаке GitHub (Actions → «Android build» → Run workflow). Приложение: оболочка Capacitor вокруг этой игры.
Идентификатор приложения: `io.github.vladicksevsenko098_glitch.businessempire`.

## Что нужно один раз (секреты репозитория: Settings → Secrets and variables → Actions)
| Секрет | Откуда |
|---|---|
| `KEYSTORE_BASE64` | файл `signing.keystore` из PWABuilder, закодированный в base64 |
| `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD` | из файла с паролями (`signing-key-info.txt`) |
Переменная (Variables): `ADMOB_APP_ID`: настоящий ID приложения AdMob (пока пусто = тестовые ролики Google).

## Покупки
1. Приложение загружено в Play Console, созданы товары `dia50`, `dia130`, `dia350`, `dia800` (тип «Товар, разовая покупка»).
2. Сервисный аккаунт Google Cloud с доступом к Play Console; JSON-ключ в Supabase → Edge Functions → Secrets как `GOOGLE_SA_KEY`; там же `ANDROID_PACKAGE`.
3. В Supabase выполнен `supabase/schema.sql` (таблица `purchases`) и развёрнута функция `verify-purchase`.
4. Запуск сборки с галочкой `billing_live` — только после разрешения владельца.

## Реклама
Пока `ADMOB_REWARDED_ID` в `src/config.js` пуст, показываются только тестовые ролики. Настоящий ID блока «Вознаграждение» вписывается туда по разрешению владельца.
