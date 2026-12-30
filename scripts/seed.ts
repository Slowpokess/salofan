/**
 * Сід бази даних: українські мемкоїни + історія угод (random walk по кривій).
 * Запуск: bun scripts/seed.ts
 */
import { PrismaClient } from '@prisma/client'

const db = new PrismaClient()

// ---- Константи кривої (дзеркалять src/lib/curve.ts) ----
const INITIAL_VIRTUAL_SOL = 30
const INITIAL_VIRTUAL_TOKENS = 1_073_000_000
const TRADE_FEE = 0.01
const GRAD_THRESHOLD = 85
const SOL_USD = 140

interface CurveState {
  virtualSol: number
  virtualTokens: number
  realSol: number
}

function priceOf(s: { virtualSol: number; virtualTokens: number }) {
  return s.virtualSol / s.virtualTokens
}

function doBuy(s: CurveState, solIn: number) {
  const fee = solIn * TRADE_FEE
  const net = solIn - fee
  const k = s.virtualSol * s.virtualTokens
  const newVT = k / (s.virtualSol + net)
  const tokensOut = s.virtualTokens - newVT
  const next: CurveState = {
    virtualSol: s.virtualSol + net,
    virtualTokens: newVT,
    realSol: s.realSol + net,
  }
  return { tokensOut, solReceived: 0, next, price: priceOf(next) }
}

function doSell(s: CurveState, tokensIn: number) {
  const k = s.virtualSol * s.virtualTokens
  const newVS = k / (s.virtualTokens + tokensIn)
  const solOut = s.virtualSol - newVS
  const fee = solOut * TRADE_FEE
  const next: CurveState = {
    virtualSol: newVS,
    virtualTokens: s.virtualTokens + tokensIn,
    realSol: s.realSol - solOut,
  }
  return { tokensOut: 0, solReceived: solOut - fee, next, price: priceOf(next) }
}

// ---- Дані ----
const TRADERS = [
  'taras_bulba', 'salo_max', 'kyiv_whale', 'lviv_degen', 'odesa_shark',
  'kharkiv_pamp', 'dnipro_hodl', 'vinnytsia_vip', 'ternopil_top', 'cherkasy_chad',
  'sumy_sultan', 'poltava_pamp', 'zhytomyr_zhyr', 'rivne_racer', 'lutsk_legend',
  'chernihiv_chief', 'uzhhorod_ufo', 'franyk_ape', 'kropyv_king', 'mykolaiv_moon',
]

interface TokenSpec {
  name: string
  symbol: string
  description: string
  creator: string
  targetRealSol: number // до якого рівня прогнати криву
  ageHours: number // скільки годин "існує"
  volatility: number // волатильність random walk
}

const TOKENS: TokenSpec[] = [
  { name: 'Сало', symbol: 'SALO', description: 'Смачний, ситний, вічний. Головний український актив, який завжди в плюсі. Тримай сало — тримай профіт.', creator: 'salo_max', targetRealSol: 62.4, ageHours: 41, volatility: 0.9 },
  { name: 'Борщ', symbol: 'BORSCH', description: 'Червоний, гарячий, з пампушками. Графік такого ж насиченого кольору, як борщ у бабусі.', creator: 'taras_bulba', targetRealSol: 84.2, ageHours: 58, volatility: 1.1 },
  { name: 'Горілка', symbol: 'GORILKA', description: '40 градусів драйву на кожен трейд. Купуй — і графік поїде, як гості з весілля.', creator: 'kyiv_whale', targetRealSol: 33.7, ageHours: 24, volatility: 1.3 },
  { name: 'Ковбаска', symbol: 'KOVBA', description: 'Домашня ковбаска для всіх холдерів від Києва до Львова. Лінки на кривій, тугі як оболонка.', creator: 'lviv_degen', targetRealSol: 18.9, ageHours: 13, volatility: 1.0 },
  { name: 'Гарбуз', symbol: 'GARBUZ', description: 'Осінній класик. Гарбуз на кривій — найсмачніший. Росте сам, навіть без поливу.', creator: 'poltava_pamp', targetRealSol: 12.3, ageHours: 9, volatility: 1.2 },
  { name: 'Вушанка', symbol: 'VUSHKA', description: 'Козацька вушанка, що пампить взимку і влітку. Хто в шапці — той у профіті.', creator: 'chernihiv_chief', targetRealSol: 45.1, ageHours: 33, volatility: 0.8 },
  { name: 'Свинка', symbol: 'SVYNKA', description: 'Летить на місяць, хрюкаючи українською. Гідний спадкоємець сало-індустрії.', creator: 'zhytomyr_zhyr', targetRealSol: 71.8, ageHours: 47, volatility: 1.15 },
  { name: 'Соняшник', symbol: 'SUNYK', description: 'Вертався завжди. Росте до сонця за будь-якої погоди. Поля золоті — портфель теж.', creator: 'sumy_sultan', targetRealSol: 27.5, ageHours: 20, volatility: 0.95 },
  { name: 'Тризуб', symbol: 'TRYB', description: 'Державний знак — приватний профіт. Тримай тризуб, тримай оборону портфеля.', creator: 'kyiv_whale', targetRealSol: 56.2, ageHours: 37, volatility: 1.05 },
  { name: 'Козак', symbol: 'KOZAK', description: 'Запорізьке козацтво на Solana. Ходить в атаку на локальні топи з шаблею і ліквідністю.', creator: 'lutsk_legend', targetRealSol: 9.8, ageHours: 6, volatility: 1.4 },
  { name: 'Пампух', symbol: 'PAMPUH', description: 'Пампує сам себе. Пампушка з борщем — дует, що бере вершини.', creator: 'vinnytsia_vip', targetRealSol: 15.6, ageHours: 11, volatility: 1.25 },
  { name: 'Галушок', symbol: 'HALUSH', description: 'Галушки, що калібруються разом з графіком. Мякі на вході, пружні на виході.', creator: 'cherkasy_chad', targetRealSol: 22.4, ageHours: 16, volatility: 1.1 },
  { name: 'Налисник', symbol: 'NALYS', description: 'Млинці з маком і нульовим податком. Скролиш — і наливайся ліквідністю.', creator: 'odesa_shark', targetRealSol: 40.9, ageHours: 28, volatility: 0.9 },
  { name: 'Киянка', symbol: 'KIYANKA', description: 'Киянка (київська скалка) вибиває нові топи з будь-якого дна. Інструмент народного антидампа.', creator: 'dnipro_hodl', targetRealSol: 30.2, ageHours: 22, volatility: 1.2 },
  { name: 'Голубець', symbol: 'HOLOB', description: 'Голубець з рисом на кривій наполегливості. Загортає ліквідність, як капусто — начинку.', creator: 'rivne_racer', targetRealSol: 7.3, ageHours: 4, volatility: 1.3 },
  { name: 'Жбан', symbol: 'ZHBAN', description: 'Жбан української ліквідності. Наливає лише в довгострокові холдери.', creator: 'mykolaiv_moon', targetRealSol: 52.7, ageHours: 31, volatility: 0.85 },
  { name: 'Качка', symbol: 'KACHKA', description: 'Качка плаває попри все — навіть на червоному ринку. Крякає лише на ATH.', creator: 'uzhhorod_ufo', targetRealSol: 5.1, ageHours: 3, volatility: 1.45 },
  { name: 'Чобіт', symbol: 'CHOBIT', description: 'Козацькі чоботи топ-1. Стійкі до любого дампу, розшиті золотою стрічкою ATH.', creator: 'franyk_ape', targetRealSol: 3.4, ageHours: 2, volatility: 1.5 },
]

function randomBetween(min: number, max: number) {
  return min + Math.random() * (max - min)
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]
}

/** Проганяє криву до targetRealSol через random walk угод */
function simulate(spec: TokenSpec) {
  const state: CurveState = {
    virtualSol: INITIAL_VIRTUAL_SOL,
    virtualTokens: INITIAL_VIRTUAL_TOKENS,
    realSol: 0,
  }
  const trades: {
    type: string
    solAmount: number
    tokenAmount: number
    priceSol: number
    trader: string
    createdAt: Date
  }[] = []

  const startTime = new Date(Date.now() - spec.ageHours * 3600 * 1000)
  const totalMinutes = spec.ageHours * 60
  let t = 0
  let graduated = false

  // інтервал між угодами: 3-15 хв
  while (state.realSol < spec.targetRealSol && t < totalMinutes && !graduated) {
    t += randomBetween(3, 15)
    if (t > totalMinutes) break

    const drift = spec.targetRealSol > 0 ? (spec.targetRealSol - state.realSol) / spec.targetRealSol : 0
    const isBuy = Math.random() < 0.5 + drift * 0.45
    if (isBuy) {
      const solIn = randomBetween(0.05, 4) * spec.volatility
      const result = doBuy(state, solIn)
      if (result.next.realSol >= GRAD_THRESHOLD) graduated = true
      trades.push({
        type: 'buy',
        solAmount: solIn,
        tokenAmount: result.tokensOut,
        priceSol: result.price,
        trader: pick(TRADERS),
        createdAt: new Date(startTime.getTime() + t * 60 * 1000),
      })
      Object.assign(state, result.next)
    } else {
      // продаємо стільки, щоб вилучити помірну частку
      const solWanted = randomBetween(0.05, 1.8) * spec.volatility
      const k = state.virtualSol * state.virtualTokens
      const targetVS = Math.max(1, state.virtualSol - solWanted)
      const tokensIn = Math.max(0, k / targetVS - state.virtualTokens)
      if (tokensIn <= 0) continue
      const result = doSell(state, tokensIn)
      trades.push({
        type: 'sell',
        solAmount: result.solReceived,
        tokenAmount: tokensIn,
        priceSol: result.price,
        trader: pick(TRADERS),
        createdAt: new Date(startTime.getTime() + t * 60 * 1000),
      })
      Object.assign(state, result.next)
    }
  }

  const totalVolume = trades.reduce((acc, tr) => acc + tr.solAmount, 0)
  return {
    state,
    trades,
    graduated,
    createdAt: startTime,
    totalVolume,
  }
}

async function main() {
  console.log('Очищення бази...')
  await db.trade.deleteMany()
  await db.token.deleteMany()

  console.log('Створення токенів...')
  for (const spec of TOKENS) {
    const sim = simulate(spec)
    const token = await db.token.create({
      data: {
        name: spec.name,
        symbol: spec.symbol,
        description: spec.description,
        creator: spec.creator,
        avatarSeed: spec.symbol,
        virtualSol: sim.state.virtualSol,
        virtualTokens: sim.state.virtualTokens,
        realSol: sim.state.realSol,
        totalVolume: sim.totalVolume,
        graduated: sim.graduated,
        createdAt: sim.createdAt,
      },
    })
    for (const tr of sim.trades) {
      await db.trade.create({
        data: {
          tokenId: token.id,
          type: tr.type,
          solAmount: tr.solAmount,
          tokenAmount: tr.tokenAmount,
          priceSol: tr.priceSol,
          trader: tr.trader,
          isBot: false,
          createdAt: tr.createdAt,
        },
      })
    }
    const mcap = priceOf(sim.state) * 1_000_000_000 * SOL_USD
    console.log(
      `  ${spec.symbol}: realSol=${sim.state.realSol.toFixed(1)} mcap=$${(mcap / 1000).toFixed(1)}k trades=${sim.trades.length}${sim.graduated ? ' [GRADUATED]' : ''}`,
    )
  }

  const tokens = await db.token.count()
  const trades = await db.trade.count()
  console.log(`Готово: ${tokens} токенів, ${trades} угод.`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await db.$disconnect()
  })
