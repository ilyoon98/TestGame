'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { RevealPlayback } = require('../playback.js');
const { ManualScheduler, flush } = require('./manual-scheduler.cjs');
function fixture(reveal) {
  const scheduler = new ManualScheduler(); const times = []; const states = []; const errors = [];
  const playback = new RevealPlayback(scheduler, reveal ?? (() => { times.push(scheduler.now()); return true; }), state => states.push(state), error => errors.push(error));
  return { scheduler, times, states, errors, playback };
}
test('automatic playback defaults to one reveal every second', async () => {
  const { scheduler, playback, times } = fixture(); playback.reset();
  assert.equal(playback.snapshot().intervalMs,1000); await scheduler.advance(999); assert.deepEqual(times,[]);
  await scheduler.advance(2001); assert.deepEqual(times,[1000,2000,3000]); assert.equal(scheduler.jobs.size,1);
});
test('cadence measures starts and does not add animation time to the interval', async () => {
  const scheduler = new ManualScheduler(); const starts=[];
  const playback=new RevealPlayback(scheduler,()=>{starts.push(scheduler.now());return new Promise(resolve=>scheduler.after(200,()=>resolve(true)));});
  playback.reset(); await scheduler.advance(3200); assert.deepEqual(starts,[1000,2000,3000]);
});
test('pause cancels pending reveal; resume waits a fresh full interval', async () => {
  const { scheduler, playback, times }=fixture(); playback.reset(); await scheduler.advance(400);
  playback.pause(); assert.equal(scheduler.jobs.size,0); await scheduler.advance(5000); assert.deepEqual(times,[]);
  playback.resume(); await scheduler.advance(999); assert.deepEqual(times,[]);
  await scheduler.advance(1); assert.deepEqual(times,[6400]);
});
test('manual plus reveals one card per press only while paused', async () => {
  const {scheduler,playback,times}=fixture(); playback.reset(); assert.equal(await playback.step(),false);
  playback.pause(); assert.equal(await playback.step(),true); assert.equal(await playback.step(),true);
  await scheduler.advance(10000); assert.deepEqual(times,[0,0]); assert.equal(playback.snapshot().playing,false);
});
test('speed controls clamp to 0.5–3 seconds and never accumulate timers', async () => {
  const {scheduler,playback,times}=fixture(); playback.reset(); playback.faster(); playback.faster();
  assert.equal(playback.snapshot().intervalMs,500); assert.equal(playback.snapshot().canSpeedUp,false); assert.equal(scheduler.jobs.size,1);
  await scheduler.advance(500); assert.deepEqual(times,[500]);
  for(let i=0;i<8;i++) playback.slower();
  assert.equal(playback.snapshot().intervalMs,3000); assert.equal(playback.snapshot().canSlowDown,false); assert.equal(scheduler.jobs.size,1);
  await scheduler.advance(2999); assert.deepEqual(times,[500]); await scheduler.advance(1); assert.deepEqual(times,[500,3500]);
});
test('changing speed while paused changes the displayed interval without starting playback', async () => {
  const {scheduler,playback,times}=fixture(); playback.reset(); playback.pause(); playback.slower();
  assert.equal(playback.snapshot().intervalMs,1500); assert.equal(playback.snapshot().playing,false); assert.equal(scheduler.jobs.size,0);
  playback.resume(); await scheduler.advance(1500); assert.deepEqual(times,[1500]);
});
test('canceled timer callbacks cannot reveal a card after pause or speed changes', async () => {
  const {scheduler,playback,times}=fixture(); playback.reset();
  const canceled=[...scheduler.jobs.values()][0].callback; playback.slower(); canceled(); await flush(); assert.deepEqual(times,[]);
  const paused=[...scheduler.jobs.values()][0].callback; playback.pause(); paused(); await flush(); assert.deepEqual(times,[]);
});
test('pause during animation prevents future reveals; manual presses cannot overlap', async () => {
  let resolve;let count=0;
  const {scheduler,playback}=fixture(()=>{count++;return new Promise(done=>{resolve=done;});});
  playback.reset(); await scheduler.advance(1000); assert.equal(playback.snapshot().busy,true);
  playback.pause(); assert.equal(await playback.step(),false); resolve(true); await flush();
  await scheduler.advance(5000); assert.equal(count,1); assert.equal(playback.snapshot().busy,false); assert.equal(scheduler.jobs.size,0);
});
test('resuming during animation schedules one timer after the reveal settles', async () => {
  let resolve;
  const {scheduler,playback}=fixture(()=>new Promise(done=>{resolve=done;}));
  playback.reset(); await scheduler.advance(1000); playback.pause(); playback.resume();
  assert.equal(scheduler.jobs.size,0); resolve(true); await flush(); assert.equal(scheduler.jobs.size,1);
});
test('last move ends playback and disables both automatic and manual reveals', async () => {
  const {scheduler,playback}=fixture(()=>false); playback.reset(); await scheduler.advance(1000);
  assert.equal(playback.snapshot().available,false); assert.equal(playback.snapshot().playing,false); assert.equal(scheduler.jobs.size,0);
  playback.resume(); assert.equal(await playback.step(),false); assert.equal(scheduler.jobs.size,0);
});
test('stop during a reveal cannot restart the timer when that reveal finishes', async () => {
  let resolve; const {scheduler,playback}=fixture(()=>new Promise(done=>{resolve=done;}));
  playback.reset(); await scheduler.advance(1000); playback.stop(); resolve(true); await flush();
  assert.equal(playback.snapshot().available,false); assert.equal(scheduler.jobs.size,0);
});
test('new rounds keep chosen speed and ignore previous round asynchronous completion', async () => {
  let resolve; const {scheduler,playback}=fixture(()=>new Promise(done=>{resolve=done;}));
  playback.reset(); playback.faster(); await scheduler.advance(500); playback.stop(); playback.reset();
  resolve(false); await flush(); assert.equal(playback.snapshot().intervalMs,500); assert.equal(playback.snapshot().playing,true); assert.equal(scheduler.jobs.size,1);
});
test('a failed reveal pauses cleanly, notifies once and supports an explicit retry', async () => {
  let count=0; const failure=new Error('render failed');
  const {scheduler,playback,errors}=fixture(()=>{if(!count++)throw failure;return true;});
  playback.reset(); await scheduler.advance(1000); assert.deepEqual(errors,[failure]); assert.equal(playback.snapshot().playing,false); assert.equal(scheduler.jobs.size,0);
  playback.resume(); await scheduler.advance(1000); assert.equal(count,2); assert.equal(playback.snapshot().playing,true);
});
