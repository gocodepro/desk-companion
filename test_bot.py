"""Local browser integration and task marker tests. No live playback or user logs."""
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from contextlib import ExitStack
import threading
import unittest
from playwright.sync_api import sync_playwright
import completion
import server


class BotTests(unittest.TestCase):
    def test_events(self):
        with TemporaryDirectory() as folder:
            root = Path(folder)
            log = root / 'rollout-sample.jsonl'
            def write(event):
                with log.open('ab') as out:
                    out.write(b'{"timestamp":"now","ordinal":5,"type":"event_msg","payload":{"type":"' + event + b'"}}\n')
            offsets = {}
            write(b'task_complete')
            completion.scan(root, offsets, initial=True)
            self.assertFalse(completion.scan(root, offsets))
            for event in [b'task_started', b'turn_aborted', b'task_started', b'task_failed', b'task_started', b'task_complete']:
                write(event)
                completion.publish(completion.scan(root, offsets))
                snapshot = completion.wait(None)
                self.assertEqual(snapshot['working'], event == b'task_started')
                self.assertEqual(snapshot['failed'], event in (b'task_failed', b'turn_aborted'))
                self.assertEqual(bool(snapshot['completed']), event == b'task_complete')

    def test_phone(self):
        with server.ThreadingHTTPServer(('127.0.0.1',0),server.Companion) as http, \
                patch.object(server.spotify_api.player, 'top',return_value={'tracks':[]}), \
                ExitStack() as cleanup, sync_playwright() as pw:
            http.prefix='/test'
            threading.Thread(target=http.serve_forever,daemon=True).start()
            cleanup.callback(http.shutdown)
            browser=pw.chromium.launch(channel='chrome',headless=True)
            page=browser.new_page(viewport={'width':760,'height':380},is_mobile=True,has_touch=True)
            errors=[]
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.route('**/api/completion?*',lambda route:route.fulfill(status=503))
            page.goto('http://%s:%s/test/' % http.server_address)
            page.locator("#face.waking").wait_for()
            page.wait_for_timeout(2900)
            self.assertTrue(page.locator("#greeting").is_visible())
            page.locator("#intro").wait_for(state="detached",timeout=3000)
            self.assertEqual(page.locator("#face").evaluate("e=>e.style.transform"), "")
            def expect(name):
                page.locator('#face[data-expression="'+name+'"]').wait_for(timeout=2500)
            expect('idle')
            for eye in page.locator('#face svg').all():
                self.assertEqual(eye.evaluate('e => getComputedStyle(e).backgroundColor'), 'rgba(0, 0, 0, 0)')
            self.assertEqual(page.locator('#face svg').count(),2)
            page.route('**/api/status?*',lambda route:route.fulfill(json={'connected':True,'media':[{'source':'Spotify','title':'Demo','artist':'Sample','state':'Playing'}]}))
            page.evaluate("window.refreshPlayback()")
            page.locator('#face[data-expression="carefree"]').wait_for(timeout=8000)
            page.wait_for_timeout(700)
            for _ in range(3):
                page.touchscreen.tap(380,90)
                page.wait_for_timeout(90)
                self.assertEqual(page.locator('#face').get_attribute('data-expression'),'carefree')
            page.unroute('**/api/status?*')
            page.evaluate("window.refreshPlayback()")
            expect('idle')
            page.touchscreen.tap(380,90)
            expect('curious')
            page.touchscreen.tap(380,90)
            expect('love')
            page.touchscreen.tap(380,90)
            expect('annoyed')
            page.click('#openFocus')
            page.click('#startFocus')
            expect('focused')
            page.click('#backFocus')
            expect('focused')
            page.evaluate("botEvent('complete')")
            expect('happy')
            page.wait_for_timeout(5100)
            expect('focused')
            page.set_viewport_size({'width':360,'height':720})
            page.click('#openFocus')
            page.click('#secondary')
            expect('idle')
            page.click('#secondary')
            expect('break')
            self.assertFalse(errors,errors)
            browser.close()


if __name__ == '__main__':
    unittest.main()
