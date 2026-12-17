const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync(__dirname + '/generator/static/js/student.js', 'utf8');
const clock = source.slice(source.indexOf('let serverClockMs'), source.indexOf('// ==='));
const timer = source.slice(source.indexOf('function startTimer('), source.indexOf('let lastContentHash'));
for (const skew of [-86400000, 86400000, 5 * 3600000]) {
  let tick = 0, callback, submissions = 0;
  const elements = {};
  const context = vm.createContext({
    Date: class extends Date { static now() { return Date.parse('2026-12-17T04:00:00Z') + skew; } },
    performance: {now: () => tick},
    document: {getElementById: id => elements[id] ||= {style: {}, classList: {add(){}, remove(){}}}},
    setInterval: fn => {callback = fn; return 1;}, clearInterval: () => {callback = null;},
    submitWork: auto => {assert.equal(auto, true); submissions++;},
  });
  vm.runInContext('let timerInterval=null, currentRemainingSeconds=null;\n' + clock + timer, context);
  vm.runInContext("startTimer('2026-12-17T04:20:00Z')", context);
  assert.equal(submissions, 0); // No server time: never use the device clock.
  vm.runInContext("syncServerClock({server_now:'2026-12-17T09:00:00+05:00'}); startTimer('2026-12-17T04:20:00Z')", context);
  assert.equal(elements['timer-text'].textContent, '20:00');
  tick = 60000; callback();
  assert.equal(elements['timer-text'].textContent, '19:00');
  assert.equal(submissions, 0);
  tick = 1200000; callback();
  assert.equal(submissions, 1);
  assert.equal(callback, null);
  vm.runInContext("syncServerClock({server_now:'2026-12-17T04:20:00Z'}); startTimer('2026-12-17T04:25:00Z')", context);
  assert.equal(elements['timer-text'].textContent, '05:00');
  vm.runInContext("startTimer(null, '2026-12-17T04:00:00Z')", context);
  assert.equal(elements['timer-text'].textContent, '20:00');
}
console.log('Server timer: clock skew, UTC+5, expiry, extra time, unlimited time passed');
