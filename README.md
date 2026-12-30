# Салофан

Solana launchpad with permissionless token creation, Raydium LaunchLab bonding-curve swaps and Raydium DEX routing after migration. The user signs through a wallet. The application stores token metadata and catalog entries in SQLite. Solana accounts determine curve progress and token balances.

## Product target

The target is a functional clone of the core pump.fun experience, not only a visual copy. The current Devnet implementation is a Raydium LaunchLab MVP. The planned compatibility target is Pump protocol + PumpSwap: Pump-compatible creation, bonding-curve trading, graduation/migration, post-migration swaps and on-chain indexing. The complete scope and acceptance gates are documented in [PROJECT_ROADMAP.md](./PROJECT_ROADMAP.md); the working checklist is in [TODO.md](./TODO.md).

Pump.fun's public documentation describes the core lifecycle as `create_v2 → buy_v2/sell_v2 → graduate → migrate → PumpSwap trade`; its public docs repository is [pump-fun/pump-public-docs](https://github.com/pump-fun/pump-public-docs). The official Pump SDK adapter is now present behind `NEXT_PUBLIC_SALOFAN_PROTOCOL=pump`, but Raydium remains the default until Pump state/UI and migration are tested end to end.

## Run on Devnet

Use Node.js 22 and npm.

```sh
cp .env.example .env
npm ci
npm run db:generate
npx prisma db push
npm run dev
```

Open http://localhost:3000. Connect a Wallet Standard wallet that supports versioned transactions and configure it for Solana Devnet. Fund the test wallet with Devnet SOL. Create a token, buy from another test wallet, then sell some tokens. Verify each signature on Solana Explorer. The local metadata endpoint can be read by the app. Set `NEXT_PUBLIC_SALOFAN_ORIGIN` to a public HTTPS address for metadata visible to other applications.

For a read-only check of a Pump token, run `npm run pump:pool-smoke -- <mint>`. It reports whether the bonding curve is migrated, the canonical PumpSwap pool, vault reserves, fees and trade-v2 support. The command does not sign or send transactions.

To build a buy/sell transaction without signing or sending it, run `npm run pump:trade-smoke -- <mint> <owner> buy 0.01` (or replace `buy` with `sell` and pass token units).

If a confirmed launch does not appear immediately, paste the mint into **Відновити публікацію**. Publishing checks the confirmed LaunchLab pool, its platform, and its creator. Catalog links can be shared as `/?mint=<address>`.

## Mainnet configuration

- Set `NEXT_PUBLIC_SALOFAN_CLUSTER=mainnet-beta` and rebuild. Set a browser-accessible RPC URL for that network and a public HTTPS metadata origin.
- By default launches use Raydium's platform config for the selected cluster. Set `NEXT_PUBLIC_SALOFAN_PLATFORM` only after provisioning your own LaunchLab PlatformConfig and verifying its allowed curve, migration rules, and fee distribution. No SALO platform fee is configured in this archive.
- Persist the SQLite database and metadata hostname across deployments. Apply the Prisma schema before starting. Use a persistent Node deployment for this version and back up the database. Add request limits before opening the launch endpoint to public traffic.
- After protocol migration, the form uses Raydium Trade API on Mainnet. The router must discover liquidity before it provides a quote. Devnet covers wallet integration and bonding-curve trading. The post-migration router in this version is Mainnet only.
- Build and start with `npm run build` and `npm start`. The network and other `NEXT_PUBLIC_*` settings are build-time settings. Run through one full launch lifecycle with test or controlled funds before opening to the public.

## Production container

Copy `.env.production.example` to `.env.production`, set the public RPC and origin, then run:

```bash
docker compose up --build -d
docker compose exec salofan npm run healthcheck
```

The application exposes `/api/health`. It checks the SQLite database and Solana RPC, and returns HTTP 503 when the service is degraded.

Create a consistent SQLite backup with `npm run db:backup`. Set `SALOFAN_DB_PATH` and `SALOFAN_BACKUP_DIR` for a container or scheduled job, and copy backups to storage outside the host.

Unset `NEXT_PUBLIC_SALOFAN_CLUSTER` to open the original simulator. Its trade APIs and simulation are disabled when the real-network interface is enabled.
# salofan
