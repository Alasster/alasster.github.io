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
            self.assertGreaterEqual(len(case['edges']),4)
            self.assertLessEqual(len(case['edges']),6)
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
            self.assertEqual(sum(map(len,graph.values())),2*len(case['edges']))
        self.assertEqual(counts,{6,7,8})
        code=page.evaluate('Q2.graphDrawing.snippet()')
        self.assertEqual(len(code.splitlines()),2)
        self.assertNotIn('print(',code)
        self.assertNotIn('for ',code)
        scope={};exec(code,scope)
        a,b=page.evaluate('Q2.graphDrawing.getState().task.edges[0]').split('-')
        self.assertEqual(len(scope['graph']),3)
        self.assertEqual(scope['graph'][a],[b])
        self.assertEqual(scope['graph'][b],[])
        self.assertEqual([v for k,v in scope['graph'].items() if k not in (a,b)],[[]])
        self.assertEqual(len(page.evaluate('Q2.graphDrawing.rubric')),5)
        self.assertEqual(errors,[])
        page.close()

    def test_compact_editor_undo_and_persistence(self):
        for width,height in [(1366,768),(390,900)]:
            page,errors=self.page(width)
            page.set_viewport_size({'width':width,'height':height})
            page.evaluate('goToSlide(2)')
            task=page.evaluate('Q2.graphDrawing.getState().task')
            self.assertEqual(page.locator('#q2-root section.slide').count(),4)
            self.assertEqual(page.locator('.gd-app button').count(),4)
            self.assertEqual(page.locator('.gd-side .q2-code').count(),1)
            self.assertEqual(page.locator('.gd-loop').inner_text(),'for vertex in graph:')
            self.assertNotIn('print(',page.locator('.gd-side').inner_text())
            self.assertEqual(page.locator('.gd-tasks article').count(),4)
            if width>1000:
                self.assertLess(page.locator('.gd-app').bounding_box()['y']+page.locator('.gd-app').bounding_box()['height'],height)
            self.assertEqual(page.locator('[data-node]').count(),0)
            for x,y in [(110,100),(300,100),(490,100),(680,100),(110,330),(300,330),(490,330),(680,330)][:len(task['labels'])]:
                point=page.locator('[data-canvas]').evaluate('(svg,xy)=>{const p=svg.createSVGPoint();p.x=xy[0];p.y=xy[1];const v=p.matrixTransform(svg.getScreenCTM());return {x:v.x,y:v.y}}',[x,y])
                page.mouse.click(point['x'],point['y'])
            self.assertEqual(page.locator('[data-node]').count(),len(task['labels']))
            page.locator('[data-mode="edge"]').click()
            for edge in task['edges']:
                a,b=edge.split('-')
                page.locator(f'[data-node="{a}"]').click();page.locator(f'[data-node="{b}"]').click()
            self.assertEqual(page.evaluate('Q2.graphDrawing.evaluate().score'),2)
            page.locator('[data-clear]').click()
            self.assertEqual(page.locator('[data-node]').count(),0)
            self.assertEqual(page.evaluate('Q2.graphDrawing.getState().task'),task)
            page.locator('[data-undo]').click()
            self.assertEqual(page.evaluate('Q2.graphDrawing.evaluate().score'),2)
            page.locator('[data-undo]').click()
            self.assertEqual(page.evaluate('Q2.graphDrawing.evaluate().score'),1)
            a,b=task['edges'][-1].split('-')
            page.locator(f'[data-node="{a}"]').click();page.locator(f'[data-node="{b}"]').click()
            self.assertEqual(page.evaluate('Q2.graphDrawing.evaluate().score'),2)
            before=page.evaluate('Q2.graphDrawing.getState().nodes.find(n=>n.id==="A")')
            box=page.locator('[data-node="A"]').bounding_box()
            page.mouse.move(box['x']+box['width']/2,box['y']+box['height']/2)
            page.mouse.down();page.mouse.move(box['x']+box['width']/2+20,box['y']+box['height']/2+15,steps=5);page.mouse.up()
            self.assertNotEqual(before,page.evaluate('Q2.graphDrawing.getState().nodes.find(n=>n.id==="A")'))
            page.locator('[data-undo]').click()
            self.assertEqual(before,page.evaluate('Q2.graphDrawing.getState().nodes.find(n=>n.id==="A")'))
            page.reload(wait_until='networkidle');page.wait_for_function('window.Q2?.graphDrawing')
            self.assertEqual(page.evaluate('Q2.graphDrawing.getState().task'),task)
            self.assertEqual(page.evaluate('Q2.graphDrawing.evaluate().score'),2)
            page.evaluate('goToSlide(2)')
            self.assertFalse(page.evaluate('document.documentElement.scrollWidth>innerWidth'))
            page.wait_for_timeout(300)
            page.screenshot(path=str(Path(tempfile.gettempdir())/f'alasster-graph-compact-{width}.png'),full_page=True)
            self.assertEqual(errors,[])
            page.close()

    def test_second_slide_unchanged(self):
        page,errors=self.page()
        old=subprocess.check_output(['git','show','HEAD:скрипты/q2-data-11.js'],cwd=ROOT).decode('utf-8')
        self.assertTrue(page.evaluate("source=>{const review=JSON.stringify(Q2.lessons['11-q2-7'].slides[1]);Function(source)();return review===JSON.stringify(Q2.lessons['11-q2-7'].slides[1]);}",old))
        self.assertEqual(errors,[])
        page.close()


if __name__=='__main__':unittest.main()
