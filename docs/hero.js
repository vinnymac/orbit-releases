(() => {
  'use strict';
  const canvas = document.getElementById('orbit-hero');
  const ctx = canvas?.getContext('2d');
  if (!ctx) return;

  const tau = Math.PI * 2;
  const tilt = -0.54;
  const cos = Math.cos(tilt);
  const sin = Math.sin(tilt);
  const radius = 86;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const makeSpring = () => ({ x: 0, y: 0, vx: 0, vy: 0 });
  const ring = makeSpring();
  const planet = makeSpring();
  let bend = 0, drag = null, keyPart = planet, keyHeld = false;
  let scale = 1, width = 1, height = 1, dpr = 1, frame = 0, last = 0;

  function point(t, outer, lower = 0) {
    const x = outer * Math.cos(t), y = outer * 0.355 * Math.sin(t);
    const weight = Math.exp(-2.6 * (1 - Math.cos(t - bend)));
    return [cos * x - sin * y + ring.x * weight, sin * x + cos * y + ring.y * weight + lower];
  }

  function trace(from, to, outer, lower, move) {
    for (let i = 0; i <= 100; i++) {
      const p = point(from + (to - from) * i / 100, outer, lower);
      if (!i && move) ctx.moveTo(...p);
      else ctx.lineTo(...p);
    }
  }

  function annulus(from, to, surface) {
    const gradient = ctx.createLinearGradient(-170, 90, 170, -110);
    if (surface) {
      for (const [at, color] of [[0,'#8777c4'],[0.16,'#d0c0ff'],[0.33,'#8d80cf'],[0.59,'#9888e1'],[0.78,'#ded7ff'],[1,'#aaa8ee']]) gradient.addColorStop(at,color);
    } else {
      gradient.addColorStop(0,'#514378'); gradient.addColorStop(0.55,'#63548b'); gradient.addColorStop(1,'#a79ad3');
    }
    ctx.beginPath();
    trace(from,to,208,0,true);
    trace(to,from,surface ? 169 : 208,surface ? 0 : 5,false);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();
    if (!surface) return;
    // Fine concentric grooves follow the bends of the top face.
    for (const [r, color] of [[169,'#eddeff'],[174,'#8373b2'],[180,'#c4b5f4'],[187,'#9b89ca'],[196,'#c0afe6'],[204,'#a89ad5'],[208,'#f0dcff']]) {
      ctx.beginPath(); trace(from,to,r,0,true);
      ctx.strokeStyle = color; ctx.lineWidth = r === 208 ? 1.4 : 0.8; ctx.stroke();
    }
  }

  // Bake the globe's fine surface texture once. The canvas only repaints on interaction.
  const sphere = document.createElement('canvas');
  sphere.width = sphere.height = 460;
  const globe = sphere.getContext('2d');
  globe.scale(2.5,2.5);
  globe.translate(92,92);
  globe.beginPath(); globe.arc(0,0,radius,0,tau); globe.clip();
  const light = globe.createRadialGradient(-37,-49,0,11,10,112);
  for (const [at,color] of [[0,'#eee6ff'],[0.29,'#cfc0fd'],[0.54,'#aa97df'],[0.72,'#8272b8'],[0.91,'#4c436d'],[1,'#343246']]) light.addColorStop(at,color);
  globe.fillStyle = light; globe.fillRect(-92,-92,184,184);
  let seed = 3092;
  function noise() { seed = (Math.imul(seed,1664525) + 1013904223) >>> 0; return seed / 4294967296; }
  globe.rotate(-0.42);
  for (let row = -105; row < 108; row += 0.8) {
    globe.beginPath();
    const strength = Math.sin(row * 0.11 + Math.sin(row * 0.045)) * 0.5 + 0.5;
    for (let x = -98; x <= 98; x += 2) {
      const y = row + Math.sin(x / 49 + row / 37) * 4 + x * x / 680;
      if (x === -98) globe.moveTo(x,y); else globe.lineTo(x,y);
    }
    globe.strokeStyle = 'rgba(250,235,255,' + (0.015 + 0.12 * strength * noise()) + ')';
    globe.lineWidth = 0.7 + noise(); globe.stroke();
  }
  for (let i = 0; i < 27000; i++) {
    const v = noise();
    globe.fillStyle = v < 0.5 ? 'rgba(255,250,255,.16)' : 'rgba(34,28,51,.14)';
    globe.fillRect(noise()*180-90,noise()*180-90,0.42,0.48);
  }

  function draw() {
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,width,height);
    ctx.translate(width/2,height/2);
    ctx.scale(scale,scale);
    // Sparse registration marks keep the silhouette readable against the page.
    ctx.strokeStyle = 'rgba(169,155,218,.27)'; ctx.lineWidth = 0.85;
    for (const [x,y,s] of [[-191,-76,3.5],[180,77,2.7],[-101,-139,2],[86,131,2.8],[212,-43,1.6],[-182,104,1.5]]) {
      ctx.beginPath(); ctx.moveTo(x-s,y); ctx.lineTo(x+s,y); ctx.moveTo(x,y-s); ctx.lineTo(x,y+s); ctx.stroke();
    }
    ctx.save();
    ctx.rotate(tilt);
    ctx.strokeStyle = 'rgba(170,157,208,.19)';
    ctx.setLineDash([2,7]);
    ctx.beginPath(); ctx.ellipse(0,0,244,99,0,0,tau); ctx.stroke();
    ctx.restore();
    annulus(Math.PI,tau,false);
    annulus(Math.PI,tau,true);
    ctx.drawImage(sphere,planet.x-92,planet.y-92,184,184);
    annulus(0,Math.PI,false);
    annulus(0,Math.PI,true);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = rect.width; height = rect.height;
    if (!width || !height) return;
    dpr = Math.min(2,devicePixelRatio || 1);
    canvas.width = Math.round(width*dpr); canvas.height = Math.round(height*dpr);
    scale = Math.min(width/485,height/335);
    draw();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  function spring(part,dt) {
    if (drag?.part === part || (keyHeld && part === keyPart)) return false;
    if (reduced.matches || Math.max(Math.abs(part.x),Math.abs(part.y),Math.abs(part.vx),Math.abs(part.vy)) < 0.035) {
      Object.assign(part,makeSpring());
      return false;
    }
    const stiffness = part === planet ? 145 : 205;
    const damping = part === planet ? 12 : 15;
    for (const [p,v] of [['x','vx'],['y','vy']]) {
      part[v] += (-stiffness*part[p] - damping*part[v])*dt;
      part[p] += part[v]*dt;
    }
    return true;
  }
  function animate(now) {
    frame = 0;
    const dt = Math.min(0.032,(now-last)/1000 || 1/60);
    last = now;
    const a = spring(ring,dt), b = spring(planet,dt);
    draw();
    if (a || b) frame = requestAnimationFrame(animate);
  }
  function wake() {
    if (!frame) { last = performance.now(); frame = requestAnimationFrame(animate); }
  }
  function position(event) {
    const rect = canvas.getBoundingClientRect();
    return [(event.clientX-rect.left-width/2)/scale,(event.clientY-rect.top-height/2)/scale];
  }
  function hit(x,y) {
    let best = Infinity, tBest = 0;
    for(let i=0;i<96;i++) {
      const t = i*tau/96;
      const [a,b] = point(t,190);
      const d = Math.hypot(x-a,y-b);
      if(d < best) { best=d; tBest=t; }
    }
    const onPlanet = Math.hypot(x-planet.x,y-planet.y) <= radius+3;
    if(best < 24 && (Math.sin(tBest)>0 || !onPlanet)) return {part:ring,t:tBest};
    if(onPlanet) return {part:planet};
    return null;
  }
  function clamp(value,max) { return Math.max(-max, Math.min(max,value)); }
  let pendingTouch;
  canvas.addEventListener('pointerdown', e => {
    if (drag || !e.isPrimary || e.button !== 0) return;
    const [x,y] = position(e), h = hit(x,y);
    if (!h) return;
    if (e.pointerType === 'touch') {
      pendingTouch = { id: e.pointerId, h, x, y, clientX: e.clientX, clientY: e.clientY };
      return;
    }
    startDrag(e,h,x,y);
  });
  function startDrag(e,h,x,y) {
    keyHeld=false; keyPart=h.part;
    if (h.part === ring) bend=h.t;
    drag={id:e.pointerId,part:h.part,x:x-h.part.x,y:y-h.part.y,time:e.timeStamp};
    h.part.vx = h.part.vy = 0;
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor='grabbing';
  }
  canvas.addEventListener('pointermove', e => {
    if (pendingTouch?.id === e.pointerId) {
      const touch = pendingTouch;
      const horizontal = Math.abs(e.clientX - touch.clientX);
      const vertical = Math.abs(e.clientY - touch.clientY);
      if (Math.max(horizontal, vertical) < 8) return;
      pendingTouch = null;
      if (vertical >= horizontal) return;
      startDrag(e,touch.h,touch.x,touch.y);
    }
    const [x,y]=position(e);
    if (!drag) {
      if (e.pointerType !== 'touch') canvas.style.cursor=hit(x,y) ? 'grab' : '';
      return;
    }
    if (e.pointerId !== drag.id) return;
    const p = drag.part;
    const dx = clamp(x-drag.x,width/scale*0.45), dy = clamp(y-drag.y,height/scale*0.45);
    const dt = Math.max(0.01,(e.timeStamp-drag.time)/1000);
    p.vx=clamp((dx-p.x)/dt,430); p.vy=clamp((dy-p.y)/dt,430);
    p.x=dx; p.y=dy; drag.time=e.timeStamp;
    draw();
  });
  function release(e) {
    if (pendingTouch?.id === e.pointerId) pendingTouch = null;
    if (!drag || drag.id !== e.pointerId) return;
    if (e.timeStamp-drag.time>80) drag.part.vx=drag.part.vy=0;
    drag=null;
    canvas.style.cursor='';
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    wake();
  }
  for(const event of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(event,release);
  const directions = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
  canvas.addEventListener('keydown',e=>{
    if(drag || e.altKey || e.ctrlKey || e.metaKey) return;
    if(e.key===' ') {
      e.preventDefault();
      if (!e.repeat) { keyHeld=false; keyPart=keyPart===planet?ring:planet; wake(); }
    } else if (Object.hasOwn(directions,e.key)) {
      e.preventDefault(); keyHeld=true;
      const [x,y]=directions[e.key]; keyPart.x=clamp(keyPart.x+x*19,128); keyPart.y=clamp(keyPart.y+y*19,102);
      keyPart.vx=keyPart.vy=0; draw();
    } else if(e.key==='Escape') { keyHeld=false; wake(); }
  });
  canvas.addEventListener('keyup',e=>{ if(Object.hasOwn(directions,e.key)){ keyHeld=false; wake(); } });
  canvas.addEventListener('blur',()=>{ keyHeld=false; wake(); });
})();
