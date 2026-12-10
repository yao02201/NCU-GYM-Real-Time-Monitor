import test from 'node:test';
import assert from 'node:assert/strict';
import {composeChartSVG} from '../web/chart_export.mjs';

test('export includes a visible title, context, and matching legends around the chart',()=>{
  const svg=composeChartSVG({markup:'<svg width="400" height="200"><path d="M0 0 L10 10"/></svg>',width:400,height:200,title:'Average people by weekday',subtitle:'2026-12-01 — 2026-12-10',legend:[{label:'Mon',color:'#9E3F55'},{label:'Comfort ≤40',color:'#688a79',type:'dash'}]});
  assert.match(svg,/<title>Average people by weekday<\/title>/);
  assert.match(svg,/>Average people by weekday<\/text>/);
  assert.match(svg,/>Mon<\/text>/);
  assert.match(svg,/>Comfort ≤40<\/text>/);
  assert.match(svg,/stroke-dasharray="5 4"/);
  assert.match(svg,/<path d="M0 0 L10 10"/);
});

test('heatmap export preserves its color scale and special markers',()=>{
  const svg=composeChartSVG({markup:'<svg/>',width:850,height:286,title:'找個舒服的健身時段',legend:[{label:'資料不足',type:'fill',color:'#eeedf2'},{label:'舒適比例 0–100%',type:'gradient'},{label:'最佳歷史時段',type:'star'}]});
  assert.match(svg,/linearGradient/);assert.match(svg,/url\(#export-heat\)/);assert.match(svg,/★/);
  assert.match(svg,/>資料不足<\/text>/);assert.match(svg,/>最佳歷史時段<\/text>/);
});

test('export escapes labels and wraps long legends without clipping the chart',()=>{
  const svg=composeChartSVG({markup:'<svg/>',width:300,height:200,title:'A & B < 40',legend:Array.from({length:8},(_,i)=>({label:`Long weekday label ${i}`}))});
  assert.match(svg,/A &amp; B &lt; 40/);
  assert.match(svg,/width="720"/);
  assert.ok(Number(svg.match(/translate\(24 (\d+)\)/)[1])>124);
  assert.throws(()=>composeChartSVG({markup:'',width:0,height:200,title:'Empty'}),RangeError);
});
