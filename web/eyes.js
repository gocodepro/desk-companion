(function () {
  "use strict";
  var root=document.getElementById("face"), face=new BotFace(root);
  var engine=new EmotionEngine(window.companionTimings,Date.now());
  var reduced=window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
  var requestFrame = window.requestAnimationFrame || window.webkitRequestAnimationFrame ||
    function (fn) { return setTimeout(fn,16); };
  var cancelFrame = window.cancelAnimationFrame || window.webkitCancelAnimationFrame || clearTimeout;
  var compact = /Android [234]\./.test(navigator.userAgent);
  var previous=0, raf=0, delay=0;
  var intro=document.getElementById("intro"), lines=document.getElementById("greeting").children;
  var started=0, skipAt=0, origin;
  function transform(el,value) {
    el.style.webkitTransform=el.style.transform=value;
  }
  function measure() {
    if (!intro) return;
    transform(root,"none");
    var rect=root.getBoundingClientRect(), eye=root.children[0].getBoundingClientRect();
    var unit=Math.min(innerWidth,innerHeight);
    origin={x:innerWidth/2-rect.left-rect.width/2,
      y:innerHeight/2-unit*.04-rect.top-rect.height/2,
      scale:unit*.19/Math.max(1,eye.height)};
  }
  function closeIntro() {
    root.classList.remove("waking");
    transform(root,"");
    intro.parentNode.removeChild(intro);
    intro=null;
    window.removeEventListener("resize",measure);
  }
  function ease(x) {
    x=Math.max(0,Math.min(1,x));
    return x*x*(3-2*x);
  }
  function greeting(now,live) {
    if (!started) started=now;
    var t=now-started;
    var exit=skipAt?ease((now-skipAt)/240):ease((t-3500)/700);
    // Hold off random blinks until the eyes have settled into the player.
    live.blink=0;
    if (exit>=1) {
      engine.micro.blinkStart=undefined;
      engine.micro.blinkAt=now+1500+Math.random()*2000;
      closeIntro();
      return live;
    }
    var fade=skipAt?exit:ease((t-3700)/500);
    intro.style.opacity=1-fade;
    var wake=ease(t/710), nod=ease((t-730)/270)-ease((t-1080)/400);
    var bounce=Math.sin(Math.PI*ease((t-2700)/650));
    var zoom=origin.scale+(1-origin.scale)*exit;
    transform(root,"translate("+origin.x*(1-exit)+"px,"+origin.y*(1-exit)+"px) scale("+zoom+")");
    for (var i=0;i<2;i++) {
      var reveal=ease((t-1230-i*630)/520);
      lines[i].style.opacity=reveal*(1-ease((t-3300)/440));
      transform(lines[i],"translateY("+((1-reveal)*10)+"px)");
    }
    if (skipAt || t>=3500) return live;
    var smile=t>=2700;
    function pose(right) {
      return {shape:smile?"happy":"capsule",x:0,y:8*(1-wake)-8*nod-14*bounce,
        r:right?-11*nod:0,w:.76+.06*wake,h:.83+.17*wake+.04*nod,
        opacity:.08+.92*wake,spark:right?nod:0};
    }
    return {name:"hello",eyes:[pose(false),pose(true)],blink:0};
  }
  if (intro) {
    if (reduced && reduced.matches) closeIntro();
    else {
      root.classList.add("waking");
      measure();
      window.addEventListener("resize",measure);
      intro.onclick=function () { if (!skipAt) skipAt=Date.now(); };
    }
  }
  function draw() {
    raf=0;
    if (document.hidden) return;
    var now=Date.now(), quiet=reduced && reduced.matches;
    var frame=engine.frame(now,quiet);
    var dt=previous && !quiet?Math.min(.1,Math.max(.001,(now-previous)/1000)):0;
    if (intro) frame=greeting(now,frame);
    face.render(frame,dt);
    previous=now;
    if (intro) { raf=requestFrame.call(window,draw); return; }
    var interval=quiet?400:frame.name==="sleeping"?120:compact?48:30;
    delay=setTimeout(schedule,interval-8);
  }
  function schedule() {
    clearTimeout(delay);
    if (!raf && !document.hidden) raf=requestFrame.call(window,draw);
  }
  function emit(type,value) {
    engine.event(type,value);
    schedule();
  }
  window.botEvent=emit;
  document.addEventListener("visibilitychange",function () {
    if (document.hidden) {
      clearTimeout(delay); cancelFrame.call(window,raf); raf=0; previous=0;
    } else schedule();
  });
  var press=null;
  function cancel() { press=null; }
  function down(event) {
    var p=event.touches?event.touches[0]:event;
    emit("input");
    if (root.contains(event.target)) {
      press={x:p.clientX,y:p.clientY,time:Date.now()};
    } else if (event.target.closest && event.target.closest("#openFocus,#expand,#dial,#next,#startFocus,#secondary")) {
      emit("right");
    } else if (event.target.closest && event.target.closest("#previous,#musicEdge,#backFocus")) emit("left");
  }
  function up(event) {
    if (!press) return;
    var p=event.changedTouches?event.changedTouches[0]:event;
    if (Math.abs(p.clientX-press.x)+Math.abs(p.clientY-press.y)<22) {
      emit(Date.now()-press.time>=600?"shy":"tap");
    }
    cancel();
  }
  var input=window.PointerEvent?"pointer":("ontouchstart" in window?"touch":"mouse");
  document.addEventListener(input+(input==="touch"?"start":"down"),down,true);
  document.addEventListener(input+(input==="touch"?"end":"up"),up,true);
  document.addEventListener(input+"cancel",cancel,true);
  window.addEventListener("blur",cancel);
  document.addEventListener("keydown",function () { emit("input"); });
  window.addEventListener("online",function () { window.refreshPlayback(); });
  window.addEventListener("offline",function () { emit("connection",false); });
  root.oncontextmenu=function (e) { e.preventDefault(); };
  if (navigator.getBattery) {
    navigator.getBattery().then(function (b) {
      var charging=b.charging;
      function update() {
        emit("low",!b.charging && b.level<.15);
        if (!charging && b.charging) emit("charging");
        charging=b.charging;
      }
      b.addEventListener("chargingchange",update);
      b.addEventListener("levelchange",update);
      update();
    }).catch(function () {});
  }
  schedule();
})();
