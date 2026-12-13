"""Exercise the actual student editor and both teacher interfaces in a browser."""
import json
from pathlib import Path
import re
import sys
import unittest

ROOT = Path(__file__).parent
GEN = ROOT / 'generator'
sys.path.insert(0, str(GEN))
from sorting_python import SortingRunner, grade_sorting, sorting_task
from test_sorting_python import BUBBLE, SELECTION


class SortingBrowserTests(unittest.TestCase):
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
                        report = SortingRunner().run(data['answer'])
                        r.fulfill(json={'ok': report['error'] is None, **report})
                    elif '/api/teacher/python/check' in url:
                        data = r.request.post_data_json
                        report = SortingRunner().run(data['code'])
                        score, graded = grade_sorting(data['code'], data['task']['answer_key'])
                        r.fulfill(json={**report, 'score': score, 'is_graded': graded})
                    elif '/api/student/save' in url:
                        r.fulfill(json={'ok': True, 'version': 100})
                    elif r.request.resource_type == 'document':
                        r.fulfill(body=html, content_type='text/html')
                    else:
                        r.fulfill(json={})
                page.route('**/*', route)
                page.goto('http://assessment.test/')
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
                        editor = page.locator('.exam-python-source')
                        self.assertEqual(editor.input_value(), task['options'][0])
                        editor.fill(source)
                        page.locator('#python-run-python1').click()
                        expected = '[1, 2, 3, 6, 7, 9]' if variant == '1' else '[1, 2, 4, 5, 7, 8]'
                        page.wait_for_function('expected=>document.getElementById("python-output-python1").textContent===expected', arg=expected)
                        self.assertEqual(page.evaluate('JSON.parse(localStorage.getItem("bagalau_draft_test")).python1.answer'), source)
                        page.evaluate('renderTasks()')
                        self.assertEqual(editor.input_value(), source)
                        page.set_viewport_size({'width': 390, 'height': 844})
                        self.assertLessEqual(editor.bounding_box()['width'], 390)
                        editor.fill('a = [1]\nprint(a[5])')
                        page.locator('#python-run-python1').click()
                        page.wait_for_function('document.getElementById("python-output-python1").textContent.includes("индекс")')
                        self.assertFalse(page.locator('#python-run-python1').is_disabled())
                        page.set_viewport_size({'width': 1100, 'height': 850})
                    else:
                        page.evaluate('''task=>{
                            activeTest={id:'test',tasks:[task],has_variants:true};
                            activeTask=task; renderTaskEditorForm();
                        }''', task)
                        self.assertIn('a = [', page.locator('#task-editor-form-container textarea').last.input_value())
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
                        self.assertIn('4 / 4', awaitable)
                        page.evaluate('document.getElementById("python-test-preview").remove()')
                self.assertEqual(errors, [], (name, errors))
                page.close()
            browser.close()


if __name__ == '__main__':
    unittest.main()
