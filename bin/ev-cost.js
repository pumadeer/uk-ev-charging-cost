#!/usr/bin/env node
import { parseArgs } from 'node:util';
import {
  chargeCost,
  chargeTime,
  evAnnualCost,
  compareWithFuel,
  breakEvenPencePerKwh,
  DEFAULT_EFFICIENCY,
} from '../src/index.js';

const HELP = `ev-cost: UK EV charging and running cost calculator

Usage:
  ev-cost charge   --battery <kWh> --from <%> --to <%> --rate <p/kWh> [--power <kW>]
  ev-cost annual   --miles <per year> --mpkwh <mi/kWh> --rate <p/kWh>
  ev-cost compare  --miles <per year> --mpkwh <mi/kWh> --rate <p/kWh> --mpg <UK mpg> --fuel <p/litre>
  ev-cost breakeven --mpkwh <mi/kWh> --mpg <UK mpg> --fuel <p/litre>

Options:
  --efficiency <0-1>  Grid-to-battery charging efficiency (default ${DEFAULT_EFFICIENCY})
  --json              Print the raw result as JSON
  -h, --help          Show this help

Examples:
  ev-cost charge --battery 60 --from 20 --to 80 --rate 7 --power 7.4
  ev-cost compare --miles 8000 --mpkwh 3.5 --rate 7 --mpg 45 --fuel 135
`;

const options = {
  battery: { type: 'string' },
  from: { type: 'string' },
  to: { type: 'string' },
  rate: { type: 'string' },
  power: { type: 'string' },
  miles: { type: 'string' },
  mpkwh: { type: 'string' },
  mpg: { type: 'string' },
  fuel: { type: 'string' },
  efficiency: { type: 'string' },
  json: { type: 'boolean' },
  help: { type: 'boolean', short: 'h' },
};

function num(values, key) {
  const raw = values[key];
  if (raw === undefined) throw new Error(`missing --${key}`);
  const n = Number(raw);
  if (!Number.isFinite(n)) throw new Error(`--${key} must be a number (got "${raw}")`);
  return n;
}

const gbp = (pounds) => `£${pounds.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const pence = (p) => `${p.toFixed(1)}p`;

function run(argv) {
  const { values, positionals } = parseArgs({ args: argv, options, allowPositionals: true });
  const command = positionals[0];
  if (values.help || !command) {
    process.stdout.write(HELP);
    return;
  }
  const efficiency = values.efficiency === undefined ? DEFAULT_EFFICIENCY : num(values, 'efficiency');
  let result;
  let lines;

  switch (command) {
    case 'charge': {
      const input = {
        batteryKwh: num(values, 'battery'),
        fromPct: num(values, 'from'),
        toPct: num(values, 'to'),
        efficiency,
      };
      const cost = chargeCost({ ...input, pencePerKwh: num(values, 'rate') });
      result = { ...cost };
      lines = [
        `Energy added to battery: ${cost.kwhAdded.toFixed(1)} kWh`,
        `Energy drawn from supply: ${cost.kwhFromGrid.toFixed(1)} kWh`,
        `Cost: ${gbp(cost.costPounds)}`,
      ];
      if (values.power !== undefined) {
        const time = chargeTime({ ...input, powerKw: num(values, 'power') });
        result.hours = time.hours;
        const h = Math.floor(time.hours);
        const m = Math.round((time.hours - h) * 60);
        lines.push(`Time at ${values.power} kW: ${h}h ${String(m).padStart(2, '0')}m`);
      }
      break;
    }
    case 'annual': {
      result = evAnnualCost({
        annualMiles: num(values, 'miles'),
        milesPerKwh: num(values, 'mpkwh'),
        pencePerKwh: num(values, 'rate'),
        efficiency,
      });
      lines = [
        `Electricity: ${Math.round(result.kwhFromGrid)} kWh a year`,
        `Cost: ${gbp(result.costPounds)} a year (${pence(result.pencePerMile)} a mile)`,
      ];
      break;
    }
    case 'compare': {
      result = compareWithFuel({
        annualMiles: num(values, 'miles'),
        milesPerKwh: num(values, 'mpkwh'),
        pencePerKwh: num(values, 'rate'),
        efficiency,
        mpg: num(values, 'mpg'),
        pencePerLitre: num(values, 'fuel'),
      });
      const verdict = result.savingPounds >= 0
        ? `EV saves ${gbp(result.savingPounds)} a year`
        : `EV costs ${gbp(-result.savingPounds)} a year more`;
      lines = [
        `EV:   ${gbp(result.ev.costPounds)} a year (${pence(result.ev.pencePerMile)} a mile)`,
        `Fuel: ${gbp(result.fuel.costPounds)} a year (${pence(result.fuel.pencePerMile)} a mile)`,
        verdict,
      ];
      break;
    }
    case 'breakeven': {
      const p = breakEvenPencePerKwh({
        milesPerKwh: num(values, 'mpkwh'),
        efficiency,
        mpg: num(values, 'mpg'),
        pencePerLitre: num(values, 'fuel'),
      });
      result = { breakEvenPencePerKwh: p };
      lines = [`Above ${pence(p)} per kWh, this EV costs more per mile than the fuel car.`];
      break;
    }
    default:
      throw new Error(`unknown command "${command}" (try --help)`);
  }

  process.stdout.write(values.json ? `${JSON.stringify(result, null, 2)}\n` : `${lines.join('\n')}\n`);
}

try {
  run(process.argv.slice(2));
} catch (err) {
  process.stderr.write(`ev-cost: ${err.message}\n`);
  process.exitCode = 1;
}
