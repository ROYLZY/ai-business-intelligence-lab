import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAllocatedKeywordsCsv,
  buildMasterMarkdown,
  parseUploadedKeywordsCsv,
  parseUploadedSkusCsv,
  runFullPipeline,
} from '../src/engine/pipeline.ts';
import { KEYWORD_CSV_TEMPLATE, PRESET_BUNDLES, SKU_CSV_TEMPLATE } from '../src/engine/presets.ts';

test('all 3 preset bundles execute full 4-step pipeline with conserved budget & valid handoffs', () => {
  for (const id of ['proart16-spark', 'tx7-pro', 'rog-azoth'] as const) {
    const brief = PRESET_BUNDLES[id].defaultBrief;
    const out = runFullPipeline(brief);
    assert.equal(out.step1.verdict, 'act_now');
    assert.ok(out.step1.handoff.demandCvrBoostPct > 0);
    assert.ok(out.step2.handoff.opportunityBand.length > 0);
    assert.equal(out.step3.marginalStep, 10_000);
    assert.ok(out.step3.capSpread !== null && out.step3.capSpread > 0);

    // Step 3 -> Step 4 budget conservation: sum of SKU search budgets equals Step 3 jdSearchBudget
    const sumSkuBudgets = out.step4.skuAllocations.reduce((s, a) => s + a.allocatedBudget, 0);
    assert.equal(sumSkuBudgets, out.step3.handoff.jdSearchBudget);
    assert.ok(out.step4.finalUniqueCore > 0);

    const md = buildMasterMarkdown(out);
    assert.match(md, /领航 · 全域营销 AI 决策中枢/);
    assert.match(md, /小红书/);
    const csv = buildAllocatedKeywordsCsv(out);
    assert.match(csv, /周期建议预算/);
  }
});

test('upstream competitor shock in Step 2 automatically propagates pressure to Step 3 and alters downstream GMV & inflection', () => {
  const baseBrief = PRESET_BUNDLES['proart16-spark'].defaultBrief;
  const calm = runFullPipeline({ ...baseBrief, shockEnabled: false });
  const blitz = runFullPipeline({
    ...baseBrief,
    shockEnabled: true,
    shockType: 'traffic_blitz',
    shockIntensityPct: 12,
  });

  assert.ok(blitz.step2.handoff.extraCpcUpPct > 0);
  assert.ok(blitz.step3.effectivePressure.cpcUp > calm.step3.effectivePressure.cpcUp);
  assert.ok(blitz.step3.activeRow.stress.gmv < calm.step3.activeRow.stress.gmv);
});

test('ProArt 16 AI lexicon adoption expands unique coverage (48->54) and reduces SKU overlap (26->21)', () => {
  const brief = PRESET_BUNDLES['proart16-spark'].defaultBrief;
  const out = runFullPipeline({ ...brief, adoptAiLexicon: true });
  assert.equal(out.step4.baseUniqueCore, 48);
  assert.equal(out.step4.finalUniqueCore, 54);
  assert.equal(out.step4.baseOverlapCore, 26);
  assert.equal(out.step4.finalOverlapCore, 21);
  assert.equal(out.step4.aiEntriesAdopted, 27);
});

test('CSV upload parsers ingest custom SKUs & keywords and run end-to-end pipeline cleanly', () => {
  const skus = parseUploadedSkusCsv(SKU_CSV_TEMPLATE);
  const kws = parseUploadedKeywordsCsv(KEYWORD_CSV_TEMPLATE, 'custom.csv');
  assert.equal(skus.length, 2);
  assert.equal(kws.length, 3);

  const brief = {
    ...PRESET_BUNDLES['proart16-spark'].defaultBrief,
    customSkus: skus,
    customKeywords: kws,
    customIntelNote: '小红书本地 AI 笔记爆发，高意图搜索激增',
  };
  const out = runFullPipeline(brief);
  assert.equal(out.step1.topSignals[0].id, 'sig-custom-intel');
  assert.equal(out.step4.skuAllocations.length, 2);
});
