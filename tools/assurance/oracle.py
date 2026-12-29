"""Independent local V25 model arithmetic check. Run after npm run build:engine.

Python standard library only. Production supplies observations, never expected
balances or tax tables. Model assumptions are frozen to V24, not legal advice.
"""
import collections
from datetime import date
from decimal import Decimal as D, getcontext, ROUND_HALF_UP
import json
import math
from pathlib import Path
import subprocess
import sys

getcontext().prec = 42
ZERO = D(0)
DRAG = D("0.0035")
EPS = D("0.000001")
CAP = D(2100000)
BUFFER = D(5000)
ANCHOR = D("317447.66")
WASH = D(130000)
CHECKS = collections.Counter()
WORST = collections.defaultdict(lambda: ZERO)


def require(condition, message):
    if not condition:
        raise AssertionError(message)


# Independently transcribed from CSC i-Estimator, CPI reduced, claiming threshold.
# Gross pension p.a., fortnightly net, net lump, tax-free, taxable taxed and FAS.
# March Rail A, September 1 Rail B except prudent 100% dated September 9.
SOURCE = {
    ("rail-a", "60-40"): "78382.04 2924.68 574801.66 141581.47 433220.20 143700.42",
    ("source-825", "60-40"): "91776.03 3316.93 673024.21 160278.23 512745.98 168256.05",
    ("source-825", "65-35"): "99424.03 3611.09 588896.19 140243.46 448652.73 168256.05",
    ("source-825", "70-30"): "107072.03 3905.24 504768.16 120208.67 384559.49 168256.05",
    ("source-825", "100"): "152960.05 5504.01 0 0 0 168256.05",
    ("prudent-630", "60-40"): "88571.01 3102.79 649520.78 177975.75 471545.03 162380.20",
    ("prudent-630", "65-35"): "95951.93 3386.67 568330.69 155728.77 412601.91 162380.20",
    ("prudent-630", "70-30"): "103332.85 3670.55 487140.59 133481.80 353658.78 162380.20",
    ("prudent-630", "100"): "147713.96 5214.45 0 0 0 162485.36",
}


def position(identity):
    gross, net, lump, free, taxed, fas = map(D, SOURCE[identity].split())
    credit = 16 * gross
    capital = lump + ANCHOR
    a = min(capital, max(ZERO, CAP - BUFFER - credit))
    return dict(grossPension=gross, netPension=26 * net, lumpSum=lump,
                lumpTaxFree=free, lumpTaxableTaxed=taxed, lumpTaxableUntaxed=0,
                fas=fas, poolA=a, poolC=capital-a, capital=capital,
                dbSpecialValue=credit, tbcHeadroom=max(ZERO, CAP-credit),
                tbcExcess=max(ZERO, credit-CAP), hostplus=ANCHOR)


def close(group, actual, expected, label, tolerance=EPS):
    require(isinstance(actual, (int, D)) and not isinstance(actual, bool), (label, actual))
    delta = abs(D(actual) - expected)
    require(delta <= tolerance, (group, label, actual, expected, delta))
    CHECKS[group] += 1
    WORST[group] = max(WORST[group], delta)


def fields(group, got, expected, label):
    for key, value in expected.items():
        close(group, got[key], value, (label, key))


def rate(age):
    # Opening age, not the birthday that closes a row.
    cuts = [65, 75, 80, 85, 90, 95]
    return D([4, 5, 6, 7, 9, 11, 14][sum(age >= cut for cut in cuts)]) / 100


def tax(record):
    low = D(15 if record["year"] == "2026-27" else 14)
    gross = D(record["gross"])
    # Integrate marginal rate increments rather than summing bracket slices.
    increments = [(18200, low), (45000, 30-low), (135000, 7), (190000, 8)]
    owed = sum(max(ZERO, gross-cut)*increase for cut, increase in increments) / 100
    fields("tax", record, dict(tax=owed, net=gross*D(".98")-owed, inverse=gross), gross)


def opening(record, p):
    fields("provider", record["rail"], p, record["key"])
    lump = p["lumpSum"]
    for w in record["wash"]:
        washed = min(lump, WASH * w["cycles"])
        remaining = p["lumpTaxableTaxed"] * (lump-washed) / lump if lump else ZERO
        fields("wash", w, dict(washed=washed, taxableRemaining=remaining,
                               maxCycles=math.ceil(lump/WASH)), w["cycles"])


def flat(p, returns, budget, allow):
    a, c, pension = p["poolA"], p["poolC"], p["netPension"]
    yield dict(age=60, poolA=a, poolC=c, ending=a+c, shortfall=0, fundedSpend=0)
    for start, r in enumerate(returns, 60):
        minimum = a * rate(start)
        required = max(minimum, budget-pension)
        draw = min(required, a + min(0, a*r))
        reserve = c * (1+r-DRAG)
        available = pension + draw
        external = max(0, min(c, reserve, budget-available)) if allow else ZERO
        spent = min(budget, available+external)
        extra = max(0, available-budget)
        cost = c * DRAG
        a, c = a + a*r - draw, reserve + extra - external
        result = dict(age=start+1, poolA=a, poolC=c, ending=a+c, mandatoryDraw=minimum,
                      draw=draw, fundedSpend=spent, shortfall=budget-spent,
                      externalTaxDrag=cost, reinvestment=extra)
        if allow:
            result["poolCDraw"] = external
        yield result


def detailed(p, returns, policy="preserve", reserve=0, use_reserve=False,
             b=ZERO, one_off=0, events=False, flat_spend=None, adaptive=False):
    a, c, pension = p["poolA"], p["poolC"], p["netPension"]
    # The shipped workbench rounds the special value before computing
    # remaining transfer space. Opening allocation uses exact source cents.
    credit = p["dbSpecialValue"].quantize(D(1), rounding=ROUND_HALF_UP)
    space = max(ZERO, CAP - BUFFER - credit - a)

    def pay(amount, irregular=False):
        nonlocal a, b, c
        # Deplete accumulation before the pension account. The external
        # reserve is available only to the extent the selected policy permits.
        combined = a + b
        b = max(ZERO, b-amount)
        a = max(ZERO, combined-amount) - b
        available = c if policy == "after-abp" else ZERO
        if policy == "above-reserve" and (not irregular or use_reserve):
            available = max(ZERO, c-reserve)
        external = min(max(ZERO, amount-combined), available)
        c -= external
        return min(amount, combined) + external, external

    opening_paid, _ = pay(8000 if events else 0, True)
    yield dict(age=60, poolA=a, poolB=b, poolC=c, total=a+b+c, headroom=space,
               fundedTotalSpend=0, spendingShortfall=0, healthCostFunded=opening_paid)
    for start, r in enumerate(returns, 60):
        age = start+1
        budget = flat_spend if flat_spend is not None else (
            145000 if start < 70 else 98000 if start < 82 else 112000)
        if adaptive:
            zone = sum(a+b+c >= limit for limit in (600000, 1000000, 1500000, 1750000))
            budget = 70000 + D(budget-70000) * (70, 90, 100, 120, 135)[zone] / 100
        compulsory = a * rate(start)
        a += a*r - compulsory
        b += b*r*D(".85")
        c += c*(r-DRAG)
        excess = pension + compulsory - budget
        back = min(max(ZERO, excess), compulsory, space)
        space -= back
        a += back
        c += max(ZERO, excess) - back
        paid, external = pay(max(ZERO, -excess))
        shortfall = max(ZERO, -excess-paid)
        bill = D(one_off)/2 if age in (68, 69) else ZERO
        irregular, _ = pay(bill, True)
        medical, _ = pay(32000 if age == 83 and events else 0, True)
        transfer = max(ZERO, a-p["poolA"]) if age < 75 else ZERO
        c += transfer
        a -= transfer
        yield dict(age=age, poolA=a, poolB=b, poolC=c, total=a+b+c, headroom=space,
                   targetSpend=budget, fundedTotalSpend=budget-shortfall,
                   spendingShortfall=shortfall, poolCDraw=external, mandDraw=compulsory,
                   toABP=back, ceilingTransfer=transfer, oneOffFunded=irregular,
                   oneOffShortfall=bill-irregular, healthCostFunded=medical)


def estate(record):
    principal = D(630000)
    previous = D(700000)
    for row, got in zip(record["rows"], record["schedule"], strict=True):
        balance = D(row["abp"])
        principal = min(principal, balance)
        capacity = WASH if previous < 700000 else ZERO
        moved = min(capacity, principal)
        if record["method"] == "merged" and balance:
            principal *= 1-moved/balance
        else:
            principal -= moved
        taxable = principal * 2 / 3
        fields("estate", got, dict(wash=moved, capacity=capacity, dirty=principal,
                                   taxable=taxable, dbt=taxable*D(".17")), row["age"])
        previous = balance


def path(seed):
    # Reimplement the 32-bit xorshift stream in Python. Transcendentals use
    # libm at binary64 precision. Cash calculations use Decimal throughout.
    mask = (1 << 32)-1
    def uniform():
        nonlocal seed
        for shift in (13, -17, 5):
            seed ^= (seed << shift) & mask if shift > 0 else seed >> -shift
        return seed / (1 << 32)
    for _ in range(35):
        a, b = uniform(), uniform()
        require(min(a, b) >= 1e-9, "selected streams require no tail substitution")
        z = math.cos(math.tau*b)*math.sqrt(-2*math.log(a))
        yield D(str(max(-.55, min(.45, .05+.12*z))))


def replay(record, p, workbench):
    data = record if workbench else record["fan"]
    group = "workbench replay" if workbench else "flat replay"
    n = record["runs"]
    require(n == 20, n)
    offset = int(p["lumpSum"].quantize(D(1), rounding=ROUND_HALF_UP)) if workbench else 804588
    observations = [[] for _ in range(36)]
    counts = [collections.Counter() for _ in range(36)]
    for run in range(n):
        stream = list(path(record["seed"] + 7919*run + offset))
        if workbench:
            rows = detailed(p, stream, flat_spend=record["spend"])
        else:
            for year, actual in enumerate(record["returns"][run]):
                close("market", actual, stream[year], (run, year), D("1e-13"))
            rows = flat(p, stream, record["spend"], False)
        lifestyle = essentials = True
        for year, row in enumerate(rows):
            wealth = row["total" if workbench else "ending"]
            observations[year].append(wealth)
            actual = data["samples" if workbench else "paths"][year][run]
            close(group, actual, wealth, (run, year))
            if year:
                capital = wealth >= 500000
                funded = row["fundedTotalSpend" if workbench else "fundedSpend"]
                lifestyle &= record["spend"] - funded < D(".005")
                essentials &= 110000 - funded < D(".005")
                counts[year].update(dict(capital=capital, lifestyle=lifestyle,
                                         essentials=essentials, lifestyleAndCapital=lifestyle and capital,
                                         essentialsAndCapital=essentials and capital))
    for year, samples in enumerate(observations):
        samples.sort()
        fields("funding", data["funding"][year], counts[year], (group, year))
        for index, percentile in enumerate((10, 25, 50, 75, 90)):
            rank = (n-1)*percentile
            if workbench:
                expected = ((samples[n//2-1]+samples[n//2])/2
                            if percentile == 50 else samples[rank//100])
                actual = data["percentiles"][index][year]
            else:
                expected = samples[(rank+50)//100]
                actual = data[f"p{percentile}"][year]
            close("percentiles", actual, expected, (group, percentile, year))
    if workbench:
        for index, target in enumerate((500000, 1000000, 1500000, 2000000)):
            hits = sum(value >= target for value in observations[25])
            close("probability", data["probs"][index], D(hits)/n, target)


def chart(record, p):
    # Reconcile values actually sent to the three investment estate series.
    rows = detailed(p, [D(".05")]*35, flat_spend=110000)
    source = p["lumpSum"]
    taxable_part = p["lumpTaxableTaxed"]/source if source else ZERO
    previous = p["poolA"]
    for index, row in enumerate(rows):
        balance, external = row["poolA"]+row["poolB"], row["poolC"]
        source = min(source, balance)
        if 0 < index < 15 and previous+p["dbSpecialValue"] < CAP:
            source = max(ZERO, source-WASH)
        tax = source*taxable_part*D(".17")
        mid = row["total"]-tax-external*D(".075")
        high = balance*D(".83")+external*D(".765")
        for series, value in zip(record["series"], (row["total"], mid, high), strict=True):
            close("estate series", series[index], value, (record["basis"], record["key"], index))
        previous = balance


def calendar(record):
    start = date.fromisoformat(record["commencement"])
    stop = date(start.year+(start.month>=7), 7, 1)
    days = (stop-start).days
    length = (stop-date(stop.year-1, 7, 1)).days
    minimum = ZERO if start.month == 6 else D("840887.36")*rate(record["age"])*days/length
    fields("calendar", record, dict(elapsedDays=days, financialYearDays=length,
                                   minimum=minimum.quantize(D("1E1"), rounding=ROUND_HALF_UP)), start)


def bridge(record, p):
    # Illustrative redundancy bridge, not an under-60 provider quote.
    years = 60-record["age"]
    immediate = record["mode"] == "immediate"
    gross = p["grossPension"]
    vested = gross * (1-D(".031")*years)
    factor = 11 + (D(".2")*years if immediate else 0)
    pension = vested * 11/factor
    share = D(record["key"].split("-")[0])/100
    lump = 11*vested*(1-share)/share if years else p["lumpSum"]
    growth = (1+D(record["rate"]))**years
    saved = lump*growth if immediate else lump
    payout = D(143099)*12/13 if years else ZERO
    room = max(ZERO, CAP-16*pension)
    allocation = min(ANCHOR+saved, max(ZERO, room-BUFFER))
    expected = dict(pension60=pension, pensionStart=pension if immediate else 0,
                    netPf60=pension*p["netPension"]/gross/26, pssLumpAt60=saved,
                    pssLumpAtExit=lump if immediate else 0, vrCashAtExit=payout,
                    vrCashAt60=payout*growth, pre60GrossPension=pension*years if immediate else 0,
                    tbcCredit=16*pension, headroom=room, superEligibleAt60=ANCHOR+saved,
                    potentialAbpAt60=allocation, superOutsideAbp=ANCHOR+saved-allocation,
                    flexibleCapitalAt60=saved+payout*growth)
    fields("VR", record["outcome"], expected, (record["key"], years, immediate))


def pre60(record):
    # Value each stream at retirement, independently of the running balances.
    r = D(record["rate"])
    salary = D(record["sacrifice"])*26*D(".85")
    direct = max(0, record["phase3"]-record["sacrifice"])*26
    periods = [(ZERO, D(1)), (salary, D(1)),
               ((salary*3+direct)/4, D(".75"))] + [(salary+direct, D(1))]*5
    periods.append(((salary+direct)/2, D(".5")))
    future = ZERO
    discount = D(1)
    for amount, fraction in reversed(periods):
        future += amount * (1+r*fraction/2) * discount
        discount *= 1+r*fraction
    close("pre-retirement", record["capital"], future+24522*discount, record)


def reconcile(record):
    kind = record["kind"]
    if kind == "pre60":
        return pre60(record)
    if kind == "calendar":
        return calendar(record)
    if kind == "tax":
        return tax(record)
    if kind == "rates":
        age = record["age"]
        return fields(kind, record, dict(july=rate(age), birthday=rate(age-1)), age)
    if kind == "estate":
        return estate(record)
    identity = (record["basis"], record["key"])
    p = position(identity)
    if kind == "vr":
        return bridge(record, p)
    if kind == "chart":
        return chart(record, p)
    if kind == "opening":
        return opening(record, p)
    if kind == "replay":
        for workbench in (True, False):
            replay(record, p, workbench)
        return
    if kind == "flat":
        rows = flat(p, [D(record["rate"])]*35, record["spend"], record["allow"])
    elif kind == "workbench":
        opts = record["opts"]
        rows = detailed(p, [D(opts["abpReturn"])]*35, opts["poolCPolicy"],
                        opts.get("poolCReserve", 0), opts.get("useReserveForOneOffs", False),
                        D(opts["startAcc"]), opts["oneOff"], True, adaptive="policy" in opts)
    else:
        raise ValueError(kind)
    for row, expected in zip(record["rows"], rows, strict=True):
        fields(kind, row, expected, (identity, expected["age"]))


def main():
    if len(sys.argv) == 2:
        # Optional private receipt extracted locally from provider PDFs.
        # Only aggregate counts leave this step. Never publish that input.
        receipt = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8-sig"))
        require(len(receipt) == 9, "missing source documents")
        require({(r["basis"], r["key"]) for r in receipt} == set(SOURCE), "incomplete elections")
        for row in receipt:
            key = row["basis"], row["key"]
            date = "23/3/2026" if row["basis"] == "rail-a" else (
                "9/9/2026" if key == ("prudent-630", "100") else "1/9/2026")
            require(row["date"] == date, key)
            expected = position(key)
            for name in ["grossPension", "netPension", "lumpSum", "lumpTaxFree",
                         "lumpTaxableTaxed", "lumpTaxableUntaxed", "fas"]:
                close("source receipt", D(row[name]), expected[name], (key, name), ZERO)
    stream = subprocess.run(["node", str(Path(__file__).with_name("observe.mjs"))],
                            stdout=subprocess.PIPE, check=True)
    seen = collections.Counter()
    for line in stream.stdout.splitlines():
        record = json.loads(line, parse_float=D)
        try:
            reconcile(record)
        except Exception as error:
            params = {k: v for k, v in record.items() if not isinstance(v, (list, dict))}
            raise RuntimeError(params) from error
        seen[record["kind"]] += 1
    require(seen == dict(tax=40, rates=51, estate=2, opening=9, flat=144,
                         workbench=120, replay=24, chart=8, calendar=126, pre60=36, vr=192), seen)
    print("Production observations", dict(seen))
    for group in sorted(CHECKS):
        print(f"{group:18s} {CHECKS[group]:7d} checks, largest absolute difference {WORST[group]:.5g}")
    print(f"Passed {sum(CHECKS.values())} checks with financial tolerance {EPS} dollars")


if __name__ == "__main__":
    main()
