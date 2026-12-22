var laptopVolume = (function () {
  var panel = byId("volume"), range = byId("masterVolume");
  var pending = null, sending = false, timer, dragging = false, muted = false;
  var api = {version:0, sync:sync};
  function paint(value) {
    byId("volumeFill").style.width = value + "%";
    byId("volumeValue").textContent = value;
    range.setAttribute("aria-valuetext",value+"%"+(muted?", muted":""));
    panel.className = muted || !value ? "quiet" : "";
  }
  function sync(data,version) {
    if (version !== api.version || sending || dragging || pending !== null) return;
    panel.hidden = !data;
    if (!data) return;
    muted = data.muted;
    range.value = data.percent;
    paint(data.percent);
  }
  function flush() {
    if (sending || pending === null) return;
    var req = new XMLHttpRequest(), value = pending;
    pending = null;
    sending = true;
    req.open("POST","api/volume");
    req.setRequestHeader("X-Volume",String(value));
    req.timeout = 2400;
    req.onloadend = function () {
      sending = false;
      api.version++;
      if (pending !== null) { flush(); return; }
      if (req.status === 200) {
        sync(JSON.parse(req.responseText),api.version);
      } else {
        byId("volumeValue").textContent = "!";
        window.refreshPlayback();
      }
    };
    req.send();
  }
  range.oninput = function () {
    api.version++;
    pending = Number(range.value);
    paint(pending);
    clearTimeout(timer);
    timer = setTimeout(flush,65);
    if (!sending && Date.now() - (api.last || 0) >= 90) {
      api.last = Date.now();
      flush();
    }
  };
  function stop() { dragging=false; flush(); }
  range.onchange = stop;
  range.addEventListener(window.PointerEvent?"pointerdown":"touchstart",function () { dragging=true; });
  ["pointerup","pointercancel","touchend","touchcancel","blur"].forEach(function (name) {
    window.addEventListener(name,stop);
  });
  return api;
})();
