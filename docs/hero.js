(() => {
  'use strict';
  const canvas = document.getElementById('orbit-hero');
  const homeContext = canvas?.getContext('2d');
  let ctx = homeContext;
  let overlay;
  if (!ctx) return;

  const tau = Math.PI * 2;
  let tilt = -0.54;
  let cos = Math.cos(tilt), sin = Math.sin(tilt);
  let phase = 0;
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

  // Paint immediately; add the baked surface detail once the small texture is decoded.
  const stars = [];
  let seed = 347;
  function sample() {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let i=0;i<60;i++) {
    const x = (sample()-.5)*480, y = (sample()-.5)*330;
    const fade = Math.max(.22,1-Math.hypot(x/270,y/190)**3);
    stars.push([x,y,.5+sample()*.9,(.20+sample()*.32)*fade]);
  }
  const sphere = new Image();
  sphere.decoding = 'async';
  sphere.fetchPriority = 'low';
  sphere.onload = () => draw();
  sphere.src = 'images/planet.webp';

  function expand() {
    if (overlay) return;
    overlay = document.createElement('canvas');
    overlay.className = 'orbit-drag-layer';
    overlay.setAttribute('aria-hidden', 'true');
    document.body.append(overlay);
    ctx = overlay.getContext('2d');
    canvas.style.opacity = '0';
    draw();
  }

  function collapse() {
    if (!overlay) return;
    overlay.remove();
    overlay = undefined;
    ctx = homeContext;
    canvas.style.opacity = '';
  }

  function draw() {
    let originX = width/2, originY = height/2;
    if (overlay) {
      const rect = canvas.getBoundingClientRect();
      originX += rect.left;
      originY += rect.top;
      const w = Math.round(overlay.clientWidth*dpr), h = Math.round(overlay.clientHeight*dpr);
      if (overlay.width !== w) overlay.width = w;
      if (overlay.height !== h) overlay.height = h;
    }
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,ctx.canvas.width/dpr,ctx.canvas.height/dpr);
    ctx.translate(originX,originY);
    ctx.scale(scale,scale);
    // Fixed positions keep the faint star field anchored while the logo moves.
    ctx.fillStyle = '#d8d1fa';
    for (const [x,y,r,a] of stars) {
      ctx.globalAlpha = a;
      ctx.beginPath(); ctx.arc(x,y,r,0,tau); ctx.fill();
    }
    ctx.globalAlpha = 1;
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
    if (sphere.complete && sphere.naturalWidth) {
      ctx.save();
      ctx.translate(planet.x,planet.y);
      ctx.rotate(.095*Math.sin(phase));
      ctx.drawImage(sphere,-92,-92,184,184);
      ctx.restore();
    } else {
      const light = ctx.createRadialGradient(planet.x-37,planet.y-49,0,planet.x+11,planet.y+10,112);
      light.addColorStop(0,'#eee6ff');
      light.addColorStop(.55,'#aa97df');
      light.addColorStop(1,'#343246');
      ctx.fillStyle = light;
      ctx.beginPath(); ctx.arc(planet.x,planet.y,radius,0,tau); ctx.fill();
    }
    annulus(0,Math.PI,false);
    annulus(0,Math.PI,true);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const density = Math.min(2,devicePixelRatio || 1);
    if (width === rect.width && height === rect.height && dpr === density) return;
    width = rect.width; height = rect.height;
    if (!width || !height) return;
    dpr = density;
    canvas.width = Math.round(width*dpr); canvas.height = Math.round(height*dpr);
    scale = Math.min(width/485,height/335);
    draw();
  }
  new ResizeObserver(resize).observe(canvas);

  // Slow precession only needs a few frames per second. Suspend it while
  // dragging so the ring remains exactly under the pointer.
  let inView = false, ambientTimer;
  function syncAmbient() {
    clearInterval(ambientTimer);
    if (reduced.matches || document.hidden || !inView) return;
    ambientTimer = setInterval(() => {
      if (overlay) return;
      phase = (phase + tau/480) % tau;
      tilt = -.54 + .034*Math.sin(phase);
      cos = Math.cos(tilt);
      sin = Math.sin(tilt);
      draw();
    }, 80);
  }
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    syncAmbient();
  }).observe(canvas);
  reduced.addEventListener('change', syncAmbient);
  document.addEventListener('visibilitychange', syncAmbient);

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
    if (!a && !b && !drag && !keyHeld) collapse();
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
    const onPlanet = Math.hypot(x-planet.x,y-planet.y) <= radius;
    // Trace the same faces as the renderer, skipping the rear half behind the planet.
    ctx.save();
    ctx.resetTransform();
    let onRing = false;
    for (const from of onPlanet ? [0] : [0,Math.PI]) {
      for (const surface of [true,false]) {
        ctx.beginPath();
        trace(from,from+Math.PI,208,0,true);
        trace(from+Math.PI,from,surface ? 169 : 208,surface ? 0 : 5,false);
        ctx.closePath();
        if (ctx.isPointInPath(x,y)) { onRing = true; break; }
      }
      if (onRing) break;
    }
    ctx.restore();
    if (!onRing) return onPlanet ? {part:planet} : null;
    let best = Infinity, tBest = 0;
    for(let i=0;i<96;i++) {
      const t = i*tau/96;
      const [a,b] = point(t,190);
      const d = Math.hypot(x-a,y-b);
      if(d < best) { best=d; tBest=t; }
    }
    return {part:ring,t:tBest};
  }
  function clamp(value,max) { return Math.max(-max, Math.min(max,value)); }
  // A canvas has one CSS touch-action region. Cancel native panning only
  // for gestures that begin on a painted object; the gaps keep native scroll.
  canvas.addEventListener('touchstart', event => {
    if (drag || Array.from(event.changedTouches).some(touch => hit(...position(touch)))) {
      event.preventDefault();
    }
  }, {passive:false});
  canvas.addEventListener('pointerdown', e => {
    if (drag || !e.isPrimary || e.button !== 0) return;
    const [x,y] = position(e), h = hit(x,y);
    if (!h) return;
    startDrag(e,h,x,y);
  });
  function startDrag(e,h,x,y) {
    expand();
    keyHeld=false; keyPart=h.part;
    if (h.part === ring) bend=h.t;
    drag={id:e.pointerId,part:h.part,x:x-h.part.x,y:y-h.part.y,time:e.timeStamp};
    h.part.vx = h.part.vy = 0;
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor='grabbing';
  }
  canvas.addEventListener('pointermove', e => {
    const [x,y]=position(e);
    if (!drag) {
      if (e.pointerType !== 'touch') canvas.style.cursor=hit(x,y) ? 'grab' : '';
      return;
    }
    if (e.pointerId !== drag.id) return;
    const p = drag.part;
    const dx = x-drag.x, dy = y-drag.y;
    const dt = Math.max(0.01,(e.timeStamp-drag.time)/1000);
    p.vx=clamp((dx-p.x)/dt,430); p.vy=clamp((dy-p.y)/dt,430);
    p.x=dx; p.y=dy; drag.time=e.timeStamp;
    draw();
  });
  canvas.addEventListener('wheel', e => { if (drag) e.preventDefault(); }, {passive:false});
  function release(e) {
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
      e.preventDefault(); expand(); keyHeld=true;
      const [x,y]=directions[e.key]; keyPart.x=clamp(keyPart.x+x*19,128); keyPart.y=clamp(keyPart.y+y*19,102);
      keyPart.vx=keyPart.vy=0; draw();
    } else if(e.key==='Escape') { keyHeld=false; wake(); }
  });
  canvas.addEventListener('keyup',e=>{ if(Object.hasOwn(directions,e.key)){ keyHeld=false; wake(); } });
  canvas.addEventListener('blur',()=>{ keyHeld=false; wake(); });
})();
