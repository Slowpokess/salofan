# SALO.FUN — roadmap до функционального клона pump.fun

Дата актуализации: 2026-12-15.

Статусы: `[x]` готово, `[~]` экспериментально/частично, `[ ]` не готово.

## Цель проекта

Сделать функциональный клон core-продукта pump.fun на Solana:

- permissionless creation токенов;
- мгновенная торговля через bonding curve;
- автоматическое graduation/migration в PumpSwap;
- торговля после migration;
- market terminal, chart, trades, volume и market statistics;
- индексирование on-chain данных;
- wallet-first UX;
- Devnet → staging → Mainnet deployment.

Цель не включает на первом релизе все продукты pump.fun вроде Perps, Predict, Packs, Live и мобильного приложения. Они выносятся в отдельные post-MVP проекты.

## Текущая точка

Работает Devnet MVP на Raydium LaunchLab:

- create token;
- buy/sell на bonding curve;
- Phantom;
- catalog;
- market API;
- свечи, таймфреймы и terminal;
- health-check, rate limit, backup и Docker.

Экспериментально добавлен Pump SDK adapter: read-only Devnet smoke-test проходит, create/trade builders подключены за feature flag, state reader и отображение bonding curve/PumpSwap vault state подключены к UI. Pump mode пока не считается staging-ready, потому что end-to-end creation/trading и migration/PumpSwap flow ещё не пройдены.

Главный архитектурный разрыв: текущая on-chain интеграция использует Raydium LaunchLab, а совместимый клон pump.fun должен поддерживать Pump program и PumpSwap. Pump.fun описывает lifecycle как `create_v2 → buy_v2/sell_v2 → graduate → migrate → PumpSwap trade`, а новые интеграции рекомендует строить на unified v2 interface. См. [официальные Pump docs](https://pumpdocs.fun/docs/introduction) и [официальный public docs repository](https://github.com/pump-fun/pump-public-docs).

## Этап 0 — утвердить архитектуру и зафиксировать MVP

- [x] Подтвердить переход с Raydium-only на Pump/PumpSwap-compatible adapter как целевую архитектуру.
- [x] Зафиксировать SOL-paired tokens как обязательный первый quote asset.
- [x] Зафиксировать Token-2022 и `decimals = 6` для Pump-compatible creation.
- [x] Оставить Raydium LaunchLab как временный Devnet adapter до завершения Pump adapter.
- [x] Добавить feature flag `SALOFAN_PROTOCOL=pump|raydium`.
- [ ] Описать compatibility matrix для Devnet и Mainnet.

## Этап 1 — Pump protocol adapter

### SDK, IDL и accounts

- [x] Подключить официальный `@pump-fun/pump-sdk` и PumpSwap subpath.
- [x] Создать отдельный Pump protocol adapter без переключения рабочего Raydium flow.
- [x] Подключить adapter к feature flag и transaction preparation.
- [x] Подключить Pump state reader и базовый UI после Devnet smoke-test.
- [x] Использовать cluster-specific program addresses через официальный SDK.
- [x] Использовать официальные PDA derivation helpers для Global/BondingCurve/fee accounts.
- [x] Реализовать Token-2022 mint/account handling в creation и quote builders.
- [ ] Реализовать fee recipient selection и validation.

### Creation

- [~] Реализовать `create_v2` для SOL-paired coin: builder подключён, end-to-end Devnet test ещё не пройден.
- [x] Проверять name/symbol/URI/metadata limits до подписи.
- [ ] Добавить optional initial buy только после отдельного теста.
- [ ] Сохранить on-chain mint, creator, protocol и metadata version.
- [ ] Проверить creation на Devnet двумя разными wallets.

### Bonding curve trading

- [~] Реализовать `buy_v3`/`sell_v3`: builders подключены, end-to-end test ещё не пройден.
- [x] Проверить v3 account requirements через официальный SDK types.
- [x] Корректно считать virtual/real quote reserves через официальный SDK state.
- [x] Учесть creator/protocol fees в quote и minimum output через официальные SDK builders.
- [ ] Учесть insufficient balance, ATA rent, priority fee и stale blockhash.
- [x] Добавить idempotency по transaction signature через unique constraint и race-safe insert.
- [ ] Проверить buy/sell, slippage и отказ подписи.

## Этап 2 — Graduation и PumpSwap

### Graduation

- [ ] Определять `complete` по on-chain bonding curve state.
- [ ] Отображать market cap/reserves до graduation.
- [ ] Обрабатывать атомарное завершение curve.
- [ ] Реализовать permissionless `migrate`, если это требуется для выбранного flow.
- [ ] Зафиксировать migration transaction и canonical pool.

### PumpSwap

- [ ] Находить canonical PumpSwap pool index `0`.
- [ ] Читать pool vaults и effective reserves.
- [~] Реализовать PumpSwap buy/sell: canonical pool state и SDK builders подключены, end-to-end transaction test ещё не пройден.
- [ ] Учесть pool/protocol/creator/LP fees.
- [ ] Заблокировать curve trading после migration.
- [ ] Проверить полный flow `create → buy → complete → migrate → buy/sell on PumpSwap`.

## Этап 3 — Backend, indexer и данные

### Database

- [~] Подготовить PostgreSQL schema/workflow и Docker Compose; переключение runtime и staging migration ещё не выполнены.
- [ ] Перейти с `prisma db push` на versioned migrations.
- [ ] Добавить transaction boundaries и race-condition protection.
- [ ] Добавить unique constraints для mints, signatures, pools и candles.
- [x] Хранить protocol, cluster, pool и migration status в chain-моделях; last indexed slot остаётся следующим подпунктом.

### Indexer

- [x] Декодировать Pump TradeEvent и PumpSwap BuyEvent/SellEvent из Program data; fallback по token balance deltas сохранён для совместимости.
- [ ] Индексировать create/buy/sell/complete/migrate/swap/fee events.
- [ ] Сделать slot/signature cursor и resumable backfill.
- [ ] Добавить websocket/webhook provider для realtime.
- [ ] Добавить replay и reconciliation с RPC.
- [ ] Построить 1m/5m/15m/1h/4h/1d candles.
- [ ] Синхронизировать trades, holders, volume, market cap и pool state.
- [ ] Добавить Redis/queue для multi-instance deployment.

### API

- [ ] Version API endpoints.
- [ ] Отдавать stale/fresh state и last indexed slot.
- [ ] Добавить pagination для trades и tokens.
- [ ] Добавить API caching и RPC budget.
- [ ] Сохранить `/api/health` и добавить indexer health.

## Этап 4 — UI parity с core pump.fun

### Token discovery

- [ ] New/Graduating/Graduated feeds.
- [ ] Search по name/symbol/mint.
- [ ] Sort по market cap, volume, age и price change.
- [ ] Token detail page с shareable URL.
- [ ] Creator address и token metadata.
- [ ] Holders и recent trades.

### Trading terminal

- [x] Candles, timeframes, volume, recent trades.
- [x] Buy/sell, quote, slippage, MAX и wallet balance.
- [ ] Real price axis, crosshair и hover tooltip.
- [ ] Price impact, minimum received, network fee и protocol fee.
- [x] Pool/migration state and canonical pool link.
- [~] Post-migration PumpSwap terminal: quote/build path подключён, end-to-end QA ещё не пройден.
- [ ] Mobile-first terminal QA.

### Wallet and UX

- [x] Phantom connect and transaction feedback.
- [x] Wrong-network warning.
- [x] Loading/error/retry/toast states.
- [ ] Wallet Standard support matrix: Phantom, Solflare, Backpack.
- [ ] Network switch instructions per wallet.
- [ ] Full keyboard and screen-reader audit.
- [ ] Unified language and terminology.
- [ ] Terms acceptance, risk disclosure and legal links.

## Этап 5 — Platform infrastructure and security

- [ ] Production RPC with separate read/write budgets.
- [ ] HTTPS domain and secure headers.
- [ ] PostgreSQL backups and restore drill.
- [ ] Staging deployment with isolated wallets and RPC.
- [ ] Monitoring: RPC, database, indexer lag, failed transactions, migration failures.
- [ ] Alerting and incident runbook.
- [ ] Abuse prevention, CAPTCHA/quotas where appropriate.
- [ ] Security review of wallet, RPC and protocol adapters.
- [ ] Dependency and supply-chain audit.
- [ ] Terms, Privacy, risk disclosure, fee policy and moderation policy.

## Этап 6 — Acceptance gates

- [ ] Devnet lifecycle test with two wallets.
- [ ] Staging lifecycle test with Pump-compatible protocol.
- [ ] Buy/sell boundary tests and insufficient balance tests.
- [ ] Wrong network and rejected signature tests.
- [ ] RPC outage, 429 and stale-data tests.
- [ ] Migration interruption/retry tests.
- [ ] Backup/restore test.
- [ ] Mobile/tablet/desktop visual QA.
- [ ] Mainnet dry run with controlled funds.
- [ ] Final security/legal sign-off.
- [ ] Enable public launch.

## Definition of done

Проект считается функциональным клоном core pump.fun только когда один и тот же сценарий успешно проходит:

`connect wallet → create Pump-compatible coin → buy → sell → curve completes → migrate to PumpSwap → trade on PumpSwap → index and display all events in UI`.

До этого текущий Raydium LaunchLab MVP считается рабочим прототипом, но не финальной архитектурой клона pump.fun.
