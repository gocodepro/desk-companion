const assert = require("assert");
global.window = global;
require("./web/emotions.js");
const bot = new EmotionEngine({},1000);
function event(type, value, t) { bot.event(type,value,t); }
function check(t,name) {
  const frame=bot.frame(t,false);
  assert.strictEqual(frame.name,name,"Expected "+name+", got "+frame.name);
  for(const eye of frame.eyes) {
    for(const k of ["x","y","w","h","opacity","r"]) assert(Number.isFinite(eye[k]));
  }
}
check(1000,"scanning");
event("connection",true,1100);
check(1100,"idle");
event("music","a",1200);
check(1500,"happy");
check(6500,"carefree");
event("sound","calm",6501);
for (const action of ["tap","tap","tap","shy","left","right","curious","success"]) {
  event(action,null,6510);
  check(6510,"calm");
}
event("sound","energetic",6550);
check(6550,"energetic");
event("music","b",6600);
check(6700,"excited");
event("complete",null,7000);
event("music",null,7800);
event("tap",null,7900);
check(11999,"happy");
check(12001,"idle");
event("timer","focused",13000);
event("music","c",13100);
check(14000,"focused");
event("working",true,14100);
event("timer","",15000);
check(15000,"thinking");
event("working",false,16000);
event("failed",null,16000);
check(16500,"confused");
check(18100,"sad");
check(21500,"carefree");
event("input",null,21900);
event("music",null,22000);
event("connection",false,22100);
check(22400,"sad");
check(25200,"scanning");
event("connection",true,26000);
check(26000,"happy");
check(326000,"sleepy");
check(926000,"sleeping");
event("tap",null,926100);
check(926110,"curious");
event("tap",null,926300);
check(926310,"love");
event("tap",null,926500);
check(926520,"annoyed");
for(let i=0;i<3;i++)event("error",null,927000+i*200);
check(927500,"angry");
event("low",true,930000);
check(930200,"low");
event("low",false,931000);
event("charging",null,931000);
check(931000,"charging");
console.log("Emotion state tests passed");
