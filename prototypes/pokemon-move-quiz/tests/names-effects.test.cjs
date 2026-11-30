'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {PokemonNameCatalog,QuizRound,MoveOrderPolicy}=require('../domain.js');
const {AnswerEffects}=require('../effects.js');
const {buildNameSnapshot}=require('../scripts/refresh-data.cjs');
const names=require('../data/pokemon-names.json');
const data=require('../data/pokemon-data.json');
const catalog=new PokemonNameCatalog(names.pokemon);
const make=()=>new QuizRound(data.pokemon.find(p=>p.id===908),data.moves,new MoveOrderPolicy(),catalog);

test('national catalog resolves all 1,025 species in Korean, English and identifier form',()=>{
  assert.equal(names.meta.speciesCount,1025);assert.equal(names.pokemon.length,1025);assert.equal(new Set(names.pokemon.map(p=>p.id)).size,1025);
  for(const p of names.pokemon)for(const name of [p.name,p.englishName,p.slug])assert.equal(catalog.resolve(name),p.id,name);
});
test('name normalization handles spaces, case, punctuation, accents and gender-distinct names',()=>{
  for(const name of ['피 카 츄',' PIKACHU ','Ｐｉｋａｃｈｕ'])assert.equal(catalog.resolve(name),25);
  assert.equal(catalog.resolve('Mr Mime'),122);assert.equal(catalog.resolve('type-null'),772);assert.equal(catalog.resolve('flabebe'),669);
  assert.equal(catalog.resolve('니드런♀'),29);assert.equal(catalog.resolve('니드런♂'),32);assert.equal(catalog.resolve('nidoran-f'),29);assert.equal(catalog.resolve('nidoran-m'),32);
});
test('unknown name and partial name do not consume attempts or reveal the answer',()=>{
  const round=make();for(const name of ['피카츄우','마스카','123','<img src=x onerror=alert(1)>'])assert.equal(round.guess(name).kind,'invalid-name');
  assert.equal(round.snapshot().attempts.length,0);assert.equal(round.snapshot().answer,null);assert.equal(round.snapshot().status,'active');
});
test('valid species outside the roster are accepted as wrong; aliases do not double count',()=>{
  const outside = names.pokemon.find(p => p.id === 122);
  assert.ok(!data.pokemon.some(p => p.id === outside.id));
  const round=make();assert.equal(round.guess(outside.name).kind,'wrong');assert.equal(round.guess(outside.englishName).kind,'duplicate');
  assert.deepEqual(round.snapshot().attempts,[outside.name]);assert.equal(round.guess('meowscarada').kind,'correct');
});
test('full national names are generated independently of the question roster',()=>{
  const snapshot=buildNameSnapshot([{id:'152',identifier:'chikorita'}],[{pokemon_species_id:'152',local_language_id:'3',name:'치코리타'},{pokemon_species_id:'152',local_language_id:'9',name:'Chikorita'}],[],'2026-11-30');
  assert.equal(snapshot.pokemon[0].name,'치코리타');assert.equal(snapshot.meta.speciesCount,1);
  assert.throws(()=>buildNameSnapshot([{id:'152',identifier:'chikorita'}],[],[],'today'),/Incomplete/);
});

function target(){
  return {dataset:{},animations:[],animate(frames,options){let resolve;const animation={frames,options,canceled:false,finished:new Promise(done=>{resolve=done;}),cancel(){this.canceled=true;resolve();}};this.animations.push(animation);return animation;}};
}
test('wrong answers shake left and right and set the red-card state',()=>{
  const card=target(),image=target();const effects=new AnswerEffects(card,image,{reduced:false});effects.wrong();
  assert.equal(card.dataset.feedback,'wrong');assert.equal(card.animations.length,1);
  assert.ok(card.animations[0].frames.some(f=>f.transform==='translateX(-9px)'));assert.ok(card.animations[0].frames.some(f=>f.transform==='translateX(8px)'));
});
test('success animates card and photo together; give-up has different photo and card motions',()=>{
  const card=target(),image=target();const effects=new AnswerEffects(card,image,{reduced:false});effects.reveal('solved');
  assert.equal(card.dataset.outcome,'solved');assert.equal(card.animations.length,1);assert.equal(image.animations.length,1);
  const successFrames=image.animations[0].frames;effects.reveal('given-up');
  assert.equal(card.dataset.outcome,'given-up');assert.notDeepEqual(image.animations[1].frames,successFrames);assert.equal(image.animations[1].frames[0].filter,'grayscale(1)');
  assert.equal(card.animations[0].canceled,true);assert.equal(image.animations[0].canceled,true);
});
test('clearing effects cancels old animations and removes error/outcome state',()=>{
  const card=target(),image=target();const effects=new AnswerEffects(card,image,{reduced:false});effects.wrong();effects.wrong();
  assert.equal(card.animations[0].canceled,true);effects.clear();assert.equal(card.animations[1].canceled,true);assert.equal(card.dataset.feedback,'');assert.equal(card.dataset.outcome,'');
});
test('reduced-motion mode keeps status and red feedback while suppressing movement',()=>{
  const card=target(),image=target();const effects=new AnswerEffects(card,image,{reduced:true});effects.wrong();assert.equal(card.dataset.feedback,'wrong');effects.reveal('solved');
  assert.equal(card.dataset.outcome,'solved');assert.equal(card.animations.length,0);assert.equal(image.animations.length,0);
});
