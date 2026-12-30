/**
 * Математика bonding curve (спрощена модель pump.fun)
 * Спільна для API, сид-скрипта та ринкового симулятора.
 */

export const TOTAL_SUPPLY = 1_000_000_000
export const INITIAL_VIRTUAL_SOL = 30
export const INITIAL_VIRTUAL_TOKENS = 1_073_000_000
export const REAL_SOL_THRESHOLD = 85 // градація на DEX
export const TRADE_FEE = 0.01 // 1% комісія
export const SOL_USD = 140 // фіксований курс SOL для демо

export interface CurveState {
  virtualSol: number
  virtualTokens: number
  realSol: number
}

export function priceOf(state: { virtualSol: number; virtualTokens: number }): number {
  return state.virtualSol / state.virtualTokens
}

export interface TradeResult {
  tokensOut: number
  solOut: number
  fee: number
  state: CurveState
  price: number
}

/** Купівля: вкладаємо solIn SOL, отримуємо токени */
export function buy(curve: CurveState, solIn: number): TradeResult {
  const fee = solIn * TRADE_FEE
  const solAfterFee = solIn - fee
  const k = curve.virtualSol * curve.virtualTokens
  const newVirtualTokens = k / (curve.virtualSol + solAfterFee)
  const tokensOut = curve.virtualTokens - newVirtualTokens
  const state: CurveState = {
    virtualSol: curve.virtualSol + solAfterFee,
    virtualTokens: newVirtualTokens,
    realSol: curve.realSol + solAfterFee,
  }
  return { tokensOut, solOut: 0, fee, state, price: priceOf(state) }
}

/** Продаж: віддаємо tokensIn токенів, отримуємо SOL */
export function sell(curve: CurveState, tokensIn: number): TradeResult {
  const k = curve.virtualSol * curve.virtualTokens
  const newVirtualSol = k / (curve.virtualTokens + tokensIn)
  const solOut = curve.virtualSol - newVirtualSol
  const fee = solOut * TRADE_FEE
  const received = solOut - fee
  const state: CurveState = {
    virtualSol: newVirtualSol,
    virtualTokens: curve.virtualTokens + tokensIn,
    realSol: curve.realSol - solOut,
  }
  return { tokensOut: 0, solOut: received, fee, state, price: priceOf(state) }
}

export function marketCapUsd(priceSol: number): number {
  return priceSol * TOTAL_SUPPLY * SOL_USD
}

export function progressPct(realSol: number): number {
  return Math.min(100, (realSol / REAL_SOL_THRESHOLD) * 100)
}
