-- Baseline schema for a new PostgreSQL staging/production database.
CREATE SCHEMA IF NOT EXISTS "public";

CREATE TABLE "tokens" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "description" TEXT,
    "creator" TEXT NOT NULL,
    "avatarSeed" TEXT NOT NULL,
    "virtualSol" DOUBLE PRECISION NOT NULL DEFAULT 30,
    "virtualTokens" DOUBLE PRECISION NOT NULL DEFAULT 1073000000,
    "realSol" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "totalVolume" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "graduated" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "tokens_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "trades" (
    "id" TEXT NOT NULL,
    "tokenId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "solAmount" DOUBLE PRECISION NOT NULL,
    "tokenAmount" DOUBLE PRECISION NOT NULL,
    "priceSol" DOUBLE PRECISION NOT NULL,
    "trader" TEXT NOT NULL,
    "isBot" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "trades_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ChainLaunch" (
    "mint" TEXT NOT NULL,
    "cluster" TEXT NOT NULL,
    "protocol" TEXT NOT NULL DEFAULT 'raydium',
    "creator" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "image" TEXT,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "metadataVersion" TEXT NOT NULL DEFAULT 'v1',
    "migrationStatus" TEXT NOT NULL DEFAULT 'bonding_curve',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ChainLaunch_pkey" PRIMARY KEY ("mint")
);

CREATE TABLE "ChainTrade" (
    "id" TEXT NOT NULL,
    "signature" TEXT NOT NULL,
    "mint" TEXT NOT NULL,
    "pool" TEXT NOT NULL,
    "protocol" TEXT NOT NULL DEFAULT 'raydium',
    "cluster" TEXT NOT NULL DEFAULT 'devnet',
    "type" TEXT NOT NULL,
    "trader" TEXT NOT NULL,
    "solAmount" DOUBLE PRECISION NOT NULL,
    "tokenAmount" DOUBLE PRECISION NOT NULL,
    "priceSol" DOUBLE PRECISION NOT NULL,
    "slot" INTEGER NOT NULL,
    "blockTime" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ChainTrade_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ChainCandle" (
    "id" TEXT NOT NULL,
    "mint" TEXT NOT NULL,
    "intervalStart" TIMESTAMP(3) NOT NULL,
    "open" DOUBLE PRECISION NOT NULL,
    "high" DOUBLE PRECISION NOT NULL,
    "low" DOUBLE PRECISION NOT NULL,
    "close" DOUBLE PRECISION NOT NULL,
    "volumeSol" DOUBLE PRECISION NOT NULL,
    "volumeTokens" DOUBLE PRECISION NOT NULL,
    "tradeCount" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "ChainCandle_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ChainMarketState" (
    "mint" TEXT NOT NULL,
    "pool" TEXT,
    "protocol" TEXT NOT NULL DEFAULT 'raydium',
    "migrationStatus" TEXT NOT NULL DEFAULT 'bonding_curve',
    "beforeSignature" TEXT,
    "historyComplete" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ChainMarketState_pkey" PRIMARY KEY ("mint")
);

CREATE UNIQUE INDEX "tokens_symbol_key" ON "tokens"("symbol");
CREATE INDEX "trades_tokenId_createdAt_idx" ON "trades"("tokenId", "createdAt");
CREATE INDEX "ChainLaunch_cluster_published_createdAt_idx" ON "ChainLaunch"("cluster", "published", "createdAt");
CREATE UNIQUE INDEX "ChainTrade_signature_key" ON "ChainTrade"("signature");
CREATE INDEX "ChainTrade_mint_blockTime_idx" ON "ChainTrade"("mint", "blockTime");
CREATE INDEX "ChainCandle_mint_intervalStart_idx" ON "ChainCandle"("mint", "intervalStart");
CREATE UNIQUE INDEX "ChainCandle_mint_intervalStart_key" ON "ChainCandle"("mint", "intervalStart");

ALTER TABLE "trades" ADD CONSTRAINT "trades_tokenId_fkey" FOREIGN KEY ("tokenId") REFERENCES "tokens"("id") ON DELETE CASCADE ON UPDATE CASCADE;
