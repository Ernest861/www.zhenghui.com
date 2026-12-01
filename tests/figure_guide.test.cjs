'use strict';
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const html = fs.readFileSync('static/tools/figure-guide.html', 'utf8');
const match = html.match(/<script>\s*(const plots=[\s\S]*?)<\/script>/);
assert.ok(match, 'interactive guide script exists');
const nodes = Object.fromEntries(['question','relation','recommend-title','recommend-description','recommend-checks','chart','design','measurement','flow-title','flow-text','panel-text'].map(id => [id, {value:'', textContent:'', innerHTML:'', children:[], addEventListener(){}, replaceChildren(...x){this.children=x;}}]));
const document = {getElementById(id){assert.ok(nodes[id], `missing ${id}`);return nodes[id]}, createElement(){return {textContent:''}}};
const context=vm.createContext({document});
vm.runInContext(match[1], context);
assert.match(html, /<option value="category">/, 'categorical question is available');
const questions=['compare','change','association','effect','distribution','category'];
const relations=['independent','paired','summary'];
for (const q of questions) for (const r of relations) {
  nodes.question.value=q;nodes.relation.value=r;
  vm.runInContext('showPlot()',context);
  assert.ok(nodes['recommend-title'].textContent, `${q}/${r} title`);
  assert.equal(nodes['recommend-checks'].children.length,2,`${q}/${r} checks`);
  assert.ok(nodes.chart.innerHTML.includes('<g'),`${q}/${r} graphic`);
  assert.ok(!nodes.chart.innerHTML.includes('undefined'),`${q}/${r} graphic exists`);
}
function textFor(r) {nodes.question.value='category';nodes.relation.value=r;vm.runInContext('showPlot()',context);return [nodes['recommend-title'].textContent,nodes['recommend-description'].textContent,...nodes['recommend-checks'].children.map(x=>x.textContent)].join(' ')}
assert.match(textFor('independent'), /分母/);
assert.match(textFor('paired'), /ID/);
assert.match(textFor('paired'), /配对/);
assert.match(textFor('summary'), /分母/);
console.log('18/18 figure recommendations; categorical denominators and pairing checked');
