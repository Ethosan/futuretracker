// Six-second loops. Each layer has its own depth, phase and travel distance.
export const loops = ["Last train", "Event horizon", "Night drive", "First light"];
const tau = Math.PI * 2;

function glow(c,x,y,r,color) {
  const g = c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color);
  g.addColorStop(1,"transparent");
  c.fillStyle = g;
  c.fillRect(x-r,y-r,r*2,r*2);
}

export function motionScene(c, id, t, width) {
  c.save();
  // Keep round objects round on square cards by cropping the scene.
  c.translate((width - 1700) * .66, 0);
  const right = Math.max(1700, width);
  const day = id === 3, eclipse = id === 1;
  let seed = 882;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const sky = c.createLinearGradient(0,0,0,1000);
  sky.addColorStop(0, day ? "#433560" : "#030714");
  sky.addColorStop(.63, day ? "#ffab70" : eclipse ? "#1d1029" : "#19567e");
  sky.addColorStop(1, "#040716");
  c.fillStyle = sky;
  c.fillRect(-100,0,right + 200,1000);
  c.globalCompositeOperation = "lighter";
  for (let i=0;i<350;i++) {
    const size = random() * 2.7;
    c.fillStyle = "rgba(202,224,255," + (.4 + .35 * Math.sin(tau*t+i)) + ")";
    c.fillRect(random()*1700,random()*660,size,size);
  }
  if (eclipse) {
    c.translate(1190,430);
    glow(c,0,0,625,"#ff7233");
    c.rotate(-.25);
    for (let i=0;i<1800;i++) {
      const r = 235 + random() ** 2 * 600;
      const a = random()*tau + t*tau*(r < 420 ? 2 : 1);
      c.strokeStyle = i%4 ? "#ff9d4938" : "#ffe7ce9c";
      c.lineWidth = random()*3;
      c.beginPath();
      c.ellipse(0,0,r,r*.21,0,a,a+.25);
      c.stroke();
    }
    c.globalCompositeOperation = "source-over";
    c.fillStyle = "#050410";
    c.shadowColor = "#fff0bd";
    c.shadowBlur = 30;
    c.beginPath();
    c.arc(0,0,222,0,tau);
    c.fill();
    c.restore();
    return;
  }
  glow(c,1270,400,420,day ? "#ffac5d" : "#6cc6ff");
  c.fillStyle = "#fff5d6";
  c.beginPath();
  c.arc(1270,400,day ? 133 : 64,0,tau);
  c.fill();
  c.globalCompositeOperation = "source-over";
  for (let layer=0;layer<3;layer++) {
    const span = 75 + 25*layer;
    const period = 7 - layer;
    const scroll = id === 2 ? 0 : (t * period * (layer+1)) % period;
    for (let j=0;j<period;j++) {
      const building = 55 + random()*305 + (2-layer)*52;
      const y = 760 - building + layer*65;
      const lights = Array.from({length: 65}, () => random());
      for (let k=-1;k<7;k++) {
        const x = (j + k*period - scroll) * span;
        if (x < -span - 100 || x > right) continue;
        c.fillStyle = ["#34445b","#19263f","#090f20"][layer];
        c.fillRect(x,y,span-3,1000-y);
        c.fillRect(x+10,y-14,span*.4,16);
        c.fillRect(x+15,y-44,2,46);
        c.fillStyle = "#ff5f5c";
        c.fillRect(x+14,y-45,4,4);
        lights.forEach((v,i) => {
          if (v < .58) return;
          c.fillStyle = v>.8 ? "#ffce8eb0" : "#71c6ff87";
          c.fillRect(x+8+i%5*(span-12)/5,y+16+Math.floor(i/5)*21,span*.095,7);
        });
      }
    }
  }
  if (id === 2) {
    c.fillStyle = "#050810";
    c.fillRect(-100,685,right + 200,315);
    for (let i=0;i<14;i++) {
      const depth = ((i/14+t)%1) ** 3;
      for (const side of [-1,1]) {
        const x = 1130 + side * (65+depth*1350), y = 680-depth*550;
        glow(c,x,y,20+depth*245,side>0?"#ff305f":"#44cfff");
        c.fillStyle = "#fff";
        c.fillRect(x,y,2+depth*24,3+depth*10);
        c.fillRect(1130 + side*depth*500,685+depth*330,2+depth*17,depth*56);
      }
    }
  } else {
    c.fillStyle = "#050b16";
    c.fillRect(-100,820,right + 200,15);
    c.fillRect(-100,962,right + 200,38);
    for (let i=0;i<10;i++) c.fillRect(i*210-(t*1680)%210,820,12,150);
    if (!day) {
      c.fillStyle = "#bce8ff77";
      for (let i=0;i<500;i++) {
        const z = 1 + i%3;
        const y = (random()+t*z)%1;
        c.fillRect((random()*1700 - y*180 + 1700)%1700,y*1040-35,1.4,z*11);
      }
    }
  }
  c.restore();
}

export function motionThumb(id) {
  const el = document.createElement("canvas");
  el.width = 240;
  el.height = 180;
  const ctx = el.getContext("2d");
  ctx.scale(.24,.18);
  motionScene(ctx,id,0,1000);
  return el.toDataURL();
}
