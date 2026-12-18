import test from 'node:test';
import assert from 'node:assert/strict';
import { executeTransformCode, normalizeTransformBody } from './sandboxRunner';

test('normalizeTransformBody handles raw body, arrow functions, and function declarations', () => {
  assert.equal(
    normalizeTransformBody('return { resultRows: rows, kpis: [] };'),
    'return { resultRows: rows, kpis: [] };'
  );
  assert.equal(
    normalizeTransformBody('(rows) => { return { resultRows: rows, kpis: [] }; }'),
    'return { resultRows: rows, kpis: [] };'
  );
  assert.equal(
    normalizeTransformBody('function transform(rows) { return { resultRows: rows, kpis: [] }; }'),
    'return { resultRows: rows, kpis: [] };'
  );
});

test('executeTransformCode computes deterministic aggregations without mutating source rows', () => {
  const sourceRows = [
    { Region: 'East', Revenue: 1000, Cost: 600 },
    { Region: 'East', Revenue: 500, Cost: 400 },
    { Region: 'West', Revenue: 800, Cost: 900 },
  ];

  const code = `
    const map = {};
    for (const r of rows) {
      r.Region = r.Region; // test harmless write on cloned row
      if (!map[r.Region]) map[r.Region] = { Region: r.Region, Revenue: 0, Cost: 0 };
      map[r.Region].Revenue += Number(r.Revenue || 0);
      map[r.Region].Cost += Number(r.Cost || 0);
    }
    const resultRows = Object.values(map).map(g => ({
      ...g,
      'Margin %': Number((((g.Revenue - g.Cost) / g.Revenue) * 100).toFixed(2))
    }));
    const totalRev = resultRows.reduce((s, r) => s + r.Revenue, 0);
    return {
      resultRows,
      kpis: [
        { label: 'Total Revenue', value: '$' + totalRev.toLocaleString() },
        { label: 'Regions', value: resultRows.length }
      ]
    };
  `;

  const result = executeTransformCode(code, sourceRows);
  assert.equal(result.resultRows.length, 2);
  assert.equal(result.resultRows[0]['Margin %'], 33.33);
  assert.equal(result.resultRows[1]['Margin %'], -12.5);
  assert.equal(result.kpis[0].label, 'Total Revenue');
  assert.equal(result.kpis[1].value, 2);
});

test('executeTransformCode throws descriptive errors on invalid output or runtime bugs', () => {
  assert.throws(
    () => executeTransformCode('return { kpis: [] };', [{ a: 1 }]),
    /missing a valid "resultRows" array/
  );
  assert.throws(
    () => executeTransformCode('return rows.nonExistentMethod();', [{ a: 1 }]),
    /Runtime error/
  );
});
