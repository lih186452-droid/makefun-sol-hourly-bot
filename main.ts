import { createInterface } from 'node:readline'

const states = new Map()
let warm = 0, high = 0, trades = 0, sent = 0

function decide(batch) {
  const {seq, bars, account, fills} = batch
  const hour = seq - warm
  const equity = Number(account.equity_quote_units)
  let cash = Number(account.cash_quote_units)
  high = Math.max(high, equity)
  const dd = 1 - equity / high
  trades += fills ? fills.filter(f => f.status !== 'rejected').length : sent
  const ranked = bars.map(b => {
    const s = states.get(b.symbol)
    const c = Number(b.c)
    if (!s.prices.length) s.prices.push(Number(b.o))
    const last = s.prices.at(-1)
    const range = (Math.max(last,+b.h) - Math.min(last,+b.l)) / last
    s.atr = s.atr === undefined ? range : .75*s.atr + .25*range
    s.ema = .7*(s.ema ?? last) + .3*c
    s.prices.push(c)
    if (s.prices.length > 13) s.prices.shift()
    const ret = n => c / s.prices[Math.max(0,s.prices.length-1-n)] - 1
    const path = s.prices.slice(1).reduce((sum,p,i) => sum + Math.abs(p-s.prices[i]),0)
    const efficiency = Math.abs(c-s.prices[0]) / (path || 1)
    const momentum = .45*ret(3)+.35*ret(6)+.2*ret(12)
    const score = momentum * (.6+efficiency) / Math.max(.004,s.atr)
    const pos = account.positions.find(p => p.symbol === b.symbol)
    const qty = BigInt(pos?.qty ?? 0)
    const value = Number(qty * BigInt(b.c) / s.scale)
    s.age = qty ? s.age+1 : 0
    s.peak = qty ? Math.max(s.peak,c) : 0
    const gain = qty ? value / Number(pos.cost_quote_units)-1 : 0
    const stop = dd >= .16 || gain <= -.055 ||
      c < s.peak*(1-Math.min(.06,Math.max(.025,3*s.atr))) ||
      (s.age >= 8 && gain < .01) || (score < 0 && c < s.ema)
    // Require new signals to clear round-trip costs plus one typical range.
    // Keep the first allocation and existing holdings responsive to direction.
    const hurdle = qty || hour===0 ? 0 : .003+s.atr
    return {symbol:b.symbol,s,qty,value,stop,score,up:ret(4)>0,
      eligible:momentum>hurdle && c>s.ema, rank:score+(qty ? .3 : 0)}
  }).sort((a,b) => b.rank-a.rank)
  if (hour < 0) return []
  const breadth = ranked.filter(x=>x.up).length / ranked.length
  const budget = (hour===0 ? .36 : .35+.6*breadth) * (dd>=.1 ? .35 : 1)
  const leaders = ranked.filter(x=>x.eligible && !x.stop).slice(0,4)
  const orders = []
  for (const x of ranked) {
    const {symbol,s,qty,value,stop} = x
    const base = {symbol,client_id:'h'+seq+'-'+symbol,max_slippage_bps:150}
    const weight = Math.min(.24,budget/4 * Math.min(1, Math.sqrt(.012/Math.max(.001,s.atr))))
    const target = leaders.includes(x) ? weight*equity : 0
    const review = hour%3===0 && hour<66
    const catchup = hour>=48 && hour<66 && trades+orders.length<8
    if (qty && (stop || (review && !target))) {
      orders.push({...base,side:'sell',qty:String(qty)})
    } else if (qty && ((review && value-target>.07*equity) || (catchup && value>10e6))) {
      const fraction = review && value-target>.07*equity ? 1-target/value : .2
      orders.push({...base,side:'sell',qty:String(BigInt(Math.floor(Number(qty)*fraction)))})
    } else if (dd<.16 && ((review && target-value>.045*equity) || (catchup && !qty))) {
      const amount = Math.floor(Math.min(cash*.995, target>value ? target-value : 5e6, .24*equity-value))
      if (amount>=1e6) {
        orders.push({...base,side:'buy',notional_quote_units:String(amount)})
        cash -= Math.ceil(amount*1.002)
      }
    }
  }
  return orders
}

for await (const line of createInterface({input:process.stdin})) {
  const msg = JSON.parse(line)
  if (msg.type==='done') break
  if (msg.type==='hello') {
    warm = msg.warmup_bars ?? 0
    high = Number(msg.capital.quote_units)
    for (const m of msg.symbols) states.set(m.symbol,{
      prices:[],age:0,peak:0,scale:10n**BigInt(m.qty_scale+m.price_scale-msg.capital.quote_scale)
    })
  } else if (msg.type==='batch') {
    const orders = decide(msg)
    sent = orders.length
    console.log(JSON.stringify({type:'reply',seq:msg.seq,orders}))
  }
}
