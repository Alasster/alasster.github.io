"""Browser verification of actual exam rendering, drafts, preview, and narrow screens."""
import copy
import re
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).parent
sys.path.insert(0, str(ROOT/'generator'))
from logic_materials import build_logic_assessment
from playwright.sync_api import sync_playwright


class LogicBrowserTests(unittest.TestCase):
    def test_review_keeps_incomplete_disconnected_and_cyclic_circuits(self):
        page = self.make_page()
        examples = [
            {'gates':[{'id':'x','op':'or'}], 'wires':[{'from':'A','to':'x:0'}]},
            {'gates':[{'id':'x','op':'or'},{'id':'y','op':'not'}],
             'wires':[{'from':'x','to':'y:0'},{'from':'y','to':'x:0'}]},
            {'gates':[{'op':'OR','a':'A','b':'B'}, {'op':'NOT','a':'g1'}], 'output':''},
        ]
        for answer in examples:
            original = copy.deepcopy(answer)
            html = page.evaluate("a=>LogicTasks.readOnly('logic_circuit',a)",answer)
            page.locator('#tasks-container').evaluate('(e,h)=>e.innerHTML=h',html)
            self.assertEqual(page.locator('[data-saved-gate]').count(),len(answer['gates']))
            self.assertGreater(page.locator('[data-saved-wire]').count(),0)
            self.assertEqual(answer,original)
        page.close()

    def test_submit_snapshot_captures_gate_before_animation_frame(self):
        page = self.make_page()
        task = self.tasks[5]
        page.evaluate("t=>{document.querySelector('#tasks-container').innerHTML=LogicTasks.render(t,null,()=>{});}",task)
        page.locator('[data-cb-add="or"]').wait_for()
        snapshot = page.evaluate("id=>{document.querySelector('[data-cb-add=or]').click();return LogicTasks.snapshot(id)}",task['id'])
        self.assertEqual(len(snapshot['gates']),1)
        self.assertEqual(snapshot['gates'][0]['op'],'or')
        page.close()

    def test_partial_scoring_matches_server(self):
        from evaluator import evaluate_answer
        page = self.make_page()
        for task in self.tasks[4:]:
            answers = [None, {}, copy.deepcopy(task['answer_key'])]
            partial = copy.deepcopy(task['answer_key'])
            if task['question_type']=='truth_table':
                partial['00'][1] = 1 - partial['00'][1]
                answers.append(copy.deepcopy(partial))
                partial.pop('01')
            else:
                partial['gates'][0]['op'] = 'OR' if partial['gates'][0]['op'] != 'OR' else 'AND'
                for original in (task['answer_key'], partial):
                    graph = {'gates':[], 'wires':[{'from':original['output'], 'to':'Y:0'}]}
                    for i,g in enumerate(original['gates'], 1):
                        graph['gates'].append({'id':f'g{i}', 'op':g['op'].lower()})
                        for port, ref in enumerate([g['a']] if g['op']=='NOT' else [g['a'],g['b']]):
                            graph['wires'].append({'from':ref, 'to':f'g{i}:{port}'})
                    graph['gates'].reverse()
                    answers.append(copy.deepcopy(graph))
                    graph['wires'].pop()
                    answers.append(graph)
                self.assertEqual(evaluate_answer('logic_circuit', answers[3], task['answer_key'], 3)[0], 3)
            answers.append(partial)
            for answer in answers:
                expected = evaluate_answer(task['question_type'], answer, task['answer_key'], task['max_score'])[0]
                self.assertEqual(page.evaluate('([t,a])=>LogicTasks.score(t,a)', [task, answer]), expected)
        page.close()

    @classmethod
    def setUpClass(cls):
        cls.runtime = sync_playwright().start()
        cls.browser = cls.runtime.chromium.launch(channel='chrome', headless=True)
        cls.tasks = build_logic_assessment(3)
        for i,t in enumerate(cls.tasks,1):
            t.update(id=f'task{i}',order_index=i)

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.runtime.stop()

    def make_page(self, width=1100):
        page=self.browser.new_page(viewport={'width':width,'height':1100})
        page.route('http://logic.test/**',lambda route:route.fulfill(status=200,content_type='text/html',body='<html></html>'))
        page.goto('http://logic.test/')
        page.set_content('<html><body style="margin:16px;font:16px Arial;background:#e7ebf3;color:#28364f"><div id="tasks-container" style="max-width:850px;margin:auto"></div><div id="preview-modal-body"></div><div id="student-preview-body"></div><div id="task-editor-form-container"></div><div id="editor-tasks-nav"></div><div id="editor-total-score"></div></body></html>')
        page.evaluate("window.fetch=async()=>({ok:true,json:async()=>({ok:true,version:1})})")
        page.evaluate("document.body.insertAdjacentHTML('beforeend','<form id=\"join-form\" hidden></form><button id=\"btn-start-exam\" hidden></button><button id=\"btn-submit-exam\" hidden></button>')")
        for sheet in ('app.css','cabinet-theme.css'):
            page.add_style_tag(content=(ROOT/'generator/static/css'/sheet).read_text(encoding='utf-8'))
        exam=(ROOT/'generator/templates/exam.html').read_text(encoding='utf-8')
        for style in re.findall(r'<style>(.*?)</style>',exam,re.S):
            page.add_style_tag(content=style)
        page.add_style_tag(content=(ROOT.parent/'стили/q2.css').read_text(encoding='utf-8'))
        page.add_style_tag(content=(ROOT/'generator/static/css/logic-tasks.css').read_text(encoding='utf-8'))
        page.add_script_tag(content=(ROOT.parent/'скрипты/q2-engine.js').read_text(encoding='utf-8'))
        page.add_script_tag(content=(ROOT/'generator/static/js/logic-tasks.js').read_text(encoding='utf-8'))
        return page

    def test_script_syntax(self):
        page=self.make_page()
        for file in ('static/test-generator.js','generator/static/js/student.js','generator/static/js/teacher.js','generator/static/js/logic-tasks.js'):
            page.evaluate('(source)=>new Function(source)',(ROOT/file).read_text(encoding='utf-8'))
        page.close()

    def test_live_monitoring_indicators_are_small_inline_with_tooltips(self):
        for source in ('static/test-generator.js','generator/static/js/teacher.js'):
            page=self.make_page()
            page.evaluate("document.body.insertAdjacentHTML('beforeend','<table><tbody id=\"live-students-tbody\"></tbody></table><span id=\"cnt-total\"></span><span id=\"cnt-waiting\"></span><span id=\"cnt-progress\"></span><span id=\"cnt-submitted\"></span>')")
            page.add_script_tag(content=(ROOT/'generator/static/js/live-status-badges.js').read_text(encoding='utf-8'))
            page.add_script_tag(content=(ROOT/source).read_text(encoding='utf-8'))
            page.evaluate("activeLaunch={id:'run',status:'active'};activeLaunchStudents=[{id:'pupil',student_name:'Test',student_class:'9 А',status:'in_progress',is_away:true,tab_switches_count:10,is_online:true,task_count:6,answered_count:1}];renderLiveStudentsTable()")
            icons=page.locator('.live-status-icon')
            self.assertEqual(icons.count(),3)
            boxes=[icons.nth(i).bounding_box() for i in range(3)]
            self.assertLess(max(b['y'] for b in boxes)-min(b['y'] for b in boxes),1)
            self.assertTrue(all(b['height']<=25 and b['width']<=42 for b in boxes))
            self.assertEqual(icons.nth(0).get_attribute('aria-label'),'Пишет работу')
            self.assertEqual(icons.nth(1).get_attribute('title'),'Свернул окно')
            self.assertEqual(icons.nth(2).get_attribute('title'),'Уходов: 10')
            page.evaluate("activeLaunchStudents[0].is_away=false;activeLaunchStudents[0].tab_switches_count=0;activeLaunchStudents[0].status='submitted';renderLiveStudentsTable()")
            self.assertEqual(icons.count(),1)
            page.close()

    def test_archive_switch_never_displays_other_tab_or_stale_response(self):
        active=dict(id='active',title='Active work',grade_level='9',exam_type='СОР',quarter=2,task_count=6,total_score=10,class_letters=[],is_archived=0)
        archived={**active,'id':'archived','title':'Archived work','is_archived':1}
        for source in ('static/test-generator.js','generator/static/js/teacher.js'):
            page=self.make_page()
            page.evaluate("document.body.insertAdjacentHTML('beforeend','<button id=\"tab-active-tests\"></button><button id=\"tab-archive-tests\"></button><div id=\"tests-grid\"></div>')")
            page.add_script_tag(content=(ROOT/source).read_text(encoding='utf-8'))
            page.evaluate("window.pending=[];window.fetch=url=>new Promise(resolve=>pending.push({url,resolve}));void 0")
            page.evaluate('active=>{currentTests=[active];filterAndRenderTests()}',active)
            page.evaluate('setArchiveFilter(true)')
            self.assertNotIn('Active work',page.locator('#tests-grid').inner_text())
            page.evaluate('setArchiveFilter(false)')
            page.evaluate('async active=>{pending[1].resolve({ok:true,json:async()=>[active]});await new Promise(r=>setTimeout(r,0))}',active)
            self.assertIn('Active work',page.locator('#tests-grid').inner_text())
            page.evaluate('async archived=>{pending[0].resolve({ok:true,json:async()=>[archived]});await new Promise(r=>setTimeout(r,0))}',archived)
            self.assertIn('Active work',page.locator('#tests-grid').inner_text())
            self.assertNotIn('Archived work',page.locator('#tests-grid').inner_text())
            page.evaluate('setArchiveFilter(true)')
            self.assertNotIn('Active work',page.locator('#tests-grid').inner_text())
            page.evaluate('async archived=>{pending[2].resolve({ok:true,json:async()=>[archived]});await new Promise(r=>setTimeout(r,0))}',archived)
            self.assertIn('Archived work',page.locator('#tests-grid').inner_text())
            self.assertNotIn('Active work',page.locator('#tests-grid').inner_text())
            page.close()

    def test_archive_switch_never_displays_other_tab_or_stale_response(self):
        active=dict(id='active',title='Active work',grade_level='9',exam_type='СОР',quarter=2,task_count=6,total_score=10,class_letters=[],is_archived=0)
        archived={**active,'id':'archived','title':'Archived work','is_archived':1}
        for source in ('static/test-generator.js','generator/static/js/teacher.js'):
            page=self.make_page()
            page.evaluate("document.body.insertAdjacentHTML('beforeend','<button id=\"tab-active-tests\"></button><button id=\"tab-archive-tests\"></button><div id=\"tests-grid\"></div>')")
            page.add_script_tag(content=(ROOT/source).read_text(encoding='utf-8'))
            page.evaluate("window.pending=[];window.fetch=url=>new Promise(resolve=>pending.push({url,resolve}));void 0")
            page.evaluate('active=>{currentTests=[active];filterAndRenderTests()}',active)
            page.evaluate('setArchiveFilter(true)')
            self.assertNotIn('Active work',page.locator('#tests-grid').inner_text())
            page.evaluate('setArchiveFilter(false)')
            page.evaluate('async active=>{pending[1].resolve({ok:true,json:async()=>[active]});await new Promise(r=>setTimeout(r,0))}',active)
            self.assertIn('Active work',page.locator('#tests-grid').inner_text())
            page.evaluate('async archived=>{pending[0].resolve({ok:true,json:async()=>[archived]});await new Promise(r=>setTimeout(r,0))}',archived)
            self.assertIn('Active work',page.locator('#tests-grid').inner_text())
            self.assertNotIn('Archived work',page.locator('#tests-grid').inner_text())
            page.evaluate('setArchiveFilter(true)')
            self.assertNotIn('Active work',page.locator('#tests-grid').inner_text())
            page.evaluate('async archived=>{pending[2].resolve({ok:true,json:async()=>[archived]});await new Promise(r=>setTimeout(r,0))}',archived)
            self.assertIn('Archived work',page.locator('#tests-grid').inner_text())
            self.assertNotIn('Active work',page.locator('#tests-grid').inner_text())
            page.close()

    def test_launch_form_sorts_letters_and_submits_full_class_names(self):
        for source in ('static/test-generator.js','generator/static/js/teacher.js'):
            page=self.make_page()
            page.evaluate("document.body.insertAdjacentHTML('beforeend','<input id=\"launch-target-test-id\"><input id=\"launch-title-input\"><input id=\"launch-classes-input\"><input id=\"launch-duration-input\"><input type=\"checkbox\" id=\"launch-approval-input\"><div id=\"create-launch-modal\"></div>')")
            page.add_script_tag(content=(ROOT/source).read_text(encoding='utf-8'))
            page.evaluate("currentTests=[{id:'work',title:'Logic',grade_level:'9 класс',class_letters:['Н','В','А','Б']}]; activeTest=null;openLiveMonitoring=()=>{};window.fetch=async(url,options)=>{window.sent=JSON.parse(options.body);return {ok:true,json:async()=>({launch_id:'new'})}};void 0")
            page.evaluate("openCreateLaunchModal('work')")
            self.assertEqual(page.locator('#launch-classes-input').input_value(),'9 класс А, Б, В, Н')
            page.evaluate('handleCreateLaunch({preventDefault(){}})')
            self.assertEqual(page.evaluate('window.sent.allowed_classes'),['9 А','9 Б','9 В','9 Н'])
            self.assertEqual(page.evaluate("formatLaunchClasses(['10 Б','9 В','9 А'])"),'9 класс А, В; 10 класс Б')
            page.close()

    def test_student_primary_buttons_keep_white_text_on_hover_and_press(self):
        page=self.make_page()
        page.evaluate("document.body.insertAdjacentHTML('beforeend','<button class=\"btn btn-primary\" id=\"start-contrast\">Начать выполнение работы</button><button class=\"btn btn-primary\" id=\"confirm-contrast\">Подтвердить и продолжить</button>')")
        for identifier in ('start-contrast','confirm-contrast'):
            button=page.locator('#'+identifier)
            button.hover()
            self.assertEqual(button.evaluate("e=>getComputedStyle(e).color"),'rgb(255, 255, 255)')
            page.mouse.down()
            self.assertEqual(button.evaluate("e=>getComputedStyle(e).color"),'rgb(255, 255, 255)')
            page.mouse.up()
        page.close()

    def test_original_lesson_editor_still_has_tasks_and_solution_table(self):
        page=self.make_page()
        page.evaluate("document.body.insertAdjacentHTML('beforeend','<div id=\"lesson-editor\"></div>');Q2.WIDGETS.circuitBuilder(document.getElementById('lesson-editor'),{vars:2,xor:true,shape:'rect'})")
        self.assertEqual(page.locator('#lesson-editor [data-cb-tab]').count(),3)
        self.assertEqual(page.locator('#lesson-editor .q2-cb-table-box').count(),1)
        page.locator('#lesson-editor [data-cb-add="not"]').click()
        self.assertEqual(page.locator('#lesson-editor [data-cb-gate]').count(),1)
        page.close()

    def test_actual_student_renderer_and_draft_restore(self):
        page=self.make_page(1100)
        errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.on('console',lambda message:errors.append(message.text) if message.type=='error' else None)
        page.add_script_tag(content=(ROOT/'generator/static/js/student.js').read_text(encoding='utf-8'))
        safe=copy.deepcopy(self.tasks)
        safe[4]['question_text']='Заполните таблицу.'
        safe[5]['question_text']='Постройте схему.'
        for task in safe[4:]:task['logic_expression']=self.tasks[5]['options'][0]
        for t in safe:
            if t['question_type']=='matching':
                t['match_items_left']=list(t['answer_key'])
                t['match_items_right']=list(t['answer_key'].values())
            t.pop('answer_key')
            t.pop('comment_explanation')
        page.evaluate('(tasks)=>{currentTasks=tasks;renderTasks()}',safe)
        self.assertEqual(page.locator('[id^="task-card-"]').count(),6,errors)
        self.assertEqual(page.locator('#task-card-task5 .task-condition').inner_text(),'Заполните таблицу.')
        self.assertEqual(page.locator('#task-card-task6 .task-condition').inner_text(),'Постройте схему.')
        self.assertEqual(page.locator('[data-logic-id="exam:task5"] select').count(),16)
        self.assertEqual(page.locator('[data-logic-id="exam:task5"] .logic-expression').count(),1)
        self.assertTrue(page.evaluate("getComputedStyle(document.querySelector('.logic-expression')).backgroundColor===getComputedStyle(document.body).backgroundColor"))
        page.locator('[data-logic-id="exam:task5"] select').first.select_option('1')
        self.assertEqual(page.evaluate("localDrafts.task5.answer['00'][0]"),'1')
        circuit=self.tasks[5]['answer_key']
        host=page.locator('[data-logic-id="exam:task6"]')
        for i,g in enumerate(circuit['gates']):
            host.locator(f'[data-cb-add="{g["op"].lower()}"]').click()
            node=host.locator(f'[data-cb-gate="g{i+1}"]')
            box=node.bounding_box(); canvas=host.locator('[data-cb-canvas]').bounding_box()
            x,y=[(140,25),(300,25),(140,200),(460,180)][i]
            page.mouse.move(box['x']+50,box['y']+35)
            page.mouse.down();page.mouse.move(canvas['x']+x+50,canvas['y']+y+35,steps=4);page.mouse.up()
        for i,g in enumerate(circuit['gates']):
            for port,source in enumerate([g['a']] if g['op']=='NOT' else [g['a'],g['b']]):
                host.locator(f'[data-port-out="{source}"]').click()
                host.locator(f'[data-port-in="g{i+1}:{port}"]').click()
        host.locator('[data-port-out="g4"]').click()
        host.locator('[data-port-in="Y:0"]').click()
        page.wait_for_timeout(100)
        self.assertEqual(page.evaluate('LogicTasks.outputs(localDrafts.task6.answer)'),circuit['outputs'])
        page.evaluate('renderTasks()')
        self.assertEqual(page.locator('[data-logic-id="exam:task5"] select').first.input_value(),'1')
        self.assertEqual(host.locator('[data-cb-gate]').count(),4)
        self.assertEqual(host.locator('[data-wire]').count(),8)
        self.assertEqual(host.locator('.q2-cb-table-box').count(),0)
        page.set_viewport_size({'width':390,'height':1100})
        self.assertGreaterEqual(host.locator('.q2-math-display').evaluate('e=>parseFloat(getComputedStyle(e).fontSize)'),26)
        self.assertGreaterEqual(page.locator('.logic-expression .q2-math-display').evaluate('e=>parseFloat(getComputedStyle(e).fontSize)'),26)
        self.assertNotEqual(host.locator('[data-cb-gate]').first.evaluate('e=>getComputedStyle(e).backgroundColor'),host.locator('[data-cb-canvas]').evaluate('e=>getComputedStyle(e).backgroundColor'))
        self.assertLessEqual(page.evaluate('document.documentElement.scrollWidth'),390)
        # The public tasks have no keys, yet the table and circuit remain usable.
        self.assertFalse(page.evaluate("'answer_key' in currentTasks[4]"))
        output=ROOT/'.runtime/logic-student-mobile.png'
        output.parent.mkdir(parents=True,exist_ok=True)
        page.locator('[data-logic-id="exam:task6"]').screenshot(path=str(output))
        page.locator('#task-card-task5').screenshot(path=str(ROOT/'.runtime/logic-table-mobile.png'))
        self.assertEqual(errors,[])
        page.close()

    def test_teacher_editor_preview_and_scoring(self):
        page=self.make_page()
        page.add_script_tag(content=(ROOT/'static/test-generator.js').read_text(encoding='utf-8'))
        page.evaluate('(tasks)=>{activeTest={title:"Логика",exam_type:"СОР",grade_level:"9",tasks};activeTask=tasks[4];renderTaskEditorForm();previewVariant="1";renderStudentPreviewContent()}',self.tasks)
        self.assertEqual(page.locator('[data-logic-id="key:task5"] select:disabled').count(),16)
        self.assertEqual(page.locator('[data-logic-id="preview:task5"] select').count(),16)
        page.locator('[data-logic-id="preview:task5"] select').first.select_option('0')
        self.assertEqual(page.evaluate("previewStudentAnswers.task5['00'][0]"),'0')
        page.evaluate('(tasks)=>{previewStudentAnswers={}; for(const t of tasks) previewStudentAnswers[t.id]=t.answer_key;evaluatePreviewAnswers()}',self.tasks)
        self.assertEqual(page.evaluate('Object.values(previewEvaluationResult).reduce((n,r)=>n+r.score,0)'),10)
        page.evaluate('activeTask=activeTest.tasks[5];renderTaskEditorForm()')
        self.assertEqual(page.locator('[data-logic-id="key:task6"] svg').count(),1)
        page.screenshot(path=str(ROOT/'.runtime/logic-teacher-desktop.png'),full_page=True)
        page.close()

    def test_loading_work_list_does_not_start_material_updates(self):
        page=self.make_page()
        page.evaluate("document.body.insertAdjacentHTML('beforeend','<div id=\"tests-grid\"></div>')")
        page.add_script_tag(content=(ROOT/'static/test-generator.js').read_text(encoding='utf-8'))
        tests=[dict(id='work',title='Суммативная работа за раздел «Логические основы компьютера»',grade_level='9',exam_type='СОР',quarter=2,task_count=20,total_score=20,class_letters=[])]
        for mode in ('server-error','network-error','refresh-error'):
            page.evaluate('''({tests,mode})=>{
              let gets=0;
              window.fetch=async(url,options)=>{
                if(options?.method==='POST'){
                  if(mode==='network-error') throw Error('offline');
                  return {ok:mode==='refresh-error',status:mode==='refresh-error'?200:500,json:async()=>({})};
                }
                gets++;
                return {ok:gets===1,status:gets===1?200:500,json:async()=>tests};
              };
            }''',dict(tests=tests,mode=mode))
            page.evaluate('loadTests()')
            self.assertIn('Логические основы компьютера',page.locator('#tests-grid').inner_text())
            self.assertNotIn('Не удалось загрузить тесты',page.locator('#tests-grid').inner_text())
        page.close()

    def test_parallel_loads_never_import_materials_or_show_unrelated_notices(self):
        page=self.make_page()
        page.evaluate("document.body.insertAdjacentHTML('beforeend','<div id=\"tests-grid\"></div>')")
        page.add_script_tag(content=(ROOT/'static/test-generator.js').read_text(encoding='utf-8'))
        test=dict(id='work',title='Суммативная работа за раздел «Логические основы компьютера»',grade_level='9',exam_type='СОР',quarter=2,task_count=20,total_score=20,class_letters=[])
        page.evaluate('''test=>{
          window.posts=0;window.notices=0;
          window.showToast=()=>window.notices++;
          window.fetch=async(url,options)=>{
            if(options?.method==='POST') {window.posts++;return {ok:false,status:500,json:async()=>({})};}
            return {ok:true,json:async()=>[test]};
          };
        }''',test)
        page.evaluate('Promise.all([loadTests(),loadTests(),loadTests()])')
        self.assertEqual(page.evaluate('window.posts'),0)
        self.assertEqual(page.evaluate('window.notices'),0)
        self.assertIn('Логические основы компьютера',page.locator('#tests-grid').inner_text())
        page.close()

    def test_student_action_reports_errors_and_releases_pending_action(self):
        for source in ('static/test-generator.js','generator/static/js/teacher.js'):
            page=self.make_page()
            page.add_script_tag(content=(ROOT/source).read_text(encoding='utf-8'))
            page.evaluate('''()=>{
              activeLaunch={id:'launch'};window.errors=[];window.refreshes=0;
              window.showToast=message=>errors.push(message);
              refreshStudentsList=async()=>{refreshes++};
              window.fetch=async()=>({ok:false,status:500,json:async()=>{throw Error('not JSON')}});
            }''')
            page.evaluate("studentAction('pupil','admit')")
            self.assertEqual(page.evaluate('window.errors'),['HTTP 500'])
            self.assertFalse(page.evaluate("pendingStudentActions.has('pupil')"))
            page.evaluate('window.fetch=async()=>({ok:true});void 0')
            page.evaluate("studentAction('pupil','admit')")
            self.assertEqual(page.evaluate('window.refreshes'),1)
            page.close()


if __name__=='__main__':
    unittest.main()
