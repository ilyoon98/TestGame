'use strict';
const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
class ManualScheduler {
  time = 0; jobs = new Map(); nextId = 1;
  now = () => this.time;
  after = (delay, callback) => {
    const id = this.nextId++; this.jobs.set(id, { due: this.time + delay, callback }); return id;
  };
  cancel = id => this.jobs.delete(id);
  async advance(ms) {
    const target = this.time + ms;
    for (;;) {
      const next = [...this.jobs.entries()].filter(([, job]) => job.due <= target)
        .sort((a, b) => a[1].due - b[1].due || a[0] - b[0])[0];
      if (!next) break;
      this.time = next[1].due; this.jobs.delete(next[0]); next[1].callback(); await flush();
    }
    this.time = target; await flush();
  }
}
module.exports = { ManualScheduler, flush };
