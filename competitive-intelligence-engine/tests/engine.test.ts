import assert from 'node:assert/strict';
import test from 'node:test';
import { buildSnapshotCounterMove } from '../src/data/countermove-snapshots.ts';
import { TRACKS } from '../src/data/tracks.ts';
import { analyzeCompetition, parseCsvBrands, validateImportedTrack } from '../src/model/engine.ts';

test('ProArt 16 Spark default track computes coordinates, proximity labels, whitespace band & 4-channel actions including Xiaohongshu', () => {
  const proart = TRACKS[0];
  assert.equal(proart.id, 'proart16-spark');
  const analysis = analyzeCompetition(proart);
  assert.equal(analysis.self.brand.name, '华硕 创16 RTX Spark');
  assert.equal(analysis.opportunityBand.band, '28000-39999');
  assert.equal(analysis.redOceanBand.band, '15000-22999');
  assert.equal(analysis.jdActions.length, 3);
  assert.equal(analysis.douyinActions.length, 3);
  assert.equal(analysis.xiaohongshuActions.length, 3);
  assert.equal(analysis.brandActions.length, 3);

  const macbook = analysis.evaluated.find(item => item.brand.id === 'macbook-pro')!;
  const mass10k = analysis.evaluated.find(item => item.brand.id === 'mass-10k')!;
  assert.equal(mass10k.verdict, 'avoid');
  assert.ok(macbook.proximityLabel.length > 0);
  assert.ok(analysis.nearestRival.distanceToSelf > 0);
});

test('all 4 new ASUS/ROG flagship tracks identify accurate whitespace & red-ocean bands', () => {
  const expected = [
    { id: 'tx7-pro', selfName: '华硕 天选7 Pro', whitespace: '8000-9999', redOcean: '6000-7999' },
    { id: 'rog-jueshen', selfName: 'ROG 绝神电竞显示器', whitespace: '3500-5499', redOcean: '1000-1999' },
    { id: 'rog-azoth', selfName: 'ROG 夜魔客制化键盘', whitespace: '1200-1899', redOcean: '300-699' },
    { id: 'vivobook16-se', selfName: '华硕 无畏16 SE', whitespace: '4000-4999', redOcean: '3000-3999' },
  ];

  for (const item of expected) {
    const track = TRACKS.find(t => t.id === item.id)!;
    assert.ok(track, `missing track ${item.id}`);
    const analysis = analyzeCompetition(track);
    assert.equal(analysis.self.brand.name, item.selfName);
    assert.equal(analysis.opportunityBand.band, item.whitespace);
    assert.equal(analysis.redOceanBand.band, item.redOcean);
    assert.equal(analysis.xiaohongshuActions.length, 3);
  }
});

test('three battle shock modes (price_cut, new_launch, traffic_blitz) shift coordinates and playbooks distinctly', () => {
  const proart = TRACKS[0];
  const base = analyzeCompetition(proart, { shockEnabled: false });
  const priceCut = analyzeCompetition(proart, { shockEnabled: true, shockType: 'price_cut', shockBrandId: 'macbook-pro', shockPriceCutPct: 10 });
  const newLaunch = analyzeCompetition(proart, { shockEnabled: true, shockType: 'new_launch', shockBrandId: 'macbook-pro', shockPriceCutPct: 10 });
  const traffic = analyzeCompetition(proart, { shockEnabled: true, shockType: 'traffic_blitz', shockBrandId: 'macbook-pro', shockPriceCutPct: 10 });

  const getMb = (a: typeof base) => a.evaluated.find(item => item.brand.id === 'macbook-pro')!;
  assert.ok(getMb(priceCut).productScore > getMb(base).productScore);
  assert.ok(getMb(priceCut).premiumScore < getMb(base).premiumScore);
  assert.ok(getMb(newLaunch).productScore > getMb(base).productScore);
  assert.ok(getMb(newLaunch).premiumScore > getMb(base).premiumScore);
  assert.ok(getMb(traffic).premiumScore > getMb(base).premiumScore);
  assert.match(traffic.jdActions[1].detail, /点击价|长尾词/);
});

test('all five monitored tracks evaluate cleanly and produce valid snapshot counter-moves', () => {
  assert.equal(TRACKS.length, 5);
  for (const track of TRACKS) {
    const analysis = analyzeCompetition(track);
    assert.equal(analysis.evaluated.length, 5);
    assert.equal(analysis.douyinActions.length, 3);
    assert.equal(analysis.xiaohongshuActions.length, 3);
    for (const moveType of ['price_cut', 'new_launch', 'traffic_blitz'] as const) {
      const snap = buildSnapshotCounterMove(analysis, {
        rivalName: analysis.nearestRival.brand.name,
        moveType,
        intensityPct: 8,
      });
      assert.ok(snap.jdPlaybook.length >= 2);
      assert.ok(snap.brandPlaybook.length >= 2);
    }
  }
});

test('local CSV and JSON track importers validate cleanly and reject malformed payloads', () => {
  const cloned = JSON.parse(JSON.stringify(TRACKS[0]));
  const parsed = validateImportedTrack(cloned);
  assert.ok(parsed);
  assert.equal(parsed.brands.length, 5);
  assert.equal(validateImportedTrack({ name: 'bad', priceBands: ['only-one'], brands: [] }), null);

  const csv = [
    '品牌名称,阵营标签,角色,市场份额%,均价元,产品硬实力,品牌溢价力',
    '创16 RTX Spark,自身,self,18,34999,86,68',
    'MacBook Pro 阵营,头部,premium,30,35999,80,93',
  ].join('\n');
  const fromCsv = parseCsvBrands(csv, TRACKS[0]);
  assert.ok(fromCsv);
  assert.equal(fromCsv.brands.length, 2);
  assert.equal(fromCsv.brands[0].avgPrice, 34999);
});
