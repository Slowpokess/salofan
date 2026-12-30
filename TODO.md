# SALO.FUN — план до листинга

> Master roadmap с главными этапами и подпунктами находится в [PROJECT_ROADMAP.md](./PROJECT_ROADMAP.md). Этот файл сохраняет рабочий checklist и статусы текущего Raydium LaunchLab MVP.

Pump SDK adapter подключён экспериментально за `NEXT_PUBLIC_SALOFAN_PROTOCOL=pump`; базовый state reader/UI и read-only smoke-test готовы, но не включать его для staging до прохождения end-to-end creation/trading и migration smoke-tests.

Последний реализованный блок: PumpSwap canonical pool state, vault reserves и buy/sell quote/build path подключены; требуется реальная Devnet-транзакция после migration для перевода статуса в `[x]`.

## Master checklist: клон pump.fun до публичного запуска

### 1. UI/UX

- [x] Каталог токенов, карточки и открытие по mint
- [x] Подключение Phantom и отображение wallet-состояния
- [x] Создание токена и восстановление публикации
- [x] Bonding curve: прогресс, резерв, цель и цена
- [x] Buy/sell с предварительным котированием и подтверждением кошелька
- [x] Свечной график, таймфреймы, объём и последние сделки
- [x] Loading-состояния и пустые состояния
- [x] Ошибки каталога/токена с кнопкой повторной попытки
- [x] Toast-уведомления после операций
- [x] Проверка сети кошелька и понятное переключение Devnet/Mainnet
- [x] Базовая адаптация UI торгового окна под мобильный экран
- [x] Tooltip, шкала цены и объёмные столбцы на графике
- [x] Баланс, кнопка MAX и выбор slippage для buy/sell
- [ ] Полная accessibility-проверка и единая локализация

### 2. On-chain и торговая инфраструктура

- [x] Raydium LaunchLab create/buy/sell на Devnet
- [x] Индексатор сделок, курсор истории и свечи
- [x] Pump TradeEvent и PumpSwap BuyEvent/SellEvent декодируются из on-chain логов; fallback сохранён
- [x] Определение состояний bonding curve / migration / DEX
- [ ] Подтвердить миграцию LaunchLab → Raydium на staging
- [ ] Подтвердить торговлю после миграции
- [ ] DEX-адаптер для нужного кластера и обработка ликвидности
- [x] Базовая защита stale blockhash и повторной отправки транзакций
- [x] Idempotency по transaction signature в production (unique signature + race-safe insert)

### 3. Backend и данные

- [x] SQLite для Devnet MVP
- [x] Chain metadata: protocol, cluster и migrationStatus
- [~] PostgreSQL schema, env-пример и отдельный Docker Compose подготовлены; staging migration ещё не выполнена
- [ ] Prisma migrations вместо db push
- [ ] Транзакции и race-condition protection
- [x] Server-side validation и rate limiting
- [x] Health-check RPC/DB
- [x] Backup SQLite и rollback runbook
- [ ] S3/R2/IPFS/Arweave для metadata

### 4. Deployment и security

- [x] Dockerfile и Docker Compose
- [ ] Staging deployment
- [ ] Production RPC
- [ ] HTTPS-домен
- [ ] Мониторинг и алерты
- [ ] Security review Solana/Raydium integration
- [ ] Terms, Privacy, risk disclosure и политика комиссий
- [ ] Incident stop-trading plan

### 5. Acceptance перед Mainnet

- [ ] Полный lifecycle: create → publish → buy → sell → migration → DEX trade
- [ ] Тест недостаточного баланса, невалидных сумм и отказа подписи
- [ ] Тест мобильного UI и нескольких кошельков
- [ ] Backup/restore и rollback staging
- [ ] Контрольный токен в Mainnet
- [ ] Финальное включение публичного запуска

## Текущий статус

- [x] Демо-режим с локальной bonding curve
- [x] Подключение Solana Wallet Adapter
- [x] Raydium LaunchLab для создания токена
- [x] Buy/sell через LaunchLab bonding curve
- [x] Поддержка миграции в Raydium DEX
- [x] Devnet-конфигурация в `.env.example`
- [x] Зафиксирована требуемая версия Node.js 22
- [x] Установить Node.js 22+ и успешно выполнить `npm ci`

## Этап 1 — рабочий Devnet MVP

- [x] Успешно выполнить `npm run db:generate`
- [x] Исправить lint/build ошибки (webpack build проходит; lint без ошибок)
- [x] Подключить Phantom через Wallet Adapter/Standard
- [x] Создать первый токен в Devnet
- [x] Проверить buy до миграции
- [x] Проверить sell до миграции
- [x] Проверить обновление каталога и metadata
- [ ] Проверить восстановление публикации по mint
- [ ] Проверить миграцию LaunchLab → Raydium
- [ ] Проверить торговлю после миграции
- [x] Добавить API индексатора сделок и свечей
- [x] Добавить торговый терминал со свечным графиком и таймфреймами
- [x] Добавить статистику рынка и список последних сделок

## Этап 2 — закрытая beta

- [ ] Заменить SQLite на PostgreSQL
- [ ] Перейти с `prisma db push` на миграции
- [ ] Добавить транзакции и защиту от race conditions
- [ ] Вынести metadata в S3/R2/IPFS/Arweave
- [x] Добавить базовый rate limiting для создания и публикации токенов
- [ ] Добавить server-side валидацию всех входных данных
- [x] Добавить обработку повторных транзакций и stale blockhash
- [x] Добавить polling-индексатор Solana (webhooks остаются для масштабирования)
- [x] Добавить мониторинг RPC и ошибок через `/api/health`
- [x] Добавить резервные копии базы и `npm run db:backup`
- [x] Добавить Docker/Compose production deployment
- [ ] Разделить demo и chain API на уровне deployment

## Этап 3 — Mainnet MVP

- [ ] Выбрать production RPC
- [ ] Настроить production HTTPS-домен
- [ ] Проверить Raydium PlatformConfig и комиссии
- [ ] Настроить production PostgreSQL
- [ ] Запустить отдельный staging deployment
- [ ] Провести полный lifecycle на Devnet/staging
- [ ] Создать контрольный токен в Mainnet
- [ ] Проверить buy/sell и slippage на Mainnet
- [ ] Довести контрольный токен до миграции
- [ ] Проверить появление ликвидности на Raydium
- [ ] Включить публичный запуск

## До публичного запуска обязательно

- [ ] Проверка безопасности smart-contract/Raydium интеграции
- [ ] Тестирование недостаточного баланса и невалидных сумм
- [ ] Защита от спама при создании токенов
- [ ] Политика комиссий и возвратов
- [ ] Terms, Privacy и risk disclosure
- [ ] План остановки торгов при инциденте
- [ ] Backup и rollback runbook
