"""Regression coverage for a temporary server failure during student entry."""
import unittest
from pathlib import Path

ROOT = Path(__file__).parent


class StudentRecoveryTests(unittest.TestCase):
    def test_server_failure_retry_and_local_drafts(self):
        from test_logic_ui import LogicBrowserTests
        LogicBrowserTests.setUpClass()
        try:
            page = LogicBrowserTests().make_page()
            page.add_script_tag(content=(ROOT/'generator/static/js/student.js').read_text(encoding='utf-8'))
            page.evaluate('''() => {
                launchId='recovery-launch'; setStudentToken('test-token');
                window.messages=[]; showStudentStatus=(title,message)=>messages.push({title,message});
                window.handled=false; handleAttemptState=()=>{window.handled=true};
                localStorage.setItem(`bagalau_draft_${launchId}`,JSON.stringify({task:{answer:'draft',version:2,synced:false}}));
                window.fetch=async()=>({ok:false,status:503});
            }''')
            page.evaluate('checkExistingAttempt()')
            self.assertEqual(page.evaluate('messages.length'), 1)
            self.assertIn('HTTP 503', page.evaluate('messages[0].message'))
            self.assertTrue(page.evaluate('Boolean(getStudentToken())'))
            page.evaluate("() => {window.fetch=async()=>{throw new Error('network down')}}")
            page.evaluate('checkExistingAttempt()')
            self.assertEqual(page.evaluate('messages.length'), 2)
            page.evaluate("() => {window.fetch=async()=>({ok:true,json:async()=>({launch_id:'recovery-launch',status:'approved',variant:'1'})})}")
            page.evaluate('checkExistingAttempt()')
            self.assertTrue(page.evaluate('handled'))
            result = page.evaluate('''() => {
                currentTasks=[{id:'task'},{id:'newer'},{id:'blank'}];
                localDrafts={task:{answer:'server',version:1,synced:true},newer:{answer:'latest',version:5,synced:true}};
                localStorage.setItem(`bagalau_draft_${launchId}`,JSON.stringify({
                    task:{answer:'draft',version:2,synced:false},
                    newer:{answer:'old',version:3,synced:false},
                    blank:{answer:0,version:1,synced:false},
                    removed:{answer:'skip',version:1,synced:false}}));
                mergeOfflineDrafts(); return localDrafts;
            }''')
            self.assertEqual(result['task']['answer'], 'draft')
            self.assertEqual(result['newer']['answer'], 'latest')
            self.assertEqual(result['blank']['answer'], 0)
            self.assertNotIn('removed', result)
            page.evaluate("localStorage.setItem(`bagalau_draft_${launchId}`,'broken JSON');mergeOfflineDrafts()")
            page.close()
        finally:
            LogicBrowserTests.tearDownClass()


if __name__ == '__main__':
    unittest.main()
