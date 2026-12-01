/**
 * uk-ev-charging-cost
 *
 * Small, dependency-free helpers for working out what it costs to charge and
 * run an electric car in the UK, and how that compares with petrol or diesel.
 *
 * No tariffs, prices or fuel costs are built in. You pass in the rates you
 * actually pay, so the maths never goes out of date.
 *
 * Units used throughout:
 *   - money in pence (p), with pounds (£) returned alongside where useful
 *   - energy in kWh, power in kW
 *   - fuel economy in UK miles per gallon (1 UK gallon = 4.54609 litres)
 *   - EV efficiency in miles per kWh, as most UK cars show on the dashboard
 */

/** Litres in one imperial (UK) gallon. US gallons are 3.785 L and give the wrong answer. */
export const LITRES_PER_UK_GALLON = 4.54609;

/** Kilometres in one mile. */
export const KM_PER_MILE = 1.609344;

/**
 * Default charging efficiency: the share of energy drawn from the grid that
 * ends up stored in the battery. Home AC charging typically loses around
 * 10% to the on-board charger, cabling and battery heating, so 0.9 is a
 * reasonable default. Pass `efficiency: 1` to ignore losses.
 */
export const DEFAULT_EFFICIENCY = 0.9;

function assertPositive(name, value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive number (got ${value})`);
  }
}

function assertNonNegative(name, value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be zero or a positive number (got ${value})`);
  }
}

function assertEfficiency(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > 1) {
    throw new RangeError(`efficiency must be greater than 0 and no more than 1 (got ${value})`);
  }
}

function assertPercentRange(fromPct, toPct) {
  for (const [name, v] of [['fromPct', fromPct], ['toPct', toPct]]) {
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 100) {
      throw new RangeError(`${name} must be between 0 and 100 (got ${v})`);
    }
  }
  if (toPct <= fromPct) {
    throw new RangeError(`toPct (${toPct}) must be higher than fromPct (${fromPct})`);
  }
}

const toPounds = (pence) => pence / 100;

/**
 * Energy needed for a charging session.
 *
 * @param {object} o
 * @param {number} o.batteryKwh  Usable battery capacity in kWh.
 * @param {number} o.fromPct     State of charge at the start, 0 to 100.
 * @param {number} o.toPct       State of charge at the end, 0 to 100.
 * @param {number} [o.efficiency=0.9] Grid-to-battery efficiency, 0 to 1.
 * @returns {{ kwhAdded: number, kwhFromGrid: number }}
 */
export function chargeEnergy({ batteryKwh, fromPct, toPct, efficiency = DEFAULT_EFFICIENCY }) {
  assertPositive('batteryKwh', batteryKwh);
  assertPercentRange(fromPct, toPct);
  assertEfficiency(efficiency);
  const kwhAdded = batteryKwh * (toPct - fromPct) / 100;
  return { kwhAdded, kwhFromGrid: kwhAdded / efficiency };
}

/**
 * Cost of a single charging session.
 *
 * @param {object} o
 * @param {number} o.batteryKwh
 * @param {number} o.fromPct
 * @param {number} o.toPct
 * @param {number} o.pencePerKwh Price per kWh you pay, in pence.
 * @param {number} [o.efficiency=0.9]
 * @returns {{ kwhAdded: number, kwhFromGrid: number, costPence: number, costPounds: number }}
 */
export function chargeCost({ batteryKwh, fromPct, toPct, pencePerKwh, efficiency = DEFAULT_EFFICIENCY }) {
  assertNonNegative('pencePerKwh', pencePerKwh);
  const { kwhAdded, kwhFromGrid } = chargeEnergy({ batteryKwh, fromPct, toPct, efficiency });
  const costPence = kwhFromGrid * pencePerKwh;
  return { kwhAdded, kwhFromGrid, costPence, costPounds: toPounds(costPence) };
}

/**
 * Time a charging session takes at a constant power.
 *
 * Fine for home AC charging, which runs at a near-constant rate. Rapid DC
 * charging slows down as the battery fills, so treat the result as a
 * best case there.
 *
 * @param {object} o
 * @param {number} o.batteryKwh
 * @param {number} o.fromPct
 * @param {number} o.toPct
 * @param {number} o.powerKw  Charger power drawn from the supply, e.g. 7.4 for a typical home charger.
 * @param {number} [o.efficiency=0.9]
 * @returns {{ hours: number, kwhFromGrid: number }}
 */
export function chargeTime({ batteryKwh, fromPct, toPct, powerKw, efficiency = DEFAULT_EFFICIENCY }) {
  assertPositive('powerKw', powerKw);
  const { kwhFromGrid } = chargeEnergy({ batteryKwh, fromPct, toPct, efficiency });
  return { hours: kwhFromGrid / powerKw, kwhFromGrid };
}

/**
 * Cost per mile of driving an EV.
 *
 * @param {object} o
 * @param {number} o.milesPerKwh Efficiency as shown by the car (battery side).
 * @param {number} o.pencePerKwh
 * @param {number} [o.efficiency=0.9]
 * @returns {number} pence per mile
 */
export function evCostPerMile({ milesPerKwh, pencePerKwh, efficiency = DEFAULT_EFFICIENCY }) {
  assertPositive('milesPerKwh', milesPerKwh);
  assertNonNegative('pencePerKwh', pencePerKwh);
  assertEfficiency(efficiency);
  return pencePerKwh / (milesPerKwh * efficiency);
}

/**
 * Yearly charging cost for a given mileage. Energy only: the daily standing
 * charge on your electricity bill is paid whether or not you own an EV, so it
 * is left out.
 *
 * @param {object} o
 * @param {number} o.annualMiles
 * @param {number} o.milesPerKwh
 * @param {number} o.pencePerKwh
 * @param {number} [o.efficiency=0.9]
 * @returns {{ kwhFromGrid: number, costPence: number, costPounds: number, pencePerMile: number }}
 */
export function evAnnualCost({ annualMiles, milesPerKwh, pencePerKwh, efficiency = DEFAULT_EFFICIENCY }) {
  assertNonNegative('annualMiles', annualMiles);
  const pencePerMile = evCostPerMile({ milesPerKwh, pencePerKwh, efficiency });
  const kwhFromGrid = annualMiles / (milesPerKwh * efficiency);
  const costPence = annualMiles * pencePerMile;
  return { kwhFromGrid, costPence, costPounds: toPounds(costPence), pencePerMile };
}

/**
 * Weighted average price when charging is split between two rates, such as
 * an overnight off-peak rate and the daytime rate.
 *
 * @param {object} o
 * @param {number} o.offPeakPencePerKwh
 * @param {number} o.peakPencePerKwh
 * @param {number} o.offPeakShare Share of charging done off-peak, 0 to 1.
 * @returns {number} pence per kWh
 */
export function blendedRate({ offPeakPencePerKwh, peakPencePerKwh, offPeakShare }) {
  assertNonNegative('offPeakPencePerKwh', offPeakPencePerKwh);
  assertNonNegative('peakPencePerKwh', peakPencePerKwh);
  if (typeof offPeakShare !== 'number' || !Number.isFinite(offPeakShare) || offPeakShare < 0 || offPeakShare > 1) {
    throw new RangeError(`offPeakShare must be between 0 and 1 (got ${offPeakShare})`);
  }
  return offPeakShare * offPeakPencePerKwh + (1 - offPeakShare) * peakPencePerKwh;
}

/**
 * Cost per mile of a petrol or diesel car.
 *
 * @param {object} o
 * @param {number} o.mpg UK miles per gallon.
 * @param {number} o.pencePerLitre Pump price in pence per litre.
 * @returns {number} pence per mile
 */
export function fuelCostPerMile({ mpg, pencePerLitre }) {
  assertPositive('mpg', mpg);
  assertNonNegative('pencePerLitre', pencePerLitre);
  return (LITRES_PER_UK_GALLON / mpg) * pencePerLitre;
}

/**
 * Yearly running cost (energy or fuel only) of an EV against a petrol or
 * diesel car over the same mileage.
 *
 * @param {object} o
 * @param {number} o.annualMiles
 * @param {number} o.milesPerKwh
 * @param {number} o.pencePerKwh
 * @param {number} [o.efficiency=0.9]
 * @param {number} o.mpg
 * @param {number} o.pencePerLitre
 * @returns {{ ev: {costPence:number,costPounds:number,pencePerMile:number}, fuel: {costPence:number,costPounds:number,pencePerMile:number,litres:number}, savingPence: number, savingPounds: number }}
 *   A negative saving means the EV costs more (common when relying on rapid public chargers).
 */
export function compareWithFuel({ annualMiles, milesPerKwh, pencePerKwh, efficiency = DEFAULT_EFFICIENCY, mpg, pencePerLitre }) {
  const ev = evAnnualCost({ annualMiles, milesPerKwh, pencePerKwh, efficiency });
  const fuelPpm = fuelCostPerMile({ mpg, pencePerLitre });
  const fuelPence = annualMiles * fuelPpm;
  const savingPence = fuelPence - ev.costPence;
  return {
    ev: { costPence: ev.costPence, costPounds: ev.costPounds, pencePerMile: ev.pencePerMile },
    fuel: {
      costPence: fuelPence,
      costPounds: toPounds(fuelPence),
      pencePerMile: fuelPpm,
      litres: annualMiles * LITRES_PER_UK_GALLON / mpg,
    },
    savingPence,
    savingPounds: toPounds(savingPence),
  };
}

/**
 * Electricity price at which an EV costs the same per mile as a petrol or
 * diesel car. Handy for judging whether a public charger is worth it.
 *
 * @param {object} o
 * @param {number} o.milesPerKwh
 * @param {number} [o.efficiency=0.9]
 * @param {number} o.mpg
 * @param {number} o.pencePerLitre
 * @returns {number} pence per kWh
 */
export function breakEvenPencePerKwh({ milesPerKwh, efficiency = DEFAULT_EFFICIENCY, mpg, pencePerLitre }) {
  assertPositive('milesPerKwh', milesPerKwh);
  assertEfficiency(efficiency);
  return fuelCostPerMile({ mpg, pencePerLitre }) * milesPerKwh * efficiency;
}

/** Unit conversions between the efficiency figures you see in the UK and Europe. */
export const convert = {
  /** kWh per 100 km (common on European spec sheets) to miles per kWh. */
  kwhPer100kmToMilesPerKwh(kwhPer100km) {
    assertPositive('kwhPer100km', kwhPer100km);
    return (100 / KM_PER_MILE) / kwhPer100km;
  },
  /** Miles per kWh to kWh per 100 km. */
  milesPerKwhToKwhPer100km(milesPerKwh) {
    assertPositive('milesPerKwh', milesPerKwh);
    return (100 / KM_PER_MILE) / milesPerKwh;
  },
  /** Watt-hours per mile (some cars and apps show this) to miles per kWh. */
  whPerMileToMilesPerKwh(whPerMile) {
    assertPositive('whPerMile', whPerMile);
    return 1000 / whPerMile;
  },
  /** Miles per kWh to watt-hours per mile. */
  milesPerKwhToWhPerMile(milesPerKwh) {
    assertPositive('milesPerKwh', milesPerKwh);
    return 1000 / milesPerKwh;
  },
};
