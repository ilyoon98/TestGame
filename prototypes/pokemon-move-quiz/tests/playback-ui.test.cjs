'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {ManualScheduler,flush}=require('./manual-scheduler.cjs');
const data=require('../data/pokemon-data.json');
const domain=require('../domain.js');
const playback=require('../playback.js');
const names=require('../data/pokemon-names.json');
const effectLibrary=require('../effects.js');

// A small DOM stand-in checks rendering contracts and event wiring, not browser layout.
function documentFixture(){
  const ids=[...fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').matchAll(/id="([^"]+)"/g)].map(m=>m[1]);
  class Element {
    textContent='';hidden=false;disabled=false;value='';dataset={};children=[];attributes={};handlers={};
    style={setProperty(){}};
    addEventListener(name,handler){(this.handlers[name]??=[]).push(handler);}
    emit(name,event={}){for(const handler of this.handlers[name]??[])handler(event);}
    setAttribute(name,value){this.attributes[name]=value;}
    getAttribute(name){return this.attributes[name]??null;}
    removeAttribute(name){delete this.attributes[name];}
    replaceChildren(...children){this.children=children;}
    querySelectorAll(){return [];}
    focus(){this.emit('focus');}
    select(){}
    showModal(){this.open=true;}
    close(){this.open=false;this.emit('close');}
    getBoundingClientRect(){return {left:0,top:0,right:100,bottom:100};}
  }
  const elements=Object.fromEntries(ids.map(id=>[id,new Element()]));
  const document=new Element();document.hidden=false;
  document.getElementById=id=>{assert.ok(elements[id],`HTML element ${id} exists`);return elements[id];};
  document.createElement=()=>new Element();
  return {document,elements,window:new Element()};
}
function viewFixture(){
  const fixture=documentFixture();const context=vm.createContext({...fixture});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../view.js'),'utf8'),context);
  const effects={calls:[],clear(){},wrong(){this.calls.push('wrong');},reveal(kind){this.calls.push(kind);}};
  const view=new context.PokeQuizView.QuizView({reduced:true},effects);
  const round={status:'active',totalMoves:3,revealed:[],attempts:[],answer:null};
  const session={roundNumber:1,solved:0,poolSize:data.pokemon.length};view.render(round,session);
  const state={playing:true,available:true,busy:false,intervalMs:1000,canSlowDown:true,canSpeedUp:true};
  view.renderPlayback(state);return {...fixture,view,round,session,state,effects};
}
test('playing UI shows pause icon and interval, with manual plus hidden',()=>{
  const {elements:e}=viewFixture();
  assert.equal(e['pool-count'].textContent,data.pokemon.length);
  assert.equal(e['playback-symbol'].textContent,'Ⅱ');assert.equal(e['playback-label'].textContent,'일시정지');
  assert.equal(e['playback-status'].textContent,'자동 공개 중');assert.equal(e['playback-speed'].textContent,'1초에 1개');assert.equal(e['reveal-button'].hidden,true);
});
test('paused UI shows play icon, paused state and enabled manual plus',()=>{
  const {elements:e,view,state}=viewFixture();view.renderPlayback({...state,playing:false,intervalMs:1500});
  assert.equal(e['playback-symbol'].textContent,'▶');assert.equal(e['playback-label'].textContent,'재생');assert.equal(e['playback-status'].textContent,'일시정지 상태');
  assert.equal(e['playback-speed'].textContent,'1.5초에 1개');assert.equal(e['reveal-button'].hidden,false);assert.equal(e['reveal-button'].disabled,false);
  assert.equal(e['playback-button'].getAttribute('aria-label'),'자동 공개 재생');
});
test('during animation pause and speed stay usable; manual plus and next-round wait',()=>{
  const {elements:e,view,state}=viewFixture();view.renderPlayback({...state,playing:false,busy:true});view.setBusy(true);
  assert.equal(e['reveal-button'].disabled,true);assert.equal(e['playback-button'].disabled,false);assert.equal(e['slower-button'].disabled,false);
  assert.equal(e['pokemon-name'].disabled,false);assert.equal(e['giveup-button'].disabled,false);assert.equal(e['next-button'].disabled,true);
});
test('speed limits disable the matching direction and exhaustion disables playback',()=>{
  const {elements:e,view,state,round,session}=viewFixture();view.renderPlayback({...state,intervalMs:500,canSpeedUp:false});
  assert.equal(e['faster-button'].disabled,true);assert.equal(e['slower-button'].disabled,false);
  view.render({...round,totalMoves:0},session);view.renderPlayback({...state,available:false,playing:false});
  assert.equal(e['playback-status'].textContent,'모든 기술 공개 완료');assert.equal(e['playback-button'].disabled,true);assert.equal(e['reveal-button'].hidden,true);
});

function appFixture(){
  const fixture=documentFixture();const scheduler=new ManualScheduler();let view;
  class TestView {
    constructor(){view=this;}setBusy(value){this.busy=value;}
    render(round,session){this.round=round;this.session=session;}
    renderPlayback(state){this.playback=state;}
    async addMove(move){this.latest=move;}
    showMessage(message){this.message=message;}announce(message){this.announcement=message;}
    showGuessFeedback(kind,message){this.feedbackKind=kind;this.message=message;}
    clearGuessFeedback(){this.feedbackKind=null;this.message='';}
  }
  fixture.window.setTimeout=(callback,delay)=>scheduler.after(delay,callback);
  fixture.window.clearTimeout=scheduler.cancel;fixture.window.matchMedia=()=>({matches:true});
  const context=vm.createContext({...fixture,performance:{now:scheduler.now},location:{search:'?seed=controls-test'},URLSearchParams,PokeQuizDomain:domain,PokeQuizPlayback:playback,PokeQuizEffects:effectLibrary,PokeQuizView:{QuizView:TestView,TYPES:{},CATEGORIES:{}}});
  // Real view names are only used for the announcement, so register all data types here.
  for(const move of data.moves){context.PokeQuizView.TYPES[move.type]=[move.type];context.PokeQuizView.CATEGORIES[move.category]=move.category;}
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../main.js'),'utf8'),context);
  context.startPokemonQuiz(data, names);
  return {...fixture,scheduler,view};
}
test('app wires autoplay, pause, manual plus, speed and resume controls together',async()=>{
  const {elements:e,scheduler,view}=appFixture();assert.equal(view.round.revealed.length,1);
  await scheduler.advance(1000);assert.equal(view.round.revealed.length,2);
  e['playback-button'].emit('click');assert.equal(view.playback.playing,false);
  e['reveal-button'].emit('click');await flush();assert.equal(view.round.revealed.length,3);
  await scheduler.advance(3000);assert.equal(view.round.revealed.length,3);
  e['faster-button'].emit('click');assert.equal(view.playback.intervalMs,500);
  e['playback-button'].emit('click');await scheduler.advance(500);assert.equal(view.round.revealed.length,4);
});
test('input focus pauses; giving up stops; next round auto-starts with chosen speed',async()=>{
  const {elements:e,scheduler,view}=appFixture();e['slower-button'].emit('click');
  e['pokemon-name'].focus();assert.equal(view.playback.playing,false);await scheduler.advance(5000);assert.equal(view.round.revealed.length,1);
  e['giveup-button'].emit('click');assert.equal(view.round.status,'active');assert.equal(e['giveup-dialog'].open,true);
  e['confirm-giveup-button'].emit('click');assert.equal(view.round.status,'given-up');assert.equal(view.playback.available,false);assert.equal(scheduler.jobs.size,0);
  e['next-button'].emit('click');assert.equal(view.session.roundNumber,2);assert.equal(view.round.revealed.length,1);assert.equal(view.playback.playing,true);assert.equal(view.playback.intervalMs,1500);
  await scheduler.advance(1500);assert.equal(view.round.revealed.length,2);
});
test('a correct answer stops all future reveals and counts success',async()=>{
  const {elements:e,scheduler,view}=appFixture();
  const session=new domain.QuizSession(data.pokemon,domain.seededRandom('controls-test'),p=>new domain.QuizRound(p,data.moves,new domain.MoveOrderPolicy()));
  const round=session.next();round.giveUp();e['pokemon-name'].value=round.snapshot().answer.name;
  e['guess-form'].emit('submit',{preventDefault(){}});assert.equal(view.round.status,'solved');assert.equal(view.session.solved,1);assert.equal(view.playback.available,false);
  await scheduler.advance(5000);assert.equal(view.round.revealed.length,1);
});
test('opening instructions or hiding the tab pauses automatic reveals',async()=>{
  const {elements:e,document,scheduler,view}=appFixture();e['help-button'].emit('click');assert.equal(view.playback.playing,false);assert.equal(e['help-dialog'].open,true);
  e['playback-button'].emit('click');document.hidden=true;document.emit('visibilitychange');await scheduler.advance(5000);
  assert.equal(view.playback.playing,false);assert.equal(view.round.revealed.length,1);
});

test('nonexistent names show a validation message without counting as wrong',()=>{
  const {elements:e,view}=appFixture();e['pokemon-name'].value='없는포켓몬123';
  e['guess-form'].emit('submit',{preventDefault(){}});
  assert.equal(view.feedbackKind,'invalid-name');assert.equal(view.message,'그런 포켓몬은 없어요.');assert.equal(view.round.attempts.length,0);
});
test('a real name outside the question roster is a wrong guess, not an invalid name',()=>{
  const outside = names.pokemon.find(p => p.id === 122);
  assert.ok(!data.pokemon.some(p => p.id === outside.id));
  const {elements:e,view}=appFixture();e['pokemon-name'].value=outside.name;e['guess-form'].emit('submit',{preventDefault(){}});
  assert.equal(view.feedbackKind,'wrong');assert.equal(view.round.attempts[0],outside.name);
  e['pokemon-name'].emit('input');assert.equal(view.feedbackKind,null);
});
test('canceling the give-up popup preserves the round and restores automatic playback',async()=>{
  const {elements:e,scheduler,view}=appFixture();e['giveup-button'].emit('click');assert.equal(view.playback.playing,false);
  await scheduler.advance(5000);assert.equal(view.round.revealed.length,1);assert.equal(view.round.answer,null);
  e['cancel-giveup-button'].emit('click');assert.equal(view.round.status,'active');assert.equal(view.playback.playing,true);
  await scheduler.advance(1000);assert.equal(view.round.revealed.length,2);
});
test('dismiss via dialog close (Escape lifecycle) keeps a paused round paused',()=>{
  const {elements:e,view}=appFixture();e['playback-button'].emit('click');e['giveup-button'].emit('click');e['giveup-dialog'].close();
  assert.equal(view.round.status,'active');assert.equal(view.playback.playing,false);assert.equal(view.session.completed,0);
});
test('backdrop click cancels but a click inside the dialog does not',()=>{
  const {elements:e,view}=appFixture();e['giveup-button'].emit('click');
  e['giveup-dialog'].emit('click',{target:e['giveup-dialog'],clientX:50,clientY:50});assert.equal(e['giveup-dialog'].open,true);
  e['giveup-dialog'].emit('click',{target:e['giveup-dialog'],clientX:200,clientY:200});assert.equal(e['giveup-dialog'].open,false);assert.equal(view.round.status,'active');
});
test('confirming twice cannot record more than one failure',()=>{
  const {elements:e,view}=appFixture();e['giveup-button'].emit('click');e['confirm-giveup-button'].emit('click');e['confirm-giveup-button'].emit('click');
  assert.equal(view.round.status,'given-up');assert.equal(view.session.completed,1);assert.equal(view.playback.available,false);
});
test('wrong answer marks the input and plays the card error; typing clears it',()=>{
  const {elements:e,view,effects}=viewFixture();view.showGuessFeedback('wrong','틀렸어요.');
  assert.equal(e['answer-card'].dataset.feedback,'wrong');assert.equal(e['pokemon-name'].getAttribute('aria-invalid'),'true');assert.deepEqual(effects.calls,['wrong']);
  view.clearGuessFeedback();assert.equal(e['answer-card'].dataset.feedback,'');assert.equal(e['feedback'].hidden,true);assert.equal(e['pokemon-name'].getAttribute('aria-invalid'),'false');
});
test('result image and outcome effects are rendered once even if animation completion rerenders',()=>{
  const {elements:e,view,round,session,effects}=viewFixture();
  const result={...round,status:'solved',answer:{id:25,name:'피카츄',image:'assets/pokemon/25.png',types:['electric']}};
  view.render(result,session);view.render(result,session);
  assert.equal(e['answer-image'].src,'assets/pokemon/25.png');assert.equal(e['result-display'].hidden,false);assert.deepEqual(effects.calls,['solved']);
  view.render({...result,status:'given-up'},session);assert.equal(e['result-seal'].textContent,'미해결');assert.deepEqual(effects.calls,['solved','given-up']);
});
test('removed explanatory copy and remaining count do not appear in the UI',()=>{
  const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
  for(const text of ['탐정의 작은 팁','새로운 기술이 맨 위에 쌓여요','remaining-label','개 남음','reveal-note','THE CLUES','YOUR GUESS'])assert.ok(!html.includes(text));
});
