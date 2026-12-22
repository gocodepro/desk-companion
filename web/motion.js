// Small, dependency-free spring integrator. All channels share one frame clock.
function SpringBank() {
  this.values = {};
  this.velocities = {};
}
SpringBank.prototype.to = function (key, target, dt, speed, damping) {
  var x = this.values[key], v = this.velocities[key] || 0;
  if (x === undefined || !dt) x = target;
  if (Math.abs(x-target) < .0005 && Math.abs(v)<.005) { x = target; v = 0; }
  else {
    var n = Math.ceil(dt*120), h = dt/n;
    while (n-- > 0) {
      v += ((target-x)*speed*speed - 2*damping*speed*v)*h;
      x += v*h;
    }
  }
  this.values[key] = x;
  this.velocities[key] = v;
  return x;
};

(function () {
  // Right half of each outline, from top centre to bottom centre.
  // Matching cubic segments let every pose interpolate into every other pose.
  var shapes = {
    capsule:[-86,28,-86,50,-64,50,-36, 50,-10,50,10,50,36, 50,64,28,86,0,86],
    happy:[-41,32,-41,60,-23,72,12, 79,31,55,39,48,21, 39,-1,22,-14,0,-14],
    carefree:[-33,33,-33,58,-18,67,10, 73,26,53,35,45,20, 34,0,20,-9,0,-9],
    heart:[-34,30,-77,83,-49,74,-6, 71,11,58,25,43,39, 28,53,10,65,0,72],
    focused:[-20,23,-20,50,-20,60,-20, 60,-4,58,7,51,16, 41,34,22,43,0,43],
    sad:[-20,23,-20,42,-20,49,-20, 50,-3,48,7,43,16, 34,32,18,40,0,40],
    sleepy:[16,22,16,38,5,43,-7, 49,-19,68,-12,63,2, 56,26,32,40,0,40],
    slit:[-6,26,-6,48,-6,51,-6, 59,-6,59,6,51,6, 45,6,22,6,0,6],
    round:[-52,30,-52,52,-31,52,0, 52,11,49,19,45,26, 36,42,19,52,0,52]
  };
  function outline(a) {
    var v = a.map(function (x) { return Math.round(x*10)/10; });
    var d = "M0 "+v[0]+"C"+v.slice(1).join(" ");
    for (var i=16;i>=2;i-=2) d+=" "+(-v[i-1])+" "+v[i];
    return d+" 0 "+v[0]+"Z";
  }
  function node(parent, tag, attrs) {
    var n = document.createElementNS("http://www.w3.org/2000/svg",tag);
    Object.keys(attrs).forEach(function (k) { n.setAttribute(k,attrs[k]); });
    parent.appendChild(n);
    return n;
  }
  function Eye(svg,side) {
    this.side = side;
    this.spring = new SpringBank();
    this.group = node(svg,"g",{});
    this.lid = node(this.group,"path",{});
    this.spark = node(svg,"path",{"class":"spark",d:"M81 -74l17 -14M90 -44h23M83 -14l16 13",transform:"scale("+side+" 1)"});
    this.dot = node(svg,"circle",{"class":"dot",cx:77,cy:-76,r:13});
    this.spiral = node(this.group,"path",{d:"M0 0c12 -12 25 10 7 17C-19 28 -34 -9 -11 -23C17 -42 50 -4 26 23Q4 48 -23 29"});
    this.spiral.style.cssText="fill:none;stroke:black;stroke-width:8;stroke-linecap:round";
  }
  Eye.prototype.draw = function (pose,dt,blink) {
    var s=this.spring, points=shapes[pose.shape] || shapes.capsule;
    function tween(k,x) { return s.to(k,x,dt,23,.86); }
    if (this.shape !== points || this.settling>0) {
      if (this.shape !== points) { this.shape=points; this.settling=.65; }
      var a=points.map(function (v,i) { return s.to("p"+i,v,dt,24,.96); });
      this.lid.setAttribute("d",outline(a));
      this.settling-=dt;
    }
    var x=tween("x",pose.x), y=tween("y",pose.y), angle=tween("r",pose.r);
    var w=tween("w",pose.w), h=tween("h",pose.h)*(1-.94*blink);
    this.group.setAttribute("transform","translate("+x.toFixed(2)+" "+y.toFixed(2)+") rotate("+angle.toFixed(2)+") scale("+w.toFixed(3)+" "+h.toFixed(3)+")");
    this.group.style.opacity=tween("o",pose.opacity).toFixed(2);
    this.spiral.style.opacity=tween("spiral",pose.spiral?1:0).toFixed(2);
    this.spark.style.opacity=tween("spark",pose.spark).toFixed(2);
    this.dot.style.opacity=tween("dot",pose.dot?1:0).toFixed(2);
    var glow=pose.glow || "rgba(255,255,255,.19)";
    if (glow!==this.glow) {
      this.glow=glow;
      this.lid.style.filter="drop-shadow(0 0 8px "+glow+")";
    }
  };
  window.BotFace=function (root) {
    var eyes=[new Eye(root.children[0],-1),new Eye(root.children[1],1)];
    this.render=function (frame,dt) {
      if (root.getAttribute("data-expression")!==frame.name) {
        root.setAttribute("data-expression",frame.name);
        root.setAttribute("aria-label","Companion eyes: "+frame.name);
      }
      eyes[0].draw(frame.eyes[0],dt,frame.blink);
      eyes[1].draw(frame.eyes[1],dt,frame.blink);
    };
  };
})();
