(function () {
  "use strict";
  var edge = byId("musicEdge"), wheel = byId("musicWheel"), box = byId("trackRows");
  var list = [], rows = [], message = "Loading Spotify...", gesture, pending;
  var position = 0, lastId, playing = false, loading = false, feedbackTimer, frame;
  var raf = window.requestAnimationFrame || function (fn) { return setTimeout(fn,16); };

  function feedback(value) {
    var notice = byId("musicFeedback");
    clearTimeout(feedbackTimer);
    notice.textContent = value;
    notice.hidden = false;
    feedbackTimer = setTimeout(function () { notice.hidden = true; }, 3500);
  }

  function build(data) {
    if (gesture) { pending = data; return; }
    if (JSON.stringify(data.tracks) !== JSON.stringify(list)) {
      list = data.tracks;
      box.textContent = "";
      rows = list.map(function (song) {
        var row = document.createElement("div"), cover = document.createElement("div");
        var caption = document.createElement("span"), title = document.createElement("b");
        var artist = document.createElement("small");
        row.className = "musicRow";
        cover.className = "musicCover";
        cover.textContent = "\u266b";
        if (song.image) {
          var img = new Image();
          img.alt = "";
          img.onload = function () { cover.textContent = ""; cover.appendChild(img); };
          img.src = song.image;
        }
        title.textContent = song.title;
        artist.textContent = song.artist;
        caption.appendChild(title);
        caption.appendChild(artist);
        row.appendChild(cover);
        row.appendChild(caption);
        box.appendChild(row);
        return row;
      });
    }
    message = data.message || "No Spotify tracks found.";
  }

  function load() {
    if (gesture || loading || document.hidden) return;
    loading = true;
    var req = new XMLHttpRequest();
    req.open("GET","api/spotify/top");
    req.timeout = 16000;
    req.onloadend = function () {
      loading = false;
      if (req.status === 200) {
        try { build(JSON.parse(req.responseText)); return; } catch (e) {}
      }
      message = "Cannot reach the laptop. Check your connection.";
    };
    req.send();
  }

  function play(song) {
    playing = true;
    var req = new XMLHttpRequest();
    req.open("POST","api/spotify/play");
    req.setRequestHeader("X-Track", song.id);
    req.timeout = 35000;
    var patience = setTimeout(function () { feedback("Starting Spotify on your laptop..."); }, 700);
    req.onloadend = function () {
      clearTimeout(patience);
      playing = false;
      if (req.status === 204) {
        lastId = song.id;
        feedback("Spotify \u00b7 " + song.title);
        window.refreshPlayback();
      } else {
        var error = "Playback unconfirmed. Check your connection.";
        try { error = JSON.parse(req.responseText).message || error; } catch (e) {}
        botEvent("error");
        feedback(error);
        if (req.status === 409) load();
      }
    };
    req.send();
  }

  function clamp(n) { return Math.max(0,Math.min(list.length-1,n)); }
  function draw() {
    var g = gesture, selected = Math.round(position);
    rows.forEach(function (row,i) {
      var dy = (i-position)*g.step, t = dy/(g.height*.44);
      row.style.display = Math.abs(t)>1.1 ? "none" : "";
      if (Math.abs(t)>1.1) return;
      var x = g.width*.1628*(1-t*t)-g.radius;
      row.style.webkitTransform = row.style.transform = "translate3d("+Math.max(5,x)+"px,"+(dy-g.radius)+"px,0) scale("+
        (i === selected ? 1.15 : 1)+")";
      row.className = i === selected ? "musicRow selected" : "musicRow";
    });
  }

  function animate() {
    var g = gesture;
    if (!g) return;
    var now = Date.now(), dt = Math.min(50,now-g.time);
    g.time = now;
    // Continue scrolling near either end, even on short landscape screens.
    if (g.moved && (g.y < g.height*.12 || g.y > g.height*.88)) {
      position = clamp(position + (g.y < g.height/2 ? 1 : -1)*dt/175);
      g.dirty = true;
    }
    if (g.dirty) { draw(); g.dirty = false; }
    frame = raf(animate);
  }

  function begin(p) {
    if (gesture || playing || document.body.classList.contains("focus")) return;
    var now = Date.now(), height = window.innerHeight;
    gesture = {id:p.pointerId, start:now, time:now, x:p.clientX, y:p.clientY, initial:p.clientY,
      width:wheel.offsetWidth, height:height, radius:rows.length ? rows[0].firstChild.offsetWidth/2 : 20,
      step:height<=480 ? 52 : 68};
    position = 0;
    var current = window.session;
    list.forEach(function (song,i) {
      if (song.id === lastId) position = i;
    });
    if (current && current.source === "Spotify") {
      list.some(function (song,i) {
        if (song.title !== current.title || song.artist !== current.artist) return false;
        position = i; return true;
      });
    }
    byId("wheelMessage").textContent = list.length ? "" : message;
    wheel.className = "open";
    wheel.setAttribute("aria-hidden","false");
    draw(); animate();
  }

  function move(p) {
    var g = gesture;
    if (!g || g.id !== p.pointerId) return;
    if (p.clientX-g.x > Math.min(140,innerWidth*.33)) { finish(false); return; }
    if (!g.moved && Math.abs(p.clientY-g.initial)<8) return;
    g.moved = true;
    position = clamp(position + (g.y-p.clientY)/g.step);
    g.y = p.clientY;
    g.dirty = true;
  }

  function finish(commit) {
    var g = gesture;
    if (!g) return;
    var song = list[Math.round(position)];
    gesture = null;
    (window.cancelAnimationFrame || clearTimeout)(frame);
    wheel.className = "";
    wheel.setAttribute("aria-hidden","true");
    if (commit && song && (g.moved || Date.now()-g.start >= 300)) play(song);
    setTimeout(function () {
      if (!gesture && pending) { var data = pending; pending = null; build(data); }
    },155);
  }
  function cancel() { finish(false); }
  if (window.PointerEvent) {
    edge.onpointerdown = function (e) {
      if (!e.isPrimary || e.button !== 0) return;
      e.preventDefault();
      edge.setPointerCapture(e.pointerId);
      begin(e);
    };
    edge.onpointermove = move;
    edge.onpointerup = function (e) {
      if (gesture && e.pointerId === gesture.id) { move(e); finish(true); }
    };
    edge.onpointercancel = edge.onlostpointercapture = cancel;
  } else {
    edge.ontouchstart = function (e) { e.preventDefault(); begin(e.touches[0]); };
    edge.ontouchmove = function (e) { e.preventDefault(); move(e.touches[0]); };
    edge.ontouchend = function (e) { move(e.changedTouches[0]); finish(true); };
    edge.ontouchcancel = cancel;
  }
  document.addEventListener("touchstart",function (e) { if (e.touches.length>1) cancel(); },true);
  edge.oncontextmenu = function (e) { e.preventDefault(); };
  window.addEventListener("blur",cancel);
  window.addEventListener("resize",cancel);
  window.addEventListener("pagehide",cancel);
  document.addEventListener("visibilitychange",function () { if (document.hidden) cancel(); else load(); });
  document.addEventListener("keydown",function (e) { if (e.key==="Escape") cancel(); });
  load();
  setInterval(load,60000);
})();
