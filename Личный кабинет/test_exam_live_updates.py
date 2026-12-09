"""Browser regression tests for live time, long names and shared network IPs."""
import re
import unittest
from pathlib import Path

import test_logic_ui

ROOT = Path(__file__).parent


class ExamLiveUpdatesTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        test_logic_ui.LogicBrowserTests.setUpClass()

    @classmethod
    def tearDownClass(cls):
        test_logic_ui.LogicBrowserTests.tearDownClass()

    def student_page(self, width=1100):
        page = test_logic_ui.LogicBrowserTests().make_page(width)
        template = (ROOT / 'generator/templates/exam.html').read_text(encoding='utf-8')
        header = re.search(r'<header class="exam-header">.*?</header>', template, re.S).group()
        page.evaluate('(header)=>document.body.insertAdjacentHTML("afterbegin",header)', header)
        page.add_script_tag(content=(ROOT / 'generator/static/js/student.js').read_text(encoding='utf-8'))
        return page

    def test_long_names_use_space_and_wrap_without_clipping(self):
        for width in (375, 680, 825, 1100):
            page = self.student_page(width)
            for name in ('Алиев Арман (11 класс А)', 'Константинопольский Александр Александрович (11 класс А)', 'А' * 100):
                page.evaluate('''name=>{
                    document.getElementById('student-info-badge').textContent=name;
                    document.getElementById('timer-box').style.display='block';
                    document.getElementById('progress-text').textContent='0 из 6';
                    document.querySelector('.exam-title-text').textContent='Суммативная работа за раздел «Логические основы компьютера»';
                }''', name)
                dimensions = page.evaluate('''()=>{
                    const badge=document.getElementById('student-info-badge');
                    return {page:document.documentElement.scrollWidth,viewport:innerWidth,
                        width:badge.clientWidth,content:badge.scrollWidth,
                        height:badge.clientHeight,contentHeight:badge.scrollHeight};
                }''')
                self.assertLessEqual(dimensions['page'], dimensions['viewport'], (width, name))
                self.assertLessEqual(dimensions['content'], dimensions['width'] + 1)
                self.assertLessEqual(dimensions['contentHeight'], dimensions['height'] + 1)
                if width >= 825 and len(name) > 30:
                    self.assertGreater(dimensions['width'], 180)
                boxes = [page.locator(selector).bounding_box() for selector in
                         ('#save-indicator', '#student-variant-badge', '#student-info-badge', '#btn-calc', '#timer-box')]
                for i, a in enumerate(boxes):
                    for b in boxes[i+1:]:
                        overlap_x = min(a['x']+a['width'], b['x']+b['width']) - max(a['x'], b['x'])
                        overlap_y = min(a['y']+a['height'], b['y']+b['height']) - max(a['y'], b['y'])
                        self.assertFalse(overlap_x > 1 and overlap_y > 1, (width, a, b))
            page.close()

    def timer_page(self):
        page = self.student_page()
        page.evaluate('''()=>{
            window.now=Date.now(); Date.now=()=>window.now;
            window.intervals=new Map(); window.nextInterval=0;
            window.setInterval=(fn,ms)=>{const id=++nextInterval; intervals.set(id,{fn,ms}); return id;};
            window.clearInterval=id=>intervals.delete(id);
            window.tick=ms=>{now+=ms; for(const [id,t] of [...intervals]) if(t.ms===1000 && intervals.has(id)) t.fn();};
            window.submissions=0; submitWork=()=>{submissions++};
            launchId='timer-launch'; setStudentToken('timer-token'); isExamActive=true;
            currentAttempt={status:'in_progress',launch_status:'active',server_deadline:new Date(now+60000).toISOString(),started_at:new Date(now-60000).toISOString()};
            localDrafts={task:{answer:'unsaved answer',version:3,synced:false}};
            lastContentHash='same-content';
            window.heartbeat={status:'in_progress',launch_status:'active',content_hash:'same-content',server_deadline:currentAttempt.server_deadline,remaining_seconds:60};
            window.requests=[];
            window.fetch=async url=>{requests.push(url); return {ok:true,json:async()=>({...heartbeat})};};
            startTimer(currentAttempt.server_deadline,currentAttempt.started_at);
            startHeartbeatAndPoll();
            window.poll=()=>intervals.get(heartbeatInterval).fn();
        }''')
        return page

    def test_extra_time_survives_next_ticks_without_reload_or_lost_answers(self):
        page = self.timer_page()
        page.evaluate('''async()=>{
            heartbeat.server_deadline=new Date(now+360000).toISOString();
            heartbeat.remaining_seconds=360;
            await poll();
        }''')
        self.assertEqual(page.locator('#timer-text').inner_text(), '06:00')
        page.evaluate('tick(61000)')
        self.assertEqual(page.locator('#timer-text').inner_text(), '04:59')
        self.assertEqual(page.evaluate('submissions'), 0)
        self.assertEqual(page.evaluate('localDrafts.task.answer'), 'unsaved answer')
        self.assertEqual(page.evaluate('requests'), ['/api/student/heartbeat'])
        self.assertEqual(page.evaluate('[...intervals.values()].filter(t=>t.ms===1000).length'), 1)
        page.close()

    def test_clock_drift_and_unlimited_mode_and_expiry(self):
        page = self.timer_page()
        page.evaluate('''async()=>{heartbeat.remaining_seconds=120; await poll(); tick(1000)}''')
        self.assertEqual(page.locator('#timer-text').inner_text(), '01:59')
        page.evaluate('''async()=>{heartbeat.server_deadline=null; heartbeat.remaining_seconds=null; await poll(); tick(1000)}''')
        self.assertEqual(page.locator('#timer-text').inner_text(), '01:02')
        page.evaluate('''async()=>{heartbeat.server_deadline=new Date(now+2000).toISOString(); heartbeat.remaining_seconds=2; await poll(); tick(2000); tick(1000)}''')
        self.assertEqual(page.locator('#timer-text').inner_text(), '00:00')
        self.assertEqual(page.evaluate('submissions'), 1)
        self.assertEqual(page.evaluate('[...intervals.values()].filter(t=>t.ms===1000).length'), 0)
        page.close()

    def test_network_address_in_both_teacher_interfaces(self):
        for source in ('static/test-generator.js', 'generator/static/js/teacher.js'):
            page = test_logic_ui.LogicBrowserTests().make_page()
            page.evaluate('''()=>document.body.insertAdjacentHTML('beforeend','<table><tbody id="live-students-tbody"></tbody></table><span id="cnt-total"></span><span id="cnt-waiting"></span><span id="cnt-progress"></span><span id="cnt-submitted"></span>')''')
            page.add_script_tag(content=(ROOT / 'generator/static/js/live-status-badges.js').read_text(encoding='utf-8'))
            page.add_script_tag(content=(ROOT / source).read_text(encoding='utf-8'))
            page.evaluate('''()=>{
                activeLaunch={id:'run',status:'active'};
                activeLaunchStudents=[
                    {id:'1',student_name:'One',ip_address:'203.0.113.1',device_label:'203.0.113.1'},
                    {id:'2',student_name:'Two',ip_address:'100.80.1.2',device_label:'100.80.1.2 (Tailscale)'},
                    {id:'3',student_name:'Three',ip_address:'203.0.113.2',device_label:'203.0.113.2'},
                    {id:'4',student_name:'Four'}
                ].map(s=>({...s,status:'in_progress',variant:'1',student_class:'11 А'}));
                renderLiveStudentsTable();
            }''')
            self.assertEqual(page.locator('#live-students-tbody small').count(), 0)
            self.assertIn('100.80.1.2 (Tailscale)', page.locator('#live-students-tbody tr').nth(1).inner_text())
            self.assertIn('203.0.113.1', page.locator('#live-students-tbody tr').first.inner_text())
            page.close()


if __name__ == '__main__':
    unittest.main()
