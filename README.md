![make.fun bounty](https://make.fun/badge/u-anhtan7d123-hourly-solana-trading-c7512e04.svg)
![rank](https://make.fun/badge/u-anhtan7d123-hourly-solana-trading-c7512e04/lih186452-droid/makefun-sol-hourly-bot/rank.svg)
![reward](https://make.fun/badge/u-anhtan7d123-hourly-solana-trading-c7512e04/lih186452-droid/makefun-sol-hourly-bot/reward.svg)
[make.fun bounty](https://make.fun/bounty/u-anhtan7d123-hourly-solana-trading-c7512e04)

# Hourly Solana rotation

The bot ranks up to four leaders using 3, 6 and 12 hour returns. It divides momentum by recent true range as a fraction of price and rewards moves that travel consistently in one direction. The first open supplies missing history. Positive first-hour leaders can receive up to 9% each.

Every three hours the bot reviews positions. New entries must clear 30 basis points plus one smoothed relative true range and close above the EMA. Existing positions get a ranking bonus and a lower hurdle. Four-hour market breadth sets a 35–95% exposure budget. Volatility discounts, vacant slots and a 24% target cap can leave more cash idle.

Hourly exits cover trend reversals, a 5.5% cost loss, a 2.5–6% trailing stop and gains below 1% after eight bars. A 10% drawdown cuts the sizing budget and 16% triggers liquidation. From hour 48 the bot can trim positions or make small purchases if fewer than eight fills have occurred. New buying ends at index 66. The replay closes remaining positions.

## Run

Use Node 22.18+ and Python 3.10+. The bot reads replay NDJSON on stdin. The backtest defaults to the sibling kit and accepts a dataset directory as its first argument.

```sh
node main.ts < replay.ndjson
python3 backtest.py
python3 backtest.py ../u-anhtan7d123-hourly-solana-trading-c7512e04-kit/dataset
```

## Development replay

Each row starts fresh with 10,000 USDC. Orders fill at the next open. Equal-weight buy-and-hold starts at the first open. Both pay 15 bps per side including liquidation. Trades exclude automatic liquidation. The simulator assumes fills and omits pool impact and grader rejection checks.

| Start | Bars | Bot % | Hold % | Excess pp | Trades | Max DD % |
|---:|---:|---:|---:|---:|---:|---:|
| 0 | 136 | -4.034 | -8.906 | 4.872 | 36 | 4.183 |
| 0 | 72 | -4.034 | -7.085 | 3.051 | 36 | 4.183 |
| 8 | 72 | -1.030 | -2.891 | 1.861 | 36 | 3.105 |
| 16 | 72 | -2.307 | -6.628 | 4.321 | 26 | 2.438 |
| 24 | 72 | -2.675 | 1.874 | -4.549 | 38 | 2.843 |
| 32 | 72 | -1.010 | 0.017 | -1.028 | 36 | 1.518 |
| 40 | 72 | -2.310 | -0.605 | -1.705 | 38 | 2.310 |
| 48 | 72 | -1.696 | -4.870 | 3.174 | 26 | 1.696 |
| 56 | 72 | -0.087 | -4.347 | 4.259 | 14 | 0.388 |
| 64 | 72 | -0.682 | -3.039 | 2.357 | 18 | 0.682 |

Across nine overlapping windows the bot beat buy-and-hold six times (66.7%). Mean returns were -1.759% versus -3.064%, with mean excess of 1.305 percentage points. The entry hurdle raised median excess from 1.002 to 2.357 points and reduced average trades from 69.3 to 29.8. Full-window performance fell from -2.590% to -4.034%. The same entry cutoff applies throughout the 136-bar test.

All rolling returns were negative. These windows share a falling market and provide little evidence about sustained rallies or future profitability.
