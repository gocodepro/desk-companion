function byId(id) { return document.getElementById(id); }
function label(id, value) {
  if (byId(id).textContent !== value) byId(id).textContent = value;
}
var playback = byId("playback"), session, busy = false, sampled;
function renderButton() {
  var playing = session && session.state === "Playing";
  playback.disabled = busy || !session;
  byId("previous").disabled = busy || !session || !session.previous;
  byId("next").disabled = busy || !session || !session.next;
  playback.setAttribute("aria-label", playing ? "Pause" : "Play");
  playback.querySelector("path").setAttribute("d", playing ?
    "M5 3H10V21H5Z M14 3H19V21H14Z" : "M6 3L21 12 6 21Z");
}

function command() {
  if (busy || !session || this.disabled) return;
  var button = this, action = this.id;
  if (action === "playback") action = session.state === "Playing" ? "pause" : "play";
  busy = true;
  renderButton();
  var request = new XMLHttpRequest();
  request.open("POST", "api/" + action);
  request.setRequestHeader("X-Session", session.token);
  request.timeout = 6000;
  request.onloadend = function () {
    if (request.status !== 204) {
      botEvent("error");
      button.className = "failed";
      setTimeout(function () { button.className = ""; }, 1500);
    }
    busy = false;
    renderButton();
    window.refreshPlayback();
  };
  request.send();
}
playback.onclick = byId("previous").onclick = byId("next").onclick = command;

function stamp(seconds) {
  var n = Math.floor(seconds);
  function pad(v) { return ("0" + v).slice(-2); }
  return (n >= 3600 ? Math.floor(n/3600) + ":" + pad(Math.floor(n/60)%60) :
    Math.floor(n/60)) + ":" + pad(n%60);
}
function progress() {
  if (!session || !session.duration) return;
  var t = session.position + (Date.now() - sampled) / 1000 * session.rate;
  t = Math.max(0, Math.min(session.duration, t));
  label("elapsed", stamp(t));
  byId("fill").style.width = (100*t/session.duration) + "%";
}
setInterval(progress, 500);

function showMedia(items) {
  session = items && items[0];
  botEvent("music",session && session.state==="Playing" ?
    [session.source,session.title,session.artist].join("|") : null);
  botEvent("sound",session && session.mood);
  sampled = Date.now();
  renderButton();
  var panel = byId("media");
  panel.hidden = !session || session.state !== "Playing";
  if (panel.hidden) return;
  panel.className = session.source.toLowerCase();
  label("service", session.source);
  var parts = session.source === "YouTube" ? session.title.split(" - ") : [session.title];
  label("title", parts.shift());
  var detail = parts.join(" - ");
  label("artist", detail + (detail && session.artist ? " \u00b7 " : "") + (session.artist || ""));
  byId("timeline").hidden = !session.duration;
  if (session.duration) {
    label("duration", stamp(session.duration));
    progress();
  }
}
