import gzip
import json
from pathlib import Path
from statistics import mean, median
import subprocess
import sys

root = Path(__file__).resolve().parent
data = Path(sys.argv[1]) if len(sys.argv)>1 else root.parent / "u-anhtan7d123-hourly-solana-trading-c7512e04-kit/dataset"
meta = json.loads((data/"manifest.json").read_text())["symbols"]
scale = {}
series = {}
for m in meta:
    s = m["symbol"]
    scale[s] = 10**(m["price_scale"]+m["qty_scale"]-6)
    with gzip.open(data/m["file"]) as stream:
        series[s] = [dict(json.loads(line), symbol=s) for line in stream]
rows = list(zip(*series.values(), strict=True))
initial = 10_000_000_000


def replay(start, length):
    window = rows[start:start+length]
    cash = peak = initial
    dd = trades = 0
    qty = dict.fromkeys(series, 0)
    cost = qty.copy()
    pending = []
    with subprocess.Popen(["node","--experimental-strip-types",str(root/"main.ts")],
                          stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True) as proc:
        def send(**msg):
            print(json.dumps(msg), file=proc.stdin, flush=True)

        send(type="hello", protocol="agent-fun/bars-replay/v1", seed=1,
             symbols=meta, capital=dict(quote="USDC",quote_scale=6,quote_units=str(initial)),
             bar_interval="1h", first_close_ms=window[0][0]["t"], latency_bars=1,
             caps=dict(max_weight_bps=2500), fees=dict(fee_bps=10,slippage_bps=5), warmup_bars=0)
        for i, bars in enumerate(window):
            assert len({b["t"] for b in bars}) == 1
            prices = {b["symbol"]:int(b["o"]) for b in bars}
            fills = []
            for order in pending:
                s = order["symbol"]
                p = prices[s]
                if order["side"] == "buy":
                    n = int(order["notional_quote_units"])
                    assert n >= 1_000_000
                    debit = (n*10015+9999)//10000
                    cash -= debit
                    cost[s] += debit
                    qty[s] += n*scale[s]//p
                else:
                    q = int(order["qty"])
                    assert 0 < q <= qty[s]
                    cash += q*p*9985//(scale[s]*10000)
                    cost[s] = cost[s]*(qty[s]-q)//qty[s]
                    qty[s] -= q
                assert cash >= 0
                trades += 1
                fills.append(dict(status="filled",symbol=s,side=order["side"],client_id=order["client_id"]))
            marked = sum(qty[b["symbol"]]*int(b["c"])//scale[b["symbol"]] for b in bars)
            equity = cash+marked
            peak = max(peak,equity)
            dd = max(dd,1-equity/peak)
            positions = [dict(symbol=s,qty=str(qty[s]),cost_quote_units=str(cost[s])) for s in qty if qty[s]]
            account = dict(cash_quote_units=str(cash),positions=positions,equity_quote_units=str(equity))
            send(type="batch",seq=i,t=bars[0]["t"],bars=bars,fills=fills,account=account)
            reply = json.loads(proc.stdout.readline())
            assert reply["type"]=="reply" and reply["seq"]==i
            pending = reply["orders"]
            assert len(pending)<=16
        final = cash+marked*9985//10000
        send(type="done",seq=length,reason="end",account=dict(positions=[],cash_quote_units=str(final),equity_quote_units=str(final)))
        proc.stdin.close()
        assert proc.wait(timeout=5)==0
    bot = 100*(final/initial-1)
    hold = 100*(mean(int(b["c"])/int(a["o"]) for a,b in zip(window[0],window[-1]))*9985/10015-1)
    result = bot,hold,bot-hold,trades,100*max(dd,1-final/peak)
    print(f"{start:3} {length:3}",*(f"{v:8.3f}" for v in result))
    return result


print("start n     bot%    hold%   excess  trades    DD%")
replay(0,len(rows))
results = [replay(i,72) for i in range(0,len(rows)-71,8)]
bot,hold,excess,trades,dd = zip(*results)
print("rolling", " ".join(f"{k}={v:.3f}" for k,v in dict(
    mean_bot=mean(bot),mean_hold=mean(hold),mean_excess=mean(excess),
    win_pct=100*mean(x>0 for x in excess),median_excess=median(excess),
    mean_trades=mean(trades),min_trades=min(trades),max_dd=max(dd)).items()))
