"""Exercise the actual student editor and both teacher interfaces in a browser."""
import json
from pathlib import Path
import re
import sys
import unittest

ROOT = Path(__file__).parent
GEN = ROOT / 'generator'
sys.path.insert(0, str(GEN))
from sorting_python import grade_sorting, sorting_task
from test_sorting_python import BUBBLE, SELECTION
import test_python_shared_engine as shared_engine


class SortingBrowserTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        shared_engine.SharedPythonEngineTests.setUpClass()
        cls.base = shared_engine.SharedPythonEngineTests.base

    @classmethod
    def tearDownClass(cls):
        shared_engine.SharedPythonEngineTests.tearDownClass()

    def test_editor_run_draft_mobile_and_teacher_preview(self):
        from playwright.sync_api import sync_playwright
        with sync_playwright() as p:
            browser = p.chromium.launch(channel='msedge', headless=True)
            for name, html_path, js_path in (
                ('student', GEN/'templates/exam.html', GEN/'static/js/student.js'),
                ('teacher', GEN/'templates/teacher.html', GEN/'static/js/teacher.js'),
                ('dashboard', ROOT/'dashboard.html', ROOT/'static/test-generator.js'),
            ):
                page = browser.new_page(viewport={'width': 1100, 'height': 850})
                page.set_default_timeout(5000)
                errors = []
                page.on('pageerror', lambda e: errors.append(str(e)))
                html = re.sub(r'<script\b[^>]*>[\s\S]*?</script>|<link\b[^>]*>', '', html_path.read_text(encoding='utf-8'))
                def route(r):
                    url = r.request.url
                    if '/api/student/python/run' in url:
                        data = r.request.post_data_json
                        r.fulfill(json={'ok': True, 'engine': 'python-studio'})
                    elif '/api/teacher/python/check' in url:
                        data = r.request.post_data_json
                        score, graded = grade_sorting(data['code'], data['task']['answer_key'])
                        r.fulfill(json={'score': score, 'is_graded': graded})
                    elif '/api/student/save' in url:
                        r.fulfill(json={'ok': True, 'version': 100})
                    elif r.request.resource_type == 'document':
                        r.fulfill(body=html, content_type='text/html')
                    else:
                        r.fulfill(json={})
                page.route('**/api/**', route)
                page.goto(self.base)
                page.set_content(html)
                page.add_script_tag(content=(GEN/'static/js/assessment-python.js').read_text(encoding='utf-8'))
                for css in ('app.css', 'cabinet-theme.css'):
                    page.add_style_tag(content=(GEN/'static/css'/css).read_text(encoding='utf-8'))
                page.add_script_tag(content=(GEN/'static/js/python-task-ui.js').read_text(encoding='utf-8'))
                page.add_script_tag(content=js_path.read_text(encoding='utf-8'))
                for variant, source in (('1', BUBBLE), ('2', SELECTION)):
                    task = dict(sorting_task(variant), id='python1', order_index=17)
                    if name == 'student':
                        safe = {k: v for k, v in task.items() if k not in ('answer_key', 'comment_explanation')}
                        page.evaluate('''task => {
                            currentTasks=[task]; currentAttempt={status:'in_progress'};
                            localDrafts={}; launchId='test'; getStudentToken=()=>'token';
                            renderTasks(); showScreen('screen-testing');
                        }''', safe)
                        editor = page.locator('#python-source-python1')
                        self.assertEqual(editor.input_value(), task['options'][0])
                        editor.fill(source)
                        page.locator('#python-run-python1').click()
                        expected = '[1, 2, 3, 6, 7, 9]' if variant == '1' else '[1, 2, 4, 5, 7, 8]'
                        page.wait_for_function('expected=>document.getElementById("python-output-python1").textContent.trim()===expected', arg=expected)
                        self.assertEqual(page.evaluate('JSON.parse(localStorage.getItem("bagalau_draft_test")).python1.answer'), source)
                        page.evaluate('renderTasks()')
                        self.assertEqual(editor.input_value(), source)
                        page.set_viewport_size({'width': 390, 'height': 844})
                        self.assertLessEqual(editor.bounding_box()['width'], 390)
                        editor.fill('a = [1]\nprint(a[5])')
                        page.locator('#python-run-python1').click()
                        page.wait_for_function('document.getElementById("python-output-python1").classList.contains("is-error")')
                        self.assertIn('2',page.locator('#python-output-python1').inner_text())
                        self.assertFalse(page.locator('#python-run-python1').is_disabled())
                        page.set_viewport_size({'width': 1100, 'height': 850})
                    else:
                        page.evaluate('''task=>{
                            activeTest={id:'test',tasks:[task],has_variants:true};
                            activeTask=task; renderTaskEditorForm();
                        }''', task)
                        self.assertIn('a = [', page.locator('#task-editor-form-container textarea').first.input_value())
                        self.assertEqual(page.locator('#task-editor-form-container .python-rubric-code').count(), 4)
                        preview = page.evaluate('''({task,source})=>{
                            previewStudentAnswers={};previewStudentAnswers[task.id]=source;
                            return PythonTaskUI.preview(task,source,escapeHtml);
                        }''', {'task': task, 'source': source})
                        page.evaluate('html=>{const box=document.createElement("div");box.id="python-test-preview";box.innerHTML=html;document.body.appendChild(box);}', preview)
                        awaitable = page.evaluate('''async ()=>{
                            const button=document.querySelector('#python-test-preview button');
                            await PythonTaskUI.runPreview('python1',button);
                            return document.getElementById('python-preview-python1').textContent;
                        }''')
                        self.assertEqual(page.locator('#python-preview-score-python1').inner_text(), '4 / 4')
                        page.evaluate('document.getElementById("python-test-preview").remove()')
                if name != 'student':
                    page.evaluate('''() => {
                        activeTask={id:'custom',variant:'1',order_index:1,question_type:'python_code',question_text:'Custom task',...PythonTaskUI.defaults()};
                        activeTest.tasks=[activeTask]; renderTaskEditorForm();
                    }''')
                    page.locator('#task-editor-form-container').evaluate('el=>{for(let p=el;p;p=p.parentElement){p.style.display="block";p.hidden=false;p.inert=false;}}')
                    page.get_by_label('Начальный код для ученика', exact=True).fill('x = int(input())')
                    page.get_by_label('Полный правильный код', exact=True).fill('_x = int(input())\nprint(_x)')
                    page.locator('#task-editor-form-container .python-rubric-code').fill('result = value * 2')
                    points = page.locator('#task-editor-form-container input[aria-label="Баллы за фрагмент"]')
                    points.fill('2.5')
                    points.press('Tab')
                    self.assertEqual(page.evaluate('activeTask.max_score'), 2.5)
                    self.assertEqual(page.evaluate('activeTask.options[0]'), 'x = int(input())')
                    self.assertEqual(page.evaluate('activeTask.answer_key.reference_code'), '_x = int(input())\nprint(_x)')
                    self.assertEqual(page.get_by_role('button',name='Проверить эталон',exact=True).count(),0)
                    self.assertEqual(page.evaluate('activeTask.answer_key.rubric[0].code'), 'result = value * 2')
                self.assertEqual(errors, [], (name, errors))
                page.close()
            browser.close()


if __name__ == '__main__':
    unittest.main()
