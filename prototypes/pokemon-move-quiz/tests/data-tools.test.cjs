'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {parseCsv,mapLimit,gitBlobSha} = require('../scripts/refresh-data.cjs');
test('CSV reader preserves Korean names, quoted commas, quotes and line breaks', () => {
  assert.deepEqual(parseCsv('id,name,description\r\n1,피카츄,"a,b"\r\n2,"Farfetch\'d","a ""quote""\nand newline"\r\n'),[
    {id:'1',name:'피카츄',description:'a,b'},
    {id:'2',name:"Farfetch'd",description:'a "quote"\nand newline'},
  ]);
  assert.throws(()=>parseCsv('id,name\n1,"unfinished'),/Unterminated/);
});
test('concurrent refresh operations keep input order and enforce limit', async () => {
  let active=0;let peak=0;
  const result=await mapLimit([1,2,3,4,5],2,async value=>{active++;peak=Math.max(peak,active);await new Promise(resolve=>setImmediate(resolve));active--;return value*2;});
  assert.deepEqual(result,[2,4,6,8,10]);assert.equal(peak,2);
});
test('source provenance uses actual Git blob hashes',()=>{
  assert.equal(gitBlobSha(Buffer.alloc(0)),'e69de29bb2d1d6434b8b29ae775ad8c2e48c5391');
});
