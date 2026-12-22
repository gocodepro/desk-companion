"""Exercise the volume UI without writing to the Windows audio endpoint."""
from contextlib import ExitStack
import threading
import unittest
from unittest.mock import patch
from playwright.sync_api import sync_playwright
import server


class VolumeTest(unittest.TestCase):
    def test_slider(self):
        levels = [42]
        def fake(percent=None):
            if percent is not None:
                levels.append(percent)
            return {"percent": levels[-1], "muted": False}

        with server.ThreadingHTTPServer(("127.0.0.1",0),server.Companion) as http, \
                patch.object(server.volume,"level",side_effect=fake), \
                patch.object(server.spotify_api.player,"top",return_value={"tracks":[]}), \
                ExitStack() as cleanup, sync_playwright() as pw:
            http.prefix="/test"
            threading.Thread(target=http.serve_forever,daemon=True).start()
            cleanup.callback(http.shutdown)
            browser=pw.chromium.launch(channel="chrome",headless=True)
            page=browser.new_page(is_mobile=True,has_touch=True)
            page.route("**/api/completion?*",lambda route:route.fulfill(status=503))
            touch=page.context.new_cdp_session(page)
            for w,h in [(667,455),(360,720)]:
                page.set_viewport_size(dict(width=w,height=h))
                page.goto("http://%s:%s/test/" % http.server_address)
                page.locator("#intro").click()
                page.locator("#intro").wait_for(state="detached")
                slider=page.locator("#masterVolume")
                slider.wait_for()
                self.assertEqual(int(slider.input_value()),levels[-1])
                box=slider.bounding_box()
                self.assertGreaterEqual(box["width"],44)
                def point(kind,percent):
                    touch.send("Input.dispatchTouchEvent",dict(type=kind,touchPoints=[] if percent is None else [
                        dict(x=box["x"]+22,y=box["y"]+9+(box["height"]-18)*(1-percent/100))]))
                point("touchStart",levels[-1])
                point("touchMove",70)
                point("touchMove",85)
                point("touchEnd",None)
                page.wait_for_timeout(400)
                self.assertAlmostEqual(levels[-1],85,delta=2)
                point("touchStart",85)
                point("touchMove",20)
                point("touchEnd",None)
                page.wait_for_timeout(400)
                self.assertAlmostEqual(levels[-1],20,delta=2)
                page.click("#openFocus")
                self.assertFalse(slider.is_visible())
            browser.close()
