import assert from 'node:assert/strict';
import test from 'node:test';
import { buildSnapshotCounterMove } from '../src/data/countermove-snapshots.ts';
import { TRACKS } from '../src/data/tracks.ts';
import { analyzeCompetition, validateImportedTrack } from '../src/model/engine.ts';

test('3C laptop track computes reproducible 2D coordinates, distances, and differentiation verdict', () => {
  const analysis = analyzeCompetition(TRACKS[0]);
  // 自身品牌: X = 78*0.4 + 76*0.35 + 67*0.25 = 74.55 -> 74.6; Y = 48*0.45 + 46*0.3 + 51*0.25 = 48.15 -> 48.2
  assert.equal(analysis.self.productScore, 74.6);
  assert.equal(analysis.self.premiumScore, 48.2);
  assert.equal(analysis.self.verdict, 'differentiate');
  assert.equal(analysis.opportunityBand.band, '5500-6999');
  assert.equal(analysis.redOceanBand.band, '4000-5499');
  assert.equal(analysis.jdActions.length, 3);
  assert.equal(analysis.brandActions.length, 3);

  const brandB = analysis.evaluated.find(item => item.brand.id === 'brand-b')!;
  const brandD = analysis.evaluated.find(item => item.brand.id === 'brand-d')!;
  assert.equal(brandB.verdict, 'avoid');
  assert.equal(brandD.verdict, 'avoid');
  assert.ok(analysis.nearestRival.distanceToSelf > 0);
});

test('rival price-cut shock shifts rival premium downward while nudging product score upward', () => {
  const base = analyzeCompetition(TRACKS[0], { shockEnabled: false });
  const shocked = analyzeCompetition(TRACKS[0], { shockEnabled: true, shockBrandId: 'brand-b', shockPriceCutPct: 10 });
  const baseB = base.evaluated.find(item => item.brand.id === 'brand-b')!;
  const shockB = shocked.evaluated.find(item => item.brand.id === 'brand-b')!;
  assert.ok(shockB.productScore > baseB.productScore);
  assert.ok(shockB.premiumScore < baseB.premiumScore);
  assert.ok(shocked.self.productScore < base.self.productScore);
  assert.match(shocked.jdActions[0].detail, /降价 -10%/);
});

test('all three synthetic tracks evaluate cleanly and produce valid snapshot counter-moves', () => {
  for (const track of TRACKS) {
    const analysis = analyzeCompetition(track);
    assert.equal(analysis.evaluated.length, 5);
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

test('local JSON track validator accepts valid datasets and rejects malformed payloads', () => {
  const cloned = JSON.parse(JSON.stringify(TRACKS[0]));
  const parsed = validateImportedTrack(cloned);
  assert.ok(parsed);
  assert.equal(parsed.brands.length, 5);
  assert.equal(validateImportedTrack({ name: 'bad', priceBands: ['only-one'], brands: [] }), null);
});
