// Build a test-only copy. Never write into the existing frontend directory.
import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {retryDelay} from './retry.mjs'
export function buildExamClient(source){
 const begin=source.indexOf('async function submitWork(')
 const end=source.indexOf('function showSubmissionSuccessScreen(',begin)
 if(begin<0||end<=begin||source.includes('submitWorkOnce'))throw Error('Unexpected student client')
 const replace=(needle,value)=>{
  if(!part.includes(needle)||part.indexOf(needle)!==part.lastIndexOf(needle))throw Error('Review changed submitWork before rebuilding')
  part=part.replace(needle,()=>value)
 }
 let part=source.slice(begin,end)
 replace('async function submitWork(isAutoExpired = false) {',`let pendingSubmission = null;
function submitWork(isAutoExpired = false) {
  if (!pendingSubmission) {
    pendingSubmission = submitWorkOnce(isAutoExpired).finally(() => { pendingSubmission = null; });
  }
  return pendingSubmission;
}
async function submitWorkOnce(isAutoExpired = false) {
  const retryDelay = ${retryDelay.toString()};`)
 replace('const allAnswers = collectAllAnswers();',`const allAnswers = collectAllAnswers();
  const frozenBody = JSON.stringify({final_confirmation:true,auto_expired:isAutoExpired,answers:allAnswers});
  // Spread timer-driven submissions only. Freeze answers first; manual clicks stay immediate.
  if (isAutoExpired) {
    const delay = Math.floor(Math.random()*3000);
    await new Promise(resolve => setTimeout(resolve,delay));
    if (getStudentToken() !== token) return;
  }
  let retryBudget = 30000;`)
 replace('    try {\n      if (submitBtn)', '    let timeoutId;\n    try {\n      if (submitBtn)')
 replace('const timeoutId = setTimeout', 'timeoutId = setTimeout')
 replace(`body: JSON.stringify({
          final_confirmation: true,
          auto_expired: isAutoExpired,
          answers: allAnswers
        }),`, 'body: frozenBody,')
 replace('      if (!res.ok) {',`      if (res.status === 429 || res.headers.get("cf-mitigated") === "challenge") {
        const challenge = res.headers.get("cf-mitigated") === "challenge" || /text\\/html/i.test(res.headers.get("content-type") || "");
        const ms = retryDelay(res.headers.get("Retry-After"),Date.now(),attempt-1);
        lastError = new Error(challenge ? "Сдача не подтверждена. Cloudflare запросил проверку. Оставьте страницу открытой и сообщите учителю." : "Сервер занят. Повторите через " + Math.ceil(ms/1000) + " с.");
        if (challenge || ms > retryBudget || attempt === maxRetries) break;
        retryBudget -= ms;
        if (submitBtn) submitBtn.textContent = "Сервер занят. Повтор через " + Math.ceil(ms/1000) + " с.";
        await new Promise(resolve => setTimeout(resolve,ms));
        continue;
      }
      if (res.status >= 400 && res.status < 500 && res.status !== 408) {
        const failure = await res.json().catch(() => ({}));
        lastError = new Error(failure.detail || "Ошибка отправки (" + res.status + ")");
        break;
      }
      if (!res.ok) {`)
 replace('      successData = await res.json();',`      const receipt = await res.json();
      if (receipt.status !== "in_progress" && (!receipt.confirmation_code || !["submitted","time_expired"].includes(receipt.status))) {
        throw new Error("Нет подтверждения сдачи. Повторите отправку.");
      }
      successData = receipt;`)
 replace('    } catch (err) {','    } catch (err) {\n      clearTimeout(timeoutId);')
 const before=source.slice(0,begin)
 if(!before.includes('setInterval(syncExamTimer, 30000)')||!before.includes('if (!isExamActive || timerSyncPending)'))throw Error('Review heartbeat before rebuilding')
 return before.replace('setInterval(syncExamTimer, 30000)','setInterval(syncExamTimer, 30000 + Math.floor(Math.random()*5000))')
  .replace('if (!isExamActive || timerSyncPending)','if (!isExamActive || timerSyncPending || pendingSubmission)')+part+source.slice(end)
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const src=readFileSync(new URL('../Личный кабинет/generator/static/js/student.js',import.meta.url),'utf8')
 writeFileSync(new URL('student.preview.js',import.meta.url),buildExamClient(src),{flag:'wx'})
}
