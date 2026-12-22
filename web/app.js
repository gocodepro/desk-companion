(function (status) {
  var timer, generation = 0, failures = 0;
  window.refreshPlayback = function () { clearTimeout(timer); timer = setTimeout(check, 400); };
  function check() {
    var id = ++generation, volumeVersion = laptopVolume.version;
    var request = new XMLHttpRequest();
    request.open("GET", "api/status?t=" + Date.now());
    request.timeout = 5000;
    request.onloadend = function () {
      if (id !== generation) return;
      var online = false, data;
      try {
        data = JSON.parse(request.responseText);
        online = request.status === 200 && data.connected === true;
      } catch (error) { if (request.status===200) botEvent("error"); }
      // Let a single stalled request recover without clearing the player.
      if (online) failures = 0;
      else if (++failures === 1 && status.className === "online") {
        clearTimeout(timer);
        timer = setTimeout(check, 500);
        return;
      }
      botEvent("connection",online);
      status.className = online ? "online" : "offline";
      var label = online ? "Laptop connected" : "Disconnected";
      if (status.textContent !== label) status.textContent = label;
      clearTimeout(timer);
      timer = setTimeout(check, 2000);
      laptopVolume.sync(online ? data.volume : null, volumeVersion);
      showMedia(online ? data.media : null);
    };
    request.send();
  }
  check();
})(document.getElementById("status"));

(function (button, root) {
  var enter = root.requestFullscreen || root.webkitRequestFullscreen || root.webkitRequestFullScreen;
  var exit = document.exitFullscreen || document.webkitExitFullscreen || document.webkitCancelFullScreen;
  if (!enter || !exit) return;
  function active() { return document.fullscreenElement || document.webkitFullscreenElement; }
  function update() {
    button.setAttribute("aria-label", active() ? "Exit fullscreen" : "Enter fullscreen");
    button.querySelector("path").setAttribute("d", active() ?
      "M7 2V7H2 M18 7H13V2 M13 18V13H18 M2 13H7V18" :
      "M2 7V2H7 M13 2H18V7 M18 13V18H13 M7 18H2V13");
  }
  button.hidden = false;
  button.onclick = function () {
    var result = active() ? exit.call(document) : enter.call(root);
    if (result && result.catch) result.catch(update);
  };
  document.addEventListener("fullscreenchange", update);
  document.addEventListener("webkitfullscreenchange", update);
})(document.getElementById("expand"), document.documentElement);


(function () {
  function tick() {
    document.getElementById("clock").textContent = new Date().toTimeString().slice(0, 5);
  }
  tick();
  setInterval(tick, 1000);
})();

// Focus timer. Store a deadline so background tabs don't lose time.
(function () {
  function get(id) { return document.getElementById(id); }
  var dial = get("dial"), start = get("startFocus"), other = get("secondary");
  var state = {minutes:25, end:0, paused:0, rest:false}, key = "focus-v1";
  try { state = JSON.parse(localStorage.getItem(key)) || state; } catch (e) {}
  function save() {
    try { localStorage.setItem(key, JSON.stringify(state)); } catch (e) {}
  }
  for (var i=0; i<60; i++) {
    var mark = document.createElementNS("http://www.w3.org/2000/svg","path");
    mark.setAttribute("d", i%15===0 ? "M100 1v9" : i%5===0 ? "M100 2v6" : "M100 3v4");
    mark.setAttribute("stroke",i%5===0 ? "#fff" : "#888");
    mark.setAttribute("stroke-width",i%15===0 ? "2" : "1");
    mark.setAttribute("transform","rotate("+i*6+" 100 100)");
    get("marks").appendChild(mark);
  }
  function text(node, value) { if (node.textContent !== value) node.textContent = value; }
  function render() {
    var now = Date.now();
    if (state.end && now >= state.end) {
      if (!state.rest && now-state.end < 5000) botEvent("focusComplete");
      if (!state.rest && now < state.end + 300000) {
        state.rest = true;
        state.end += 300000;
      } else {
        state.end = 0;
        state.rest = false;
      }
      save();
    }
    var mode=state.end ? (state.rest?"break":"focused") : "";
    if (mode!==render.mode) { render.mode=mode; botEvent("timer",mode); }
    var active = !!(state.end || state.paused);
    var left = state.end ? state.end-now : state.paused || state.minutes*60000;
    var seconds = Math.ceil(left/1000);
    var time = ("0"+Math.floor(seconds/60)).slice(-2)+":"+("0"+seconds%60).slice(-2);
    text(get("remaining"),time);
    text(get("hint"),state.paused ? "Paused" : state.rest ? "Break time" : active ? "Focusing" : "Rotate to set duration");
    text(get("focusLabel"), active ? (state.paused ? "Paused " : state.rest ? "Break " : "Focus ")+time : "Focus mode");
    text(start,state.end ? "Pause" : state.paused ? "Resume" : "Start focus");
    text(other,active ? "Reset" : "5 min break");
    start.className = state.end ? "running" : "";
    document.body.className = get("focusPanel").hidden ? "" : state.rest ? "focus resting" : "focus";
    dial.setAttribute("aria-valuenow",state.minutes);
    dial.setAttribute("aria-disabled",String(active));
    get("knob").firstElementChild.style.webkitTransform = get("knob").firstElementChild.style.transform = "rotate("+(left/60000-25)*6+"deg)";
  }
  function open(show) {
    get("focusPanel").hidden = get("backFocus").hidden = !show;
    get("openFocus").hidden = show;
    render();
    if (show && !state.end) botEvent("curious");
    get(show ? "backFocus" : "openFocus").focus();
  }
  get("openFocus").onclick = function () { open(true); };
  get("backFocus").onclick = function () { open(false); };
  start.onclick = function () {
    render();
    if (state.end) {
      state.paused = Math.max(1,state.end-Date.now());
      state.end = 0;
    } else {
      state.end = Date.now() + (state.paused || state.minutes*60000);
      state.paused = 0;
    }
    save(); render();
  };
  other.onclick = function () {
    state.rest = !(state.end || state.paused);
    state.end = state.rest ? Date.now()+300000 : 0;
    state.paused = 0;
    save(); render();
  };
  function setMinutes(n) {
    if (state.end || state.paused) return;
    state.minutes = Math.max(1,Math.min(60,Math.round(n)));
    save(); render();
  }
  dial.onkeydown = function (e) {
    var delta = {37:-1,38:1,39:1,40:-1}[e.keyCode];
    if (delta) { e.preventDefault(); setMinutes(state.minutes+delta); }
  };
  var last = null, value;
  function angle(e) {
    var p = e.touches ? e.touches[0] : e, r = dial.getBoundingClientRect();
    return Math.atan2(p.clientY-r.top-r.height/2,p.clientX-r.left-r.width/2)*30/Math.PI;
  }
  function begin(e) {
    if (state.end || state.paused) return;
    e.preventDefault(); last = angle(e); value = state.minutes;
  }
  function move(e) {
    if (last === null) return;
    e.preventDefault();
    var a = angle(e);
    value = Math.max(1,Math.min(60,value+((a-last+90)%60)-30));
    last = a; setMinutes(value);
  }
  function end() { last = null; }
  dial.addEventListener("mousedown",begin);
  window.addEventListener("mousemove",move);
  window.addEventListener("mouseup",end);
  dial.addEventListener("touchstart",begin,false);
  dial.addEventListener("touchmove",move,false);
  dial.addEventListener("touchend",end);
  dial.addEventListener("touchcancel",end);
  render(); setInterval(render,500);
})();

// A dedicated long poll leaves playback polling independent.
(function () {
  var banner = document.getElementById("complete"), last = null, hide;
  var key = "companion-last-completion", revision=null;
  function dismiss() { banner.hidden = true; clearTimeout(hide); }
  banner.onclick = dismiss;
  function receive(stamp, recent) {
    if (!stamp || stamp === last) { last = stamp; return; }
    var seen = false;
    try {
      seen = localStorage.getItem(key) === String(stamp);
      localStorage.setItem(key, String(stamp));
    } catch (e) {}
    var fresh = recent;
    last = stamp;
    if (!fresh || seen) return;
    dismiss();
    botEvent("notification");
    botEvent("complete");
    banner.hidden = false;
    hide = setTimeout(dismiss, 18000);
  }
  function listen() {
    var req = new XMLHttpRequest();
    req.open("GET", "api/completion?t="+Date.now());
    if (revision !== null) req.setRequestHeader("X-Last-Completion",String(revision));
    req.timeout = 27000;
    req.onloadend = function () {
      var delay = 3000;
      if (req.status === 200) {
        try {
          var data = JSON.parse(req.responseText), stamp = data.completed;
          if (typeof stamp === "number") {
            botEvent("working",!!data.working);
            if (data.failed && revision!==null && revision!==data.revision) botEvent("failed");
            revision=data.revision;
            receive(stamp, data.recent); delay = 150;
          }
        } catch (e) {}
      }
      setTimeout(listen,delay);
    };
    req.send();
  }
  listen();
})();
