import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  chargeEnergy,
  chargeCost,
  chargeTime,
  evCostPerMile,
  evAnnualCost,
  blendedRate,
  fuelCostPerMile,
  compareWithFuel,
  breakEvenPencePerKwh,
  convert,
} from '../src/index.js';

const close = (actual, expected, tolerance = 1e-6) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `expected ${expected}, got ${actual}`);

// Worked examples. Every expected value is worked out by hand in the comment.

test('60 kWh battery, 20% to 80%, 90% efficiency: 36 kWh added, 40 kWh from the supply', () => {
  // 60 x 0.6 = 36 kWh; 36 / 0.9 = 40 kWh
  const r = chargeEnergy({ batteryKwh: 60, fromPct: 20, toPct: 80, efficiency: 0.9 });
  close(r.kwhAdded, 36);
  close(r.kwhFromGrid, 40);
});

test('same session at 7p/kWh costs £2.80', () => {
  // 40 kWh x 7p = 280p
  const r = chargeCost({ batteryKwh: 60, fromPct: 20, toPct: 80, pencePerKwh: 7, efficiency: 0.9 });
  close(r.costPence, 280);
  close(r.costPounds, 2.8);
});

test('ignoring losses: 36 kWh at 25p/kWh costs £9.00', () => {
  const r = chargeCost({ batteryKwh: 60, fromPct: 20, toPct: 80, pencePerKwh: 25, efficiency: 1 });
  close(r.costPence, 900);
});

test('rapid charge: 77 kWh, 10% to 80% at 79p/kWh, no losses, costs £42.58', () => {
  // 77 x 0.7 = 53.9 kWh; 53.9 x 79 = 4258.1p
  const r = chargeCost({ batteryKwh: 77, fromPct: 10, toPct: 80, pencePerKwh: 79, efficiency: 1 });
  close(r.costPence, 4258.1);
});

test('40 kWh from the supply on a 7.4 kW charger takes about 5.4 hours', () => {
  // 40 / 7.4 = 5.4054 h
  const r = chargeTime({ batteryKwh: 60, fromPct: 20, toPct: 80, powerKw: 7.4, efficiency: 0.9 });
  close(r.hours, 40 / 7.4);
});

test('4 mi/kWh at 7p: 1.75p a mile without losses, 1.94p with 90% efficiency', () => {
  close(evCostPerMile({ milesPerKwh: 4, pencePerKwh: 7, efficiency: 1 }), 1.75);
  close(evCostPerMile({ milesPerKwh: 4, pencePerKwh: 7, efficiency: 0.9 }), 7 / 3.6);
});

test('8,000 miles at 3.5 mi/kWh and 25p, no losses: £571.43 a year', () => {
  // 8000 / 3.5 = 2285.714 kWh; x 25 = 57142.86p
  const r = evAnnualCost({ annualMiles: 8000, milesPerKwh: 3.5, pencePerKwh: 25, efficiency: 1 });
  close(r.kwhFromGrid, 8000 / 3.5);
  close(r.costPounds, 571.4285714, 1e-6);
});

test('80% off-peak at 7p and 20% at 28p blends to 11.2p/kWh', () => {
  // 0.8 x 7 + 0.2 x 28 = 5.6 + 5.6
  close(blendedRate({ offPeakPencePerKwh: 7, peakPencePerKwh: 28, offPeakShare: 0.8 }), 11.2);
});

test('45 mpg at 150p/litre is 15.15p a mile (UK gallon)', () => {
  // 4.54609 / 45 = 0.1010242 L/mile; x 150 = 15.1536p
  close(fuelCostPerMile({ mpg: 45, pencePerLitre: 150 }), 4.54609 / 45 * 150);
  close(fuelCostPerMile({ mpg: 45, pencePerLitre: 150 }), 15.1536, 1e-4);
});

test('10,000 miles: EV at 4 mi/kWh and 8p vs 50 mpg at 140p saves £1,050.68', () => {
  // EV: 10000 / (4 x 0.9) = 2777.78 kWh x 8 = 22222.22p
  // Fuel: 10000 x 4.54609 / 50 = 909.218 L x 140 = 127290.52p
  const r = compareWithFuel({
    annualMiles: 10000, milesPerKwh: 4, pencePerKwh: 8, efficiency: 0.9, mpg: 50, pencePerLitre: 140,
  });
  close(r.ev.costPence, 22222.2222, 1e-3);
  close(r.fuel.litres, 909.218, 1e-3);
  close(r.fuel.costPence, 127290.52, 1e-2);
  close(r.savingPounds, 1050.683, 1e-3);
});

test('relying on rapid chargers can cost more than petrol: the saving goes negative', () => {
  // EV: 8000 / 3.5 x 79 = 180571.43p; fuel: 8000 x 4.54609 / 45 x 135 = 109106.16p
  const r = compareWithFuel({
    annualMiles: 8000, milesPerKwh: 3.5, pencePerKwh: 79, efficiency: 1, mpg: 45, pencePerLitre: 135,
  });
  assert.ok(r.savingPence < 0);
  close(r.savingPence, 109106.16 - 180571.4286, 1e-2);
});

test('break-even electricity price matches the fuel cost per mile', () => {
  // 45 mpg at 150p = 15.1536p/mile; x 3.5 mi/kWh x 1 = 53.04p/kWh
  const p = breakEvenPencePerKwh({ milesPerKwh: 3.5, efficiency: 1, mpg: 45, pencePerLitre: 150 });
  close(p, 15.15363 * 3.5, 1e-3);
  close(evCostPerMile({ milesPerKwh: 3.5, pencePerKwh: p, efficiency: 1 }), fuelCostPerMile({ mpg: 45, pencePerLitre: 150 }));
});

test('unit conversions round-trip', () => {
  // 16 kWh/100 km: 100 km = 62.137 miles; 62.137 / 16 = 3.8836 mi/kWh
  close(convert.kwhPer100kmToMilesPerKwh(16), 3.8836, 1e-4);
  close(convert.milesPerKwhToKwhPer100km(convert.kwhPer100kmToMilesPerKwh(16)), 16);
  close(convert.milesPerKwhToWhPerMile(4), 250);
  close(convert.whPerMileToMilesPerKwh(250), 4);
});

test('bad inputs throw a RangeError instead of returning nonsense', () => {
  assert.throws(() => chargeEnergy({ batteryKwh: 60, fromPct: 80, toPct: 20 }), RangeError);
  assert.throws(() => chargeEnergy({ batteryKwh: 60, fromPct: 0, toPct: 120 }), RangeError);
  assert.throws(() => chargeEnergy({ batteryKwh: 0, fromPct: 0, toPct: 50 }), RangeError);
  assert.throws(() => evCostPerMile({ milesPerKwh: 4, pencePerKwh: 7, efficiency: 0 }), RangeError);
  assert.throws(() => evCostPerMile({ milesPerKwh: 4, pencePerKwh: 7, efficiency: 1.2 }), RangeError);
  assert.throws(() => evAnnualCost({ annualMiles: -1, milesPerKwh: 4, pencePerKwh: 7 }), RangeError);
  assert.throws(() => blendedRate({ offPeakPencePerKwh: 7, peakPencePerKwh: 28, offPeakShare: 1.5 }), RangeError);
  assert.throws(() => fuelCostPerMile({ mpg: '45', pencePerLitre: 150 }), RangeError);
});

test('efficiency defaults to 0.9 when not given', () => {
  const r = chargeEnergy({ batteryKwh: 60, fromPct: 20, toPct: 80 });
  close(r.kwhFromGrid, 40);
});
