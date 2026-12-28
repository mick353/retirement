import assert from 'node:assert/strict';
import { loadInstruments } from './load-instruments.mjs';

const load = loadInstruments();
const rail = load('../retirement-core').railBOpeningPosition('70-30', 'source-825');
const { poolAAtAge, solveSpendAndReturn, solveSpendForPoolA, solveReturnForPoolA } = load('./solver');
const spend = 119000, ret = .0614;
const pin = { age: 70, value: poolAAtAge(rail, spend, ret, 70) };
const point = { age: 75, value: poolAAtAge(rail, spend, ret, 75) };
const result = {
  joint: solveSpendAndReturn(rail, pin, point),
  spend: solveSpendForPoolA(rail, 75, point.value, ret),
  ret: solveReturnForPoolA(rail, 75, point.value, spend),
  aboveCurrentCeiling: point.value > poolAAtAge(rail, rail.netPension, .02, 75),
};
assert.ok(result.joint.ok,'Joint solve must recover two points from a known plan');
assert.ok(Math.abs(result.joint.spend-119000)<10);
assert.ok(Math.abs(result.joint.realReturn-.0614)<.0001);
assert.ok(Math.abs(result.spend-119000)<1);
assert.ok(Math.abs(result.ret-.0614)<.00001);
assert.ok(result.aboveCurrentCeiling,'Fixture must require a return above the active lower-return ceiling');
console.log('Inverse solver: spend, return and joint numeric round-trips passed.');
