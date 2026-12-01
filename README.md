# uk-ev-charging-cost

A small, dependency-free JavaScript library and command-line tool for working out what an electric car costs to charge and run in the UK, and how that compares with petrol or diesel.

It does the arithmetic people usually get slightly wrong:

- **charging losses**: the energy you pay for is more than the energy that ends up in the battery;
- **UK gallons**: 4.546 litres, not the US 3.785, which matters for any mpg comparison;
- **mixed tariffs**: a weighted rate when some charging happens off-peak and some doesn't;
- **break-even price**: the pence per kWh at which an EV stops being cheaper per mile than a fuel car.

**No tariffs, pump prices or car data are built in.** You pass in the rates you actually pay, so the results never go out of date.

## Who it's for

- Developers adding an EV cost estimate to a website, app or spreadsheet export
- Home Assistant and home-energy tinkerers who want "what did that charge cost?"
- Anyone who wants to check a running-cost claim with their own numbers

## Install

Requires Node.js 18.3 or later. No dependencies.

```sh
git clone https://github.com/pumadeer/uk-ev-charging-cost.git
cd uk-ev-charging-cost
npm test
```

Or copy `src/index.js` into your own project. It's one file with no imports.

## Command line

```sh
node bin/ev-cost.js --help
```

Or link it once with `npm link` and run `ev-cost` from anywhere.

The rates in these examples are illustrative, not current prices. Use your own.

**One charging session:** a 60 kWh battery from 20% to 80% on a 7p/kWh off-peak rate with a 7.4 kW home charger.

```console
$ ev-cost charge --battery 60 --from 20 --to 80 --rate 7 --power 7.4
Energy added to battery: 36.0 kWh
Energy drawn from supply: 40.0 kWh
Cost: £2.80
Time at 7.4 kW: 5h 24m
```

**A year of driving against a petrol car:** 8,000 miles, 3.5 mi/kWh, 7p/kWh, compared with a 45 mpg car on 135p/litre fuel.

```console
$ ev-cost compare --miles 8000 --mpkwh 3.5 --rate 7 --mpg 45 --fuel 135
EV:   £177.78 a year (2.2p a mile)
Fuel: £1,091.06 a year (13.6p a mile)
EV saves £913.28 a year
```

**The same driver relying on rapid public chargers** at 79p/kWh (no extra losses applied):

```console
$ ev-cost compare --miles 8000 --mpkwh 3.5 --rate 79 --efficiency 1 --mpg 45 --fuel 135
EV:   £1,805.71 a year (22.6p a mile)
Fuel: £1,091.06 a year (13.6p a mile)
EV costs £714.65 a year more
```

**The break-even electricity price** for that pairing:

```console
$ ev-cost breakeven --mpkwh 3.5 --mpg 45 --fuel 135
Above 43.0p per kWh, this EV costs more per mile than the fuel car.
```

Add `--json` to any command for machine-readable output.

## Library

```js
import {
  chargeCost,
  chargeTime,
  evCostPerMile,
  evAnnualCost,
  blendedRate,
  fuelCostPerMile,
  compareWithFuel,
  breakEvenPencePerKwh,
  convert,
} from './src/index.js';

chargeCost({ batteryKwh: 60, fromPct: 20, toPct: 80, pencePerKwh: 7 });
// { kwhAdded: 36, kwhFromGrid: 40, costPence: 280, costPounds: 2.8 }

const rate = blendedRate({ offPeakPencePerKwh: 7, peakPencePerKwh: 28, offPeakShare: 0.8 });
// 11.2

evAnnualCost({ annualMiles: 8000, milesPerKwh: 3.5, pencePerKwh: rate });
// { kwhFromGrid: 2539.68…, costPence: 28444.4…, costPounds: 284.44…, pencePerMile: 3.555… }

convert.kwhPer100kmToMilesPerKwh(16);
// 3.88…
```

| Function | Returns |
|---|---|
| `chargeEnergy({ batteryKwh, fromPct, toPct, efficiency? })` | kWh added to the battery and kWh drawn from the supply |
| `chargeCost({ batteryKwh, fromPct, toPct, pencePerKwh, efficiency? })` | the above plus cost in pence and pounds |
| `chargeTime({ batteryKwh, fromPct, toPct, powerKw, efficiency? })` | hours at a constant charging power |
| `evCostPerMile({ milesPerKwh, pencePerKwh, efficiency? })` | pence per mile |
| `evAnnualCost({ annualMiles, milesPerKwh, pencePerKwh, efficiency? })` | kWh, cost and pence per mile for a year |
| `blendedRate({ offPeakPencePerKwh, peakPencePerKwh, offPeakShare })` | weighted pence per kWh |
| `fuelCostPerMile({ mpg, pencePerLitre })` | pence per mile for petrol or diesel (UK mpg) |
| `compareWithFuel({ annualMiles, milesPerKwh, pencePerKwh, efficiency?, mpg, pencePerLitre })` | yearly EV and fuel costs, and the saving (negative if the EV costs more) |
| `breakEvenPencePerKwh({ milesPerKwh, efficiency?, mpg, pencePerLitre })` | electricity price at which both cost the same per mile |
| `convert.*` | kWh/100 km ↔ mi/kWh, Wh/mile ↔ mi/kWh |

Invalid input (a negative mileage, a charge that ends lower than it starts, an efficiency above 1) throws a `RangeError` rather than returning a misleading number.

## Assumptions, and where they break down

- **Charging efficiency defaults to 0.9.** Home AC charging typically loses around 10% between the meter and the battery. Most cars' mi/kWh readouts measure from the battery, so they leave those losses out. Pass `efficiency: 1` to ignore losses, or set your own figure if you've measured it.
- **Rapid DC charging** bypasses the car's on-board charger, so losses are usually lower than at home. Charging also slows as the battery fills, so `chargeTime` is a best case there.
- **Energy only.** Your electricity standing charge is paid whether or not you own an EV, so it's left out. The same goes for servicing, insurance, tax and depreciation.
- **Efficiency varies.** Real-world mi/kWh drops in winter, at motorway speeds and on short trips. Use a figure that matches your driving.
- **Prices change.** UK electricity prices move with the Ofgem price cap every quarter, and smart EV tariffs change too. Re-run with current rates rather than trusting an old result.

## Current UK rates and online calculators

This library is maintained by [JustWatt](https://justwatt.co.uk), an independent UK site covering EV charging, tariffs and running costs. If you want current UK figures to plug in, or would rather not run code, the [EV charging cost calculator](https://justwatt.co.uk/tools/ev-charging-cost/) does the same sums in the browser.

## Contributing

Corrections and improvements are welcome. Open an issue or a pull request, and add a worked example to `test/index.test.js` for any change to the maths. Questions and ideas go in [Discussions](https://github.com/pumadeer/uk-ev-charging-cost/discussions).

## Licence

[MIT](LICENSE). Use it, copy it, change it, ship it.
