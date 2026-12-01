const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync(process.argv[2] || 'static/tools/figure-guide.html', 'utf8');
assert.match(html, /href="\/tools\/figure-guide-assets\/case-control-figure1\.pptx"[^>]*download/, 'case-control template download must be available');
for (const name of ['paired-figure-example.R','paired-figure-example.csv']) assert.ok(html.includes('/tools/figure-guide-assets/' + name), `practice download ${name} missing`);
const cases = [...html.matchAll(/<details class="reading-case"[^>]*>([\s\S]+?)<\/details>/g)];
assert.equal(cases.length, 4, 'four teaching cases');
for (const [, body] of cases) {
  const rows = [...body.matchAll(/<dl>([\s\S]+?)<\/dl>/g)];
  assert.equal(rows.length, 2, 'two relationships per case');
  for (const [, row] of rows) {
    assert.deepEqual([...row.matchAll(/<dt>([^<]+)<\/dt>/g)].map(match => match[1]),
      ['数据层', '概念层', '可视化表达']);
  }
}
const initial = html.match(/<p id="flow-text">([^<]*)<\/p>/);
assert.ok(initial, 'default flow must exist');
function checkMainPath(text, label) {
  const main = text.split('。')[0];
  assert.doesNotMatch(main, /Excluded|exclusions|Duplicates removed/i, `${label}: excluded items must not lead into included or analyzed items`);
  assert.match(text, /排除|excluded|exclusions/i, `${label}: explain the exclusion branch`);
}
checkMainPath(initial[1], 'initial observational flow');
const elements = new Map();
function get(id) {
  if (!elements.has(id)) elements.set(id, {value:'', textContent:'', innerHTML:'', addEventListener(){}, replaceChildren(){}});
  return elements.get(id);
}
const document = {getElementById:get, createElement(){return {textContent:''}}};
const script = html.match(/<script>([\s\S]*?)<\/script>/);
assert.ok(script, 'interactive script must exist');
const context = vm.createContext({document});
vm.runInContext(script[1], context);
for (const design of ['observational','trial','review','casecontrol','unclear']) {
  for (const measurement of ['simple','repeated','unclear']) {
    get('design').value=design; get('measurement').value=measurement;
    vm.runInContext('showFlow()',context);
    const result=get('flow-text').textContent;
    assert.ok(result && get('flow-title').textContent && get('panel-text').textContent, `${design}/${measurement} must render guidance`);
    if (['observational','trial','review'].includes(design)) checkMainPath(result, `${design}/${measurement}`);
    if (design === 'review') assert.match(result,/Duplicates removed/i, 'review must account for duplicate removal');
    if (design !== 'trial') assert.doesNotMatch(result,/Randomized|Allocation/, `${design} must not imply randomization`);
    if (design === 'review') assert.match(get('panel-text').textContent,/文献/, 'review guidance must not use participant measurement panels');
  }
}
for (const question of ['compare','change','association','effect','distribution','category']) {
  for (const relation of ['independent','paired','summary']) {
    get('question').value=question; get('relation').value=relation;
    for (const layer of ['plot-data','plot-concept','plot-encoding']) get(layer).textContent='';
    vm.runInContext('showPlot()',context);
    for (const layer of ['plot-data','plot-concept','plot-encoding'])
      assert.ok(get(layer).textContent.trim(), `${question}/${relation} must explain ${layer}`);
    assert.ok(get('recommend-title').textContent && get('recommend-description').textContent && get('chart').innerHTML, `${question}/${relation} must render`);
  }
}
console.log('PASS: default flow, 8 three-layer case rows, 15 design/measurement combinations and 18 three-layer figure selections');
