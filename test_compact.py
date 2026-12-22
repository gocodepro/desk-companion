from pathlib import Path
from playwright.sync_api import sync_playwright
from unittest.mock import patch
from contextlib import ExitStack
import unittest,threading,server

class Compact(unittest.TestCase):
    def test_layout(self):
        item=dict(source="Spotify",state="Playing",title="A long track title for the phone",artist="Artist",position=60,duration=240,rate=1,next=True,previous=True)
        with server.ThreadingHTTPServer(("127.0.0.1",0),server.Companion) as http, ExitStack() as cleanup, sync_playwright() as pw:
            http.prefix="/test"
            threading.Thread(target=http.serve_forever,daemon=True).start()
            cleanup.callback(http.shutdown)
            browser=pw.chromium.launch(channel="chrome",headless=True)
            page=browser.new_page(is_mobile=True,has_touch=True,user_agent="Android 4.3")
            page.route("**/api/**",lambda r:r.fulfill(json=dict(connected=True,volume=dict(percent=45,muted=False),media=[item],tracks=[])) if "/status" in r.request.url else r.fulfill(status=503))
            for w,h in [(240,320),(320,200),(320,360),(320,400),(320,420),(360,510),(480,240),(533,270),(568,320),(640,360)]:
                page.set_viewport_size(dict(width=w,height=h))
                page.goto("http://%s:%s/test/"%http.server_address)
                page.locator("#intro").click()
                page.locator("#intro").wait_for(state="detached")
                page.locator("#timeline").wait_for()
                def check(selectors):
                    bounds=[]
                    for selector in selectors.split():
                        rect=page.locator(selector).bounding_box()
                        if not rect: continue
                        x,y=rect["x"],rect["y"]
                        r,b=x+rect["width"],y+rect["height"]
                        self.assertTrue(x>=-1 and y>=-1 and r<=w+1 and b<=h+1,(w,h,selector,rect))
                        for a,c,d,e,other in bounds:
                            self.assertTrue(x>=d or y>=e or r<=a or b<=c,(w,h,selector,other))
                        bounds.append((x,y,r,b,selector))
                check("#openFocus .eye:first-child .eye:last-child #previous #playback #next #media #status #volume #expand")
                page.click("#openFocus")
                check("#backFocus .eye:first-child .eye:last-child #dial #remaining #secondary #startFocus #status #expand")
            browser.close()
