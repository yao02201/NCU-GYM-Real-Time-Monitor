import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {messages,language,setLanguage,t,weekdayNames,archiveSummary} from '../web/i18n.mjs';

test('English is the default and both languages cover every key',()=>{
  assert.equal(language,'en');
  assert.deepEqual(Object.keys(messages.en).sort(),Object.keys(messages.zh).sort());
});
test('all static and dynamic translation references exist',()=>{
  const html=readFileSync(new URL('../web/index.html',import.meta.url),'utf8');
  const app=readFileSync(new URL('../web/app.mjs',import.meta.url),'utf8');
  const keys=[...html.matchAll(/data-i18n(?:-aria)?="([^"]+)"/g),...app.matchAll(/\bt\('([^']+)'/g)].map(match=>match[1]);
  for(const key of keys)assert.ok(messages.en[key]&&messages.zh[key],`Missing key ${key}`);
});
test('language changes labels and weekday names without changing statistics',()=>{
  setLanguage('zh');assert.equal(t('people'),'人');assert.equal(weekdayNames()[0],'週一');
  assert.ok(t('comfortRule',{limit:40}).includes('40'));
  setLanguage('en');assert.equal(weekdayNames()[0],'Mon');assert.equal(t('people'),'people');
});
test('archive sentence is concise and follows changing data dates',()=>{
  setLanguage('en');const en=archiveSummary('2026-03-21','2026-12-05',157);
  assert.ok(en.startsWith('Recorded '));assert.ok(en.endsWith('157 days of data'));
  setLanguage('zh');assert.ok(archiveSummary('2026-03-21','2026-12-05',157).includes('157'));
  setLanguage('en');
});
test('workout descriptions translate duration and scaled sample requirements',()=>{
  for(const lang of ['en','zh']) {
    setLanguage(lang);
    const args={minutes:120,hours:2,limit:40,denseSamples:90,sparseSamples:20};
    assert.ok(t('comfortRule',args).includes('120'));
    assert.ok(t('samplingMethod',args).includes('90'));
    assert.ok(t('samplingMethod',args).includes('20'));
    assert.ok(t('mobileHeatHint',args).includes('120'));
  }
  setLanguage('en');
});
test('settings defaults and visible controls match the simplified design',()=>{
  const html=readFileSync(new URL('../web/index.html',import.meta.url),'utf8');
  const app=readFileSync(new URL('../web/app.mjs',import.meta.url),'utf8');
  assert.match(html,/id="threshold"[^>]*value="40"/);
  assert.ok(!html.includes('id="minimum-days"'));
  assert.ok(!html.includes('data-i18n="redrawNote"'));
  assert.ok(!html.includes('class="hero-mark"'));
  assert.match(app,/MINIMUM_SAMPLE_DAYS = 3/);
  assert.match(html,/data-range="7"/);assert.ok(!html.includes('data-range="90"'));
  assert.match(html,/id="forecast-title"/);
});
