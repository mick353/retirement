import assert from 'node:assert/strict';
import { loadInstruments } from './load-instruments.mjs';

// Exercise the Surface component's handlers and its actual canonical ledger.
const state = [];
let nextState = 0;
const jsx = (type, props) => typeof type === 'function' ? type(props) : { type, props: props ?? {} };
const canvas = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 600, height: 310 }) };
const load = loadInstruments({
  useState: (initial) => {
    const index = nextState++;
    if (!(index in state)) state[index] = typeof initial === 'function' ? initial() : initial;
    return [state[index], (value) => { state[index] = typeof value === 'function' ? value(state[index]) : value; }];
  },
  useMemo: (fn) => fn(),
  useEffect: () => {},
  useRef: () => ({ current: canvas }),
}, jsx);
const coreExports = load('../retirement-core');
const { DecisionSurface, surfaceProjection } = load('./surface');
const { money } = load('./format');

const rail = coreExports.railBOpeningPosition('70-30', 'source-825');
const adopted = [];
const props = { rail, spend: 119_000, realReturn: 0.05, targetAge: 75, theme: 'dark', onAdopt: (value) => adopted.push(value) };
const render = () => { nextState = 0; return DecisionSurface(props); };
const children = (node) => Array.isArray(node) ? node.flatMap(children) : node == null || typeof node !== 'object' ? [] : [node, ...children(node.props?.children)];
const content = (node) => Array.isArray(node) ? node.map(content).join('') : node == null || node === false ? '' : typeof node !== 'object' ? String(node) : content(node.props?.children);
const button = (tree, label) => {
  const match = children(tree).find((node) => node.type === 'button' && content(node).trim() === label);
  assert.ok(match, `Missing button: ${label}`);
  return match;
};

let tree = render();
const projection = surfaceProjection(props.rail, props.spend, props.realReturn, props.targetAge);
assert.ok(Math.abs(projection.total - projection.poolA - projection.poolC) < 0.001);
assert.match(content(tree), /Investments left at age 75/);
assert.ok(content(tree).includes(money(projection.total)), 'The exact current total is visible without pointer movement');
assert.ok(content(tree).includes(money(projection.poolA)));
assert.ok(content(tree).includes(money(projection.poolC)));
assert.doesNotMatch(content(tree), /hover to read/i);
assert.equal(button(tree, 'Modelled investments at age 75').props['aria-pressed'], true);

const chart = children(tree).find((node) => node.type === 'canvas');
chart.props.onClick({ clientX: 300, clientY: 150 });
tree = render();
assert.match(content(tree), /Selected alternative/);
const preview = children(tree).find((node) => node.props.className === 'surface-alternative');
assert.match(content(preview), /Use Pool C to cover gaps[\s\S]*Keep Pool C in reserve/);
assert.equal(adopted.length, 0, 'Selecting a point must not change the plan');
button(tree, 'Apply spending and return').props.onClick();
assert.equal(adopted.length, 1, 'Applying a selection changes the plan once');
assert.ok(adopted[0].spend >= 76_000 && adopted[0].spend <= 200_000);

state.length = 0;
Object.assign(props, { spend: 160_000, realReturn: 0.0519 });
tree = render();
const policies = children(tree).filter((node) => node.props.className === 'surface-policy');
assert.equal(policies.length, 2);
assert.match(content(policies[0]), /Use Pool C to cover gaps[\s\S]*Full spending funded through age 75[\s\S]*Spending actually funded\$2,400,000[\s\S]*Spending left unfunded\$0[\s\S]*Withdrawn from Pool C\$398,386[\s\S]*Investments left at age 75\$435,474/);
assert.match(content(policies[1]), /Keep Pool C in reserve[\s\S]*Spending shortfall starts at age 69[\s\S]*Spending actually funded\$2,001,614[\s\S]*Spending left unfunded\$398,386[\s\S]*Withdrawn from Pool C\$0[\s\S]*Investments left at age 75\$894,790/);

const reserveOnly = coreExports.calculateFlatRetirementLedger({ ...rail, spend: 160_000, realReturn: 0.0519, endAge: 75 });
assert.equal(Math.round(reserveOnly.at(-1).ending), 894_790, 'Existing reserve policy remains available to Lab');
const withdrawals = coreExports.calculateFlatRetirementLedger({ ...rail, spend: 160_000, realReturn: 0.0519, endAge: 75, drawPoolCForShortfall: true });
for (const row of withdrawals.slice(1)) {
  assert.ok(Math.abs(row.ending - (row.opening + row.investmentGrowth - row.draw - row.poolCDraw + row.reinvestment)) < 0.001);
  assert.ok(Math.abs(row.fundedSpend - 160_000) < 0.001);
}

props.spend = 200_000;
props.realReturn = 0.02;
tree = render();
assert.match(content(children(tree).find((node) => node.props.className === 'surface-policy')), /Spending shortfall starts at age/);
assert.match(content(tree), /Grey means a spending shortfall by age 75/);
console.log('Surface experience: pictured $160k scenario, reserve-only parity, funding shortfalls and explicit apply passed.');
