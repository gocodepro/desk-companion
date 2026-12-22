"""Exercise MUSIC-01 locally with fake tracks, no Spotify account or playback."""
import os
from contextlib import ExitStack
import threading
from pathlib import Path
from unittest.mock import patch
import unittest
from playwright.sync_api import sync_playwright
import server
import spotify_api as api


class Selector(unittest.TestCase):
    @patch.object(api, "desktop_closed", return_value=False)
    def test_api(self, closed):
        client = api.Spotify()
        tracks = [dict(id=str(i), name="Song "+str(i), album={"images":[{"url":"https://example.com/art"}]},
                       artists=[{"name":"Demo"}]) for i in range(24)]
        with patch.object(client, "authorize"), patch.object(client, "api", return_value={"items": tracks}) as fetch:
            self.assertEqual(len(client.top()["tracks"]),20)
            client.top()
            fetch.assert_called_once_with("/top/tracks?limit=20&time_range=medium_term")
            with self.assertRaises(api.Problem):
                client.play("unlisted")
            client.play("4")
            fetch.assert_called_with("/player/play", {"uris":["spotify:track:4"]})

    def test_launch(self):
        client = api.Spotify()
        song = {"id":"A"*22,"title":"Demo"}
        client.tracks = [song]
        playing = [{"source":"Spotify","state":"Playing","title":"Demo"}]
        with patch.object(client,"authorize"), patch.object(client,"api") as endpoint, \
                patch.object(api,"desktop_closed",return_value=True) as closed, \
                patch.object(os,"startfile") as launch, patch.object(api.media,"current",return_value=playing):
            client.play(song["id"])
            launch.assert_called_once_with("spotify:track:" + song["id"] + ":play")
            endpoint.assert_not_called()
            closed.return_value=False
            def fail(status):
                problem = api.Problem("Spotify error")
                problem.__cause__ = api.HTTPError("test",status,"test",{},None)
                return problem
            endpoint.side_effect=fail(404)
            client.play(song["id"])
            self.assertEqual(launch.call_count,2)
            endpoint.side_effect=fail(403)
            with self.assertRaises(api.Problem):
                client.play(song["id"])
            self.assertEqual(launch.call_count,2)

    def test_gestures(self):
        catalog = {"tracks":[], "message":"Run connect-spotify.cmd on the PC."}
        with server.ThreadingHTTPServer(("127.0.0.1",0),server.Companion) as http, \
                patch.object(api.player, "top",return_value=catalog) as top, \
                patch.object(api.player, "play") as play, ExitStack() as cleanup, sync_playwright() as pw:
            http.prefix = "/test"
            threading.Thread(target=http.serve_forever,daemon=True).start()
            cleanup.callback(http.shutdown)
            browser = pw.chromium.launch(channel="chrome", headless=True)
            page = browser.new_page(viewport={"width":760,"height":380},has_touch=True,is_mobile=True)
            errors = []
            page.on("pageerror",lambda e:errors.append(str(e)))
            url = "http://%s:%s/test/" % http.server_address
            def load():
                with page.expect_response("**/api/spotify/top"):
                    page.goto(url)
                    page.locator("#intro").click()
                    page.locator("#intro").wait_for(state="detached")
                page.wait_for_timeout(100)
            mouse = page.mouse
            def start():
                mouse.move(15,190)
                mouse.down()
                page.wait_for_timeout(200)
            load()
            start()
            self.assertIn("connect-spotify",page.inner_text("#wheelMessage"))
            mouse.up()
            catalog["tracks"] = [dict(id=str(i),title="Track "+str(i),artist="Artist",
                image="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='50' height='50'><circle r='30' fill='green'/></svg>") for i in range(20)]
            load()
            self.assertFalse(page.is_visible("#musicWheel"))
            face = page.locator("#face").bounding_box()
            mouse.click(15,190)
            page.wait_for_timeout(200)
            play.assert_not_called()
            start()
            mouse.move(15,86,steps=6)
            page.wait_for_timeout(80)
            self.assertIn("Track 2",page.inner_text(".musicRow.selected"))
            self.assertEqual(face["height"],page.locator("#face").bounding_box()["height"])
            self.assertEqual(top.call_count,2)
            with page.expect_response("**/api/spotify/play"):
                mouse.up()
            page.wait_for_timeout(200)
            play.assert_called_once_with("2")
            self.assertFalse(page.is_visible("#musicWheel"))
            start()
            page.dispatch_event("#musicEdge","pointercancel")
            mouse.up()
            play.assert_called_once()
            start()
            page.evaluate("window.dispatchEvent(new Event('blur'))")
            mouse.up()
            play.assert_called_once()
            page.set_viewport_size({"width":375,"height":720})
            page.wait_for_timeout(250)
            play.side_effect = api.Problem("Open Spotify first")
            touch = page.context.new_cdp_session(page)
            def point(kind,y):
                touch.send("Input.dispatchTouchEvent",dict(type=kind,touchPoints=[] if y is None else [{"x":20,"y":y}]))
            point("touchStart",400)
            point("touchMove",330)
            point("touchCancel",None)
            page.wait_for_timeout(200)
            play.assert_called_once()
            point("touchStart",400)
            point("touchMove",330)
            with page.expect_response("**/api/spotify/play"):
                point("touchEnd",None)
            page.wait_for_timeout(200)
            self.assertIn("Open Spotify",page.inner_text("#musicFeedback"))
            self.assertEqual(play.call_count,2)
            page.click("#openFocus")
            self.assertFalse(page.is_visible("#musicEdge"))
            self.assertFalse(errors,errors)
            browser.close()


if __name__ == "__main__":
    unittest.main()
