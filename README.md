# Inventory & Supply Planning

Size purchase and production lots, plan inventory buffers, classify SKUs, check line capacity and release component orders in Markdown. Requires Mardo 1.2.8+.

```sh
mardo plugin install mardo.inventory-supply-eoq
```

For a local checkout run `mardo plugin install ./inventory-supply-eoq` from the repository root. Open **View → Command Palette** in a `.md` or `.markdown` file and search for **Supply**. Copy an example, paste it, then put the cursor inside the fence. Preview a chart, copy the Markdown plan or copy an SVG 1.1 to save as a file.

Everything runs offline. The only permission is `clipboard` for explicit copies. No clipboard reads, document edits, file access or shortcut bindings.

## Lots and service

```eoq
D 12000
S 48
H 3
days 300
p 120
tier 0 12
tier 800 11.8
tier 1400 11.4
L 6
sd 9
sL 1
service .975
```

The base EOQ is 619.68 units. Buying 1,400 at 11.40 minimizes annual cost across the tiers. Reorder at an inventory position of 329.52 units, including 89.52 units of safety stock.

![Three replenishment cycles with the reorder line and receipt dates](examples/cycle.svg)

`inventory` and `eoq` accept the same fields. Use one case-sensitive field per line, ordinary decimals, and `#` for whole-line comments.

| Fields | Meaning |
| --- | --- |
| `D S H` | Annual demand, fixed order cost and annual holding cost per unit. EOQ is `sqrt(2DS/H)`. Optional `price` adds purchase cost. |
| `days d p` | Working days per year default to 250. Daily demand `d` defaults to `D / days`. Provide production per day `p > d` for EPQ, which replaces H with `H × (1 − d/p)`. |
| `tier minimum price` | All-units prices start at zero quantity, with increasing thresholds and nonincreasing prices. Supply `H` or `carry` as an annual fraction of price. Tier costs include purchases. EPQ uses the base price. |
| `L sd sL service` | Mean lead days, daily demand SD, lead-time SD and probability of a stockout-free cycle. Both deviations default to zero and service defaults to 0.95. |
| `Q` | Explicit replenishment lot for fill rate. Otherwise use the best purchase tier or EOQ. A standalone reorder study needs `d` and `L`. |

Safety stock is `z × sqrt(L × sd² + d² × sL²)` under independent demand and lead time. With both deviations zero, safety stock and expected shortage are zero. Either source of variability alone can require a buffer. The reorder point adds mean lead-time demand. Fill rate estimates the share of units filled using the normal loss function and the order quantity. When lead time spans a positive whole number of cycles, the chart marks the order just after receipt.

## Single-period demand and SKU classes

```inventory
mean 450
sigma 85
cu 8
co 2
```

Underage cost `cu` and overage cost `co` give the critical fractile `cu / (cu + co)`. Both costs must be positive. Equal costs give a fractile of 0.5 and an order at the mean. The normal quantile requires a probability strictly between zero and one. Normal inversion uses Acklam's approximation and Halley refinement. The report shows the unconstrained result, the nonnegative order and its actual CDF. Lot sizes are continuous until display rounding.

```inventory
sku Bolt 1 100 90 120 110
sku Bearing 14 20 22 18 21
sku Cap 3 2 1 12 0
sku Filter 9 0 12 0 0
sku Seal 2 5 4 4 6
```

Each SKU has a name, nonnegative unit price and demand in 2–120 equal periods. At least one SKU must earn revenue. The [Pareto chart](examples/pareto.svg) sorts by descending revenue, then name. The SKU crossing 80% stays in A and the one crossing 95% stays in its current class. Zero-revenue items fall in C. Population CV up to 0.5 is X, through 1 is Y, and higher or idle demand is Z.

## Equipment and line capacity

```oee
planned 480
run 420
ideal .5
total 760
good 735
demand 800
station Cut .48
station Assemble .67
station Pack .4
```

Use a common time unit. OEE multiplies availability, performance and quality. Each factor must be at most 100%. Takt divides `available` time (defaults to `planned`) by target `demand`. The slowest station limits capacity. The minimum station count assumes divisible work. OEE and takt studies can run separately.

## Time-phased MRP

```bom
part Kit 1 1
part Frame 2 2
part Bolt 10 1
use Kit Frame 2
use Kit Bolt 4
use Frame Bolt 3
need Kit 6 12
receipt Bolt 3 8
```

`part` takes a name, initial stock and lead periods. `use` takes a parent, a child and units per parent. `need` and `receipt` take a name, period and quantity. The [release schedule](examples/releases.svg) shows 42 bolts in period 2 and 44 in period 4. A negative release signals an order that needs expediting.

The lot-for-lot calculation processes shared components at their deepest level, nets stock and scheduled receipts once per period, then offsets each planned receipt by lead time. Cycles, duplicate links and unsafe integer quantities stop the calculation.

## Bounds and checks

Use up to 96,000 UTF-16 units per block, 1,000 SKUs, 64 tiers or stations, 256 parts, 1,024 links and 2,400 active part-periods. Use single-token identifiers of at most 18 characters.

Run `npm test` for the three Node suites, `npm run bench` for the scale test or `npm run verify` on macOS for both Node and Apple JSC from both working directories, byte comparisons and `xmllint` checks. No dependencies to install.

[MIT license](LICENSE)
