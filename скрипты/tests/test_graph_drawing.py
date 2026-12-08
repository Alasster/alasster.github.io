"""Graph generator, drawing editor, persistence, and partial Python hints."""
import itertools
import json
import mimetypes
import subprocess
import tempfile
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import unquote, urlparse
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[2]
KEY='11 класс/2 четверть/7 урок.html'


class GraphDrawingTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.runtime=sync_playwright().start()
        cls.browser=cls.runtime.chromium.launch(channel='chrome',headless=True)

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.runtime.stop()

    def page(self,width=1440):
        page=self.browser.new_page(viewport={'width':width,'height':1100},has_touch=width<700)
        page.set_default_timeout(7000)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        def handler(route):
            url=urlparse(route.request.url)
            path=(ROOT/unquote(url.path).lstrip('/')).resolve()
            if url.hostname=='lesson.test' and path.is_relative_to(ROOT) and path.is_file():
                route.fulfill(status=200,content_type=mimetypes.guess_type(str(path))[0] or 'text/plain',body=path.read_bytes())
            elif '/api/' in url.path:
                route.fulfill(status=200,content_type='application/json',body=json.dumps({'lessons':{},'sor_embeds':{KEY:{'exam_url':'/generator/exam/test'}}}))
            else:
                route.fulfill(status=200,body='')
        page.route('**/*',handler)
        page.goto('http://lesson.test/'+KEY,wait_until='networkidle')
        page.wait_for_function('window.Q2?.graphDrawing')
        return page,errors

    def test_generator_and_partial_example(self):
        page,errors=self.page()
        cases=page.evaluate('''() => Array.from({length:900},(_,i)=>Q2.graphDrawing.makeTask(100000+i))''')
        counts=set()
        for case in cases:
            labels=case['labels'];counts.add(len(labels))
            self.assertIn(len(labels),(6,7,8))
            self.assertGreaterEqual(len(case['edges']),len(labels)+2)
            self.assertLessEqual(len(case['edges']),len(labels)+4)
            self.assertEqual(len(set(case['edges'])),len(case['edges']))
            graph={n:[] for n in labels}
            for edge in case['edges']:
                a,b=edge.split('-');self.assertLess(a,b)
                graph[a].append(b);graph[b].append(a)
            reached={labels[0]}
            while True:
                expanded=reached|{b for a in reached for b in graph[a]}
                if expanded==reached:break
                reached=expanded
            self.assertEqual(reached,set(labels))
            self.assertEqual(sum(map(len,graph.values())),2*len(case['edges']))
        self.assertEqual(counts,{6,7,8})
        code=page.evaluate('Q2.graphDrawing.snippet()')
        self.assertEqual(len(code.splitlines()),5)
        self.assertNotIn('print(',code)
        self.assertNotIn('for ',code)
        scope={};exec(code,scope)
        a,b=page.evaluate('Q2.graphDrawing.getState().task.edges[0]').split('-')
        self.assertEqual(scope['graph'],{a:[b],b:[a]})
        self.assertEqual(len(page.evaluate('Q2.graphDrawing.rubric')),5)
        self.assertEqual(errors,[])
        page.close()

    def test_draw_check_edit_restore_and_download(self):
        for width in (1440,390):
            page,errors=self.page(width)
            page.evaluate('goToSlide(2)')
            task=page.evaluate('Q2.graphDrawing.getState().task')
            self.assertEqual(page.locator('[data-node]').count(),0)
            page.locator('[data-action="check"]').click()
            self.assertEqual(page.evaluate('Q2.graphDrawing.evaluate().score'),0)
            # Actual pointer creation on the blank SVG canvas, including touch taps.
            for x,y in [(110,100),(300,100),(490,100),(680,100),(110,330),(300,330),(490,330),(680,330)][:len(task['labels'])]:
                point=page.locator('[data-canvas]').evaluate('(svg,xy)=>{const p=svg.createSVGPoint();p.x=xy[0];p.y=xy[1];const v=p.matrixTransform(svg.getScreenCTM());return {x:v.x,y:v.y}}',[x,y])
                if width<700:page.touchscreen.tap(point['x'],point['y'])
                else:page.mouse.click(point['x'],point['y'])
            self.assertEqual(page.locator('[data-node]').count(),len(task['labels']))
            page.locator('[data-mode="edge"]').click()
            page.locator('[data-node="A"]').click();page.locator('[data-node="A"]').click()
            self.assertIn('Петли',page.locator('.gd-feedback').inner_text())
            for edge in task['edges']:
                a,b=edge.split('-')
                page.locator(f'[data-node="{a}"]').click();page.locator(f'[data-node="{b}"]').click()
            page.locator('[data-action="check"]').click()
            self.assertEqual(page.evaluate('Q2.graphDrawing.evaluate().score'),2)
            self.assertIn('2 / 2',page.locator('.gd-feedback').inner_text())
            a,b=task['edges'][0].split('-')
            page.locator(f'[data-node="{a}"]').click();page.locator(f'[data-node="{b}"]').click()
            self.assertIn('уже нарисовано',page.locator('.gd-feedback').inner_text())
            extra=next('-'.join(pair) for pair in itertools.combinations(task['labels'],2) if '-'.join(pair) not in task['edges'])
            a,b=extra.split('-')
            page.locator(f'[data-node="{a}"]').click();page.locator(f'[data-node="{b}"]').click()
            page.locator('[data-action="check"]').click()
            self.assertEqual(page.evaluate('Q2.graphDrawing.evaluate().score'),1)
            page.locator(f'[data-remove-edge="{extra}"]').click()
            page.locator('[data-action="check"]').click()
            # Drag a node with all incident edges attached.
            page.locator('[data-mode="move"]').click()
            initial=page.evaluate('Q2.graphDrawing.getState().nodes.find(n=>n.id==="A")')
            box=page.locator('[data-node="A"]').bounding_box()
            page.mouse.move(box['x']+box['width']/2,box['y']+box['height']/2)
            page.mouse.down();page.mouse.move(box['x']+box['width']/2+25,box['y']+box['height']/2+30,steps=5);page.mouse.up()
            moved=page.evaluate('Q2.graphDrawing.getState().nodes.find(n=>n.id==="A")')
            self.assertNotEqual(initial,moved)
            self.assertEqual(page.evaluate('Q2.graphDrawing.evaluate().score'),2)
            page.reload(wait_until='networkidle');page.wait_for_function('window.Q2?.graphDrawing')
            self.assertEqual(page.evaluate('Q2.graphDrawing.getState().task'),task)
            self.assertEqual(page.evaluate('Q2.graphDrawing.evaluate().score'),2)
            page.evaluate('goToSlide(2)')
            self.assertFalse(page.evaluate('document.documentElement.scrollWidth>innerWidth'))
            page.locator('.gd-app').screenshot(path=str(Path(tempfile.gettempdir())/f'alasster-graph-editor-{width}.png'))
            with page.expect_download() as download:page.locator('[data-action="download"]').click()
            root=ET.fromstring(Path(download.value.path()).read_text(encoding='utf-8'))
            self.assertEqual(len(root.findall('.//{http://www.w3.org/2000/svg}circle')),len(task['labels']))
            page.evaluate('goToSlide(3)')
            self.assertEqual(page.locator('.gd-python-tasks article').count(),4)
            self.assertNotIn('for ',page.evaluate('Q2.graphDrawing.snippet()'))
            self.assertFalse(page.evaluate('document.documentElement.scrollWidth>innerWidth'))
            page.wait_for_timeout(350)
            page.locator('.gd-python').screenshot(path=str(Path(tempfile.gettempdir())/f'alasster-graph-python-{width}.png'))
            self.assertEqual(errors,[])
            page.close()

    def test_second_slide_unchanged_and_no_old_code(self):
        page,errors=self.page()
        old=subprocess.check_output(['git','show','HEAD:скрипты/q2-data-11.js'],cwd=ROOT).decode('utf-8')
        self.assertEqual(page.locator('#q2-root section.slide').count(),4)
        self.assertEqual(page.locator('.gd-python .q2-code').count(),1)
        self.assertTrue(page.evaluate("source=>{const review=JSON.stringify(Q2.lessons['11-q2-7'].slides[1]);Function(source)();return review===JSON.stringify(Q2.lessons['11-q2-7'].slides[1]);}",old))
        self.assertEqual(errors,[])
        page.close()

    def test_keyboard_delete_clear_and_new_variant(self):
        page,errors=self.page()
        page.evaluate('goToSlide(2)')
        task=page.evaluate('Q2.graphDrawing.getState().task')
        for _ in task['labels']:page.locator('[data-action="add"]').click()
        page.locator('[data-mode="edge"]').click()
        for node in ('A','B'):
            page.locator(f'[data-node="{node}"]').focus()
            page.keyboard.press('Enter')
        self.assertIn('A-B',page.evaluate('Q2.graphDrawing.getState().edges'))
        page.locator('[data-mode="delete"]').click()
        page.locator('[data-node="B"]').focus();page.keyboard.press('Enter')
        self.assertEqual(page.locator('[data-node]').count(),len(task['labels'])-1)
        self.assertEqual(page.evaluate('Q2.graphDrawing.getState().edges'),[])
        page.locator('[data-action="add"]').click()
        self.assertEqual(page.locator('[data-node="B"]').count(),1)
        page.once('dialog',lambda d:d.accept())
        page.locator('[data-action="clear"]').click()
        self.assertEqual(page.locator('[data-node]').count(),0)
        self.assertEqual(page.evaluate('Q2.graphDrawing.getState().task'),task)
        page.once('dialog',lambda d:d.accept())
        page.locator('[data-action="new"]').click()
        self.assertEqual(page.locator('[data-node]').count(),0)
        current=page.evaluate('Q2.graphDrawing.getState().task')
        page.evaluate('goToSlide(3)')
        self.assertIn(current['seed'],page.locator('.gd-python .gd-kicker').inner_text())
        self.assertEqual(errors,[])
        page.close()


if __name__=='__main__':unittest.main()
