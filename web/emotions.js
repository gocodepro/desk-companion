(function () {
  "use strict";
  var defaults = {
    blink:[150,250], glance:[1000,2000], surprised:[1000,2000], curious:[2000,4000],
    happy:[3000,5000], excited:[3000,5000], angry:[2000,3000], love:[3000,5000],
    notification:[3000,5000], celebration:5000, sleepy:300000, sleeping:900000,
    bored:90000, blinkGap:[3000,7000], shy:2500, annoyed:2600, energetic:3500,
    confused:1900, sad:3000, stretch:1200, charging:1800, bounce:1200
  };
  function random(a,b) { return a+Math.random()*(b-a); }
  function duration(range) { return typeof range==="number"?range:random(range[0],range[1]); }
  function Engine(config,now) {
    this.config={};
    var self=this;
    Object.keys(defaults).forEach(function (k) { self.config[k]=config && config[k]!==undefined?config[k]:defaults[k]; });
    this.activity={song:null,working:false,timer:""};
    this.system={online:null,low:false,notice:0,errors:[],successes:[],offlineAt:0};
    this.micro={next:now+random(4500,10000),blinkAt:now+duration(this.config.blinkGap),blinkLength:0};
    this.emotion=null;
    this.lastInput=now;
    this.lastTap=0;
    this.taps=0;
    this.sleeping=false;
    this.tempo=random(1.5,2.1);
  }
  Engine.prototype.react=function (name,rank,now,ms,after) {
    var e=this.emotion;
    if (e && e.until>now && e.rank>rank) return;
    if (e && e.name===name && e.rank>=rank && now-e.start<500) return;
    this.emotion={name:name,rank:rank,start:now,until:now+(ms||duration(this.config[name]||this.config.glance)),
      strength:random(.86,1.12),after:after};
  };
  Engine.prototype.wake=function (now) {
    this.lastInput=now;
    this.micro.next=now+random(6000,14000);
    if (this.sleeping) {
      this.sleeping=false;
      this.micro.wake=now;
      this.micro.blinkAt=now+duration(this.config.blinkGap);
    }
    if (this.emotion && this.emotion.rank===10) this.emotion=null;
  };
  Engine.prototype.event=function (type,value,now) {
    var a=this.activity, s=this.system, c=this.config, self=this;
    if (now===undefined) now=Date.now();
    function reaction(name,rank,ms,after) { self.react(name,rank,now,ms,after); }
    function reward(name) {
      if (recent(s.successes)>=3) { reaction("energetic",60); s.successes=[]; }
      else reaction(name,60);
    }
    function recent(times) {
      times.push(now);
      while (times.length && now-times[0]>8000) times.shift();
      return times.length;
    }
    // Touch feedback never displaces a playing song's expression.
    if (a.song && ["left","right","tap","shy","curious","love","success","trackChanged","favourite"].indexOf(type)>=0) {
      this.wake(now);
      return;
    }
    switch(type) {
      case "sound":
        a.mood=value==="calm" || value==="energetic" ? value : "carefree";
        break;
      case "connection":
        if (s.online===value) return;
        var first=s.online===null;
        s.online=value;
        if (first && value) return;
        this.wake(now);
        if (!value) { s.offlineAt=now; reaction("sad",100,3000); }
        else { if (this.emotion && this.emotion.name==="sad") this.emotion=null; reaction("happy",80); }
        break;
      case "music":
        if (a.song===value) return;
        var changed=!!a.song;
        a.song=value; a.mood="carefree"; this.wake(now);
        if (value && this.emotion && this.emotion.rank===60) this.emotion=null;
        this.tempo=random(1.45,2.1);
        if (a.timer==="focused" || a.working) return;
        if (value && changed && this.emotion && this.emotion.name==="left") this.emotion=null;
        if (value) reaction(changed?"excited":"happy",40);
        else if (this.emotion && this.emotion.rank===40) this.emotion=null;
        break;
      case "timer":
        if (a.timer===value) return;
        a.timer=value; this.wake(now);
        if (this.emotion && this.emotion.rank<=60) this.emotion=null;
        break;
      case "working":
        if (a.working===value) return;
        a.working=value; this.wake(now);
        if (this.emotion && this.emotion.rank===40) this.emotion=null;
        break;
      case "complete": case "focusComplete":
        this.wake(now);
        reaction("happy",80,c.celebration);
        break;
      case "failed":
        this.wake(now); reaction("confused",80,c.confused,"sad"); break;
      case "notification":
        this.wake(now); s.notice=now+duration(c.notification); reaction("surprised",80); break;
      case "low":
        if (s.low===value) return;
        s.low=value;
        if (value) { this.wake(now); reaction("low",100,4000); }
        else if (this.emotion && this.emotion.name==="low") this.emotion=null;
        break;
      case "charging": this.wake(now); reaction("charging",100); break;
      case "error":
        this.wake(now);
        if (recent(s.errors)>=3) { reaction("angry",100); s.errors=[]; }
        else reaction("confused",80);
        break;
      case "success":
        this.wake(now);
        reward("happy");
        break;
      case "tap":
        this.wake(now);
        this.taps=now-this.lastTap<550?this.taps+1:1;
        this.lastTap=now;
        reaction(this.taps>=3?"annoyed":this.taps===2?"love":"curious",60);
        break;
      case "trackChanged": this.wake(now); if (a.timer!=="focused") reward("excited"); break;
      case "favourite": this.wake(now); reward("excited"); break;
      case "left": case "right": case "shy": case "curious": case "love":
        this.wake(now); reaction(type,60); break;
      case "input": this.wake(now); break;
    }
  };
  Engine.prototype.resolve=function (now,reduced) {
    var a=this.activity,s=this.system,m=this.micro,c=this.config,age=now-this.lastInput;
    var base=a.timer==="focused"?"focused":a.working?"thinking":a.timer==="break"?"break":a.song?a.mood:"idle";
    if (base==="idle" && age>=c.sleeping) base="sleeping";
    else if (base==="idle" && age>=c.sleepy) base="sleepy";
    else if (base==="idle" && age>=c.bored) base="bored";
    this.sleeping=base==="sleeping";
    a.state=base==="thinking"?"working":(base==="carefree" || base==="calm" || base==="energetic")?"music":base;
    var e=this.emotion;
    if (e && now>=e.until) {
      if (e.rank>10) m.next=now+random(5000,12000);
      this.emotion=null;
      if (e.after && now<e.until+c.sad) this.react(e.after,e.rank,e.until);
      e=this.emotion;
    }
    var idle=base==="idle" || base==="bored" || base==="break";
    if (!e && idle && s.online && !s.low && now>=m.next && !reduced) {
      var choices=base==="bored"?["roll","stretch","left","right","roll"]:["left","right","up","down","tilt","stretch","bounce"];
      this.react(choices[Math.floor(random(0,choices.length))],10,now);
      m.next=now+random(6500,base==="bored"?12000:19000);
      e=this.emotion;
    }
    var name=base;
    if (s.low && !this.sleeping) name="low";
    if (s.online===null || (s.online===false && !this.sleeping && now-s.offlineAt>=3000 && (now-s.offlineAt-3000)%10000<2700)) name="scanning";
    else if (s.online===false && !this.sleeping) name="sad";
    if (e && (e.rank>=60 || (s.online && !s.low && (e.rank>=40 || idle)))) name=e.name;
    if (reduced && e && e.rank===10) name=base;
    return name;
  };
  Engine.prototype.frame=function (now,reduced) {
    var name=this.resolve(now,reduced),m=this.micro,c=this.config,s=this.system;
    var e=this.emotion, t=reduced?0:now/1000, active=e && e.name===name;
    var elapsed=active?(now-e.start)/1000:0, power=active?e.strength:1;
    var slow=name==="sleepy" || name==="low" || name==="bored";
    if (now>=m.blinkAt) {
      m.blinkStart=now;
      m.blinkLength=duration(c.blink)*(slow?2.6:1);
      m.double=!slow && Math.random()<.14;
      m.blinkAt=now+duration(c.blinkGap);
    }
    var progress=(now-m.blinkStart)/m.blinkLength;
    if (m.double && progress>1.5) progress-=1.5;
    var blink=progress>=0 && progress<=1 && name!=="sleeping" && !reduced?Math.pow(Math.sin(Math.PI*progress),1.4):0;
    var wake=(now-m.wake)/1000;
    var drowsy=Math.max(0,Math.min(1,(now-this.lastInput-c.sleepy)/45000));
    var beat=Math.sin(t*this.tempo*Math.PI), sin=Math.sin;
    function eye(side) {
      var p={x:0,y:0,r:0,w:1,h:1,opacity:1,spark:0,shape:"capsule"};
      var pulse=sin(t*1.86+.35*sin(t*.61)), right=side===1;
      var jump=power*Math.abs(sin(elapsed*5.2))*Math.exp(-elapsed*1.25);
      switch(name) {
        case "left": case "right": p.x=(name==="left"?-1:1)*40*power; p.r=p.x*.08; break;
        case "up": case "down": p.y=name==="up"?-18:18; break;
        case "tilt": p.r=9; p.y=side*8; break;
        case "scanning": p.x=sin(t*3.6)*41; p.h=.83; break;
        case "thinking": p.y=side*-11; p.r=-10; p.h=(right?.92:.74)+.04*pulse; p.opacity=.9+.08*pulse; break;
        case "happy": p.shape="happy"; p.y=-23*jump; p.spark=Math.max(0,1-elapsed/1.6); break;
        case "calm":
          p.h=.8+.035*pulse; p.y=4*pulse; p.r=3*pulse; break;
        case "excited": case "energetic":
          if (!active) {
            p.y=-12*Math.abs(beat); p.h=1.02+.055*beat; p.w=1-.03*beat; p.r=4*beat;
            break;
          }
          p.y=-26*Math.abs(sin(elapsed*(name==="excited"?8:10)))*power*Math.exp(-elapsed*.36);
          p.h=1.03-p.y*.004; p.w=1.09+p.y*.002; p.spark=.7+.23*sin(t*6); break;
        case "curious": p.r=right?9:-12; p.h=right?1.09:.82; p.y=right?-10:7; p.w=right?1.06:.94; break;
        case "surprised": p.w=1.23; p.h=1.12; p.spark=.85; break;
        case "focused": p.shape="focused"; p.r=-side*4; break;
        case "carefree": case "break":
          p.shape="carefree"; p.r=beat*5; p.x=beat*8; p.y=side*beat*5+4*sin(t*3); break;
        case "sad": p.shape="sad"; p.r=side*10; p.opacity=.72; p.y=14; break;
        case "angry": p.shape="focused"; p.r=-side*21; p.glow="rgba(255,55,45,.65)"; break;
        case "confused": p.shape="round"; p.spiral=true; p.r=side*45*sin(t*4); p.h=right?1:.83; break;
        case "love": p.shape="heart"; p.w=p.h=.94+.05*sin(t*4); p.glow="rgba(255,92,166,.76)"; break;
        case "low": case "sleepy":
          p.shape="sleepy"; p.y=9; p.opacity=.85;
          if (name==="sleepy") p.h=1-.48*drowsy;
          if (name==="low") p.glow="rgba(255,67,56,.65)";
          break;
        case "sleeping": p.shape="slit"; p.opacity=.73; p.y=15+3*pulse; break;
        case "annoyed": p.shape="sad"; p.h=.6; p.x=29; p.r=-side*6; break;
        case "bored": p.h=.71; p.y=7; break;
        case "roll": p.x=30*sin(elapsed*4); p.y=-18*sin(elapsed*2); p.h=.8; break;
        case "shy": p.h=.68; p.w=.77; p.x=-25; p.y=16; p.r=-7; break;
        case "stretch": p.h=1.12; p.w=.91; break;
        case "bounce": p.y=-24*jump; break;
        case "charging": p.glow="rgba(255,255,255,.55)"; p.h=1.08; p.y=-14*jump; break;
      }
      if (!reduced) {
        p.h*=1+pulse*(name==="focused"?.004:.016);
        if (wake>=0 && wake<.85) p.h*=1+.14*sin(wake*Math.PI/.85);
      } else { p.y=0; p.spark=0; }
      p.dot=right && now<s.notice;
      return p;
    }
    return {name:name,eyes:[eye(-1),eye(1)],blink:blink};
  };
  window.EmotionEngine=Engine;
})();
