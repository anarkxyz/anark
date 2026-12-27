// The poster, taken apart: wall, letters, emblem, hooded figure. Scrolling walks the camera into the hood.
const FRAG = `precision highp float;
uniform vec2 res, center, par, lamp; uniform float size, zoom, wzoom, time, fade, on, inside;
uniform sampler2D tWall, tEmblem, tFigure, tWord;
vec4 pic(sampler2D t, vec2 uv){ vec2 k = step(vec2(.0015), uv)*step(uv, vec2(.9985)); return texture2D(t, clamp(uv,.0,1.))*k.x*k.y; }
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
void main(){
  vec2 px = vec2(gl_FragCoord.x, res.y-gl_FragCoord.y);
  vec2 focus = vec2(.5,.43);
  vec2 q = px - center;                       // center = where the hood sits on screen
  // wall
  vec2 w = q/wzoom + center;
  vec3 tex = texture2D(tWall, (w + par*10.)/1700.*vec2(1.,2.)*.8).rgb;
  float y = clamp(w.y/res.y,0.,1.);
  vec3 col = mix(vec3(.028,.022,.018), vec3(.30,.155,.085), smoothstep(.25,1.15,y));
  col *= .55 + tex.r*.95; col += vec3(.62,.52,.42)*tex.g*.32;
  // painted letters
  float ink = texture2D(tWord, (w + par*14.)/res).a;
  float worn = smoothstep(.05,.34, tex.r*.9 + texture2D(tWall, w/900.).b*.28 - tex.g*.5 - .12);
  vec3 bone = mix(vec3(.90,.86,.79), vec3(.80,.62,.45), smoothstep(.35,.95,y)) * (.82+tex.r*.32);
  col = mix(col, bone, ink*worn);
  // emblem
  vec2 e = (q + par*20.)/(size*zoom) + focus;
  vec4 em = pic(tEmblem, e);
  float smoke = n(e*3.2+vec2(time*.05,-time*.03))*.6 + n(e*7.+vec2(-time*.07,time*.02))*.4;
  em.rgb *= .80 + .32*smoothstep(.2,.8,smoke);
  col = mix(col, em.rgb, em.a);
  // figure, with its shadow on the emblem and a rim from the lamp
  vec2 f = (q + par*46.)/(size*zoom*(1.+.05*(zoom-1.))) + focus;
  f.y += sin(time*.9)*.0012*smoothstep(1.,.3,f.y);
  float sh = pic(tFigure, f + vec2(.014,-.004)+(lamp-vec2(.5))*.03).a;
  col *= 1. - .45*sh*em.a;
  vec4 fg = pic(tFigure, f);
  vec2 dir = normalize(lamp*res - (center + (f-focus)*size) + 1e-3);
  float rim = clamp(fg.a - pic(tFigure, f + dir*.007).a, 0., 1.);
  vec3 body = fg.rgb + rim*vec3(1.,.52,.22)*1.15;
  col = mix(col, body, fg.a);
  // lamp
  float d = length((px - lamp*res)/min(res.x,res.y));
  col *= .50 + .95*exp(-d*d*2.1);
  col *= 1. - .35*pow(length(px/res-.5)*1.25, 2.);
  // print grain at screen resolution keeps the close-up crisp
  float g = h(floor(px/ (res.x>2200.?2.:1.))) - .5;
  col += g*.055*(.3+dot(col,vec3(.4)));
  col *= on*(1.-fade);
  // inside the hood: a weak lamp drags over the back wall
  vec3 it = texture2D(tWall, px/1500.*vec2(1.,2.)*.75 + vec2(.37,.21)).rgb;
  float r = length((px - lamp*res)/min(res.x,res.y));
  vec3 cave = vec3(.36,.185,.10)*(.18+it.r*it.r*1.5) + vec3(.62,.46,.32)*it.g*.5;
  col += (cave*(.62*exp(-r*r*3.4) + .07) + g*.018)*inside;
  gl_FragColor = vec4(col,1.);
}`;
const VERT = 'attribute vec2 p; void main(){ gl_Position = vec4(p,0.,1.); }';
const load = (src) => new Promise((ok, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = no; i.src = src; });

export async function start(canvas, section) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false });
  if (!gl) throw new Error('no webgl');
  canvas.addEventListener('webglcontextlost', () => document.body.classList.add('flat'));
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [wall, emblem, figure] = await Promise.all(['img/wall.webp', 'img/emblem.webp', 'img/figure.webp'].map(load));
  await document.fonts.load('900 100px Geologica', 'ANRK');

  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'p'); gl.vertexAttribPointer(gl.getAttribLocation(pr, 'p'), 2, gl.FLOAT, false, 0, 0);
  const U = (n) => gl.getUniformLocation(pr, n);
  const u = Object.fromEntries(['res', 'center', 'par', 'lamp', 'size', 'zoom', 'wzoom', 'time', 'fade', 'on', 'inside'].map((n) => [n, U(n)]));

  // Mipmaps need square powers of two in WebGL 1, so pictures are resampled once.
  function texture(unit, img, name, w, hgt, repeat) {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    let src = img;
    if (w) { src = document.createElement('canvas'); src.width = w; src.height = hgt; src.getContext('2d').drawImage(img, 0, 0, w, hgt); }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    const wrap = repeat ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    if (w) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
    else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.uniform1i(U(name), unit);
  }
  texture(0, wall, 'tWall', 2048, 1024, true);
  texture(1, emblem, 'tEmblem', 2048, 2048);
  texture(2, figure, 'tFigure', 2048, 2048);

  let W = 0, H = 0, size = 0, cx = 0, cy = 0, top = 0, run = 1, quality = 1;
  const word = document.createElement('canvas');
  function layout() {
    const dpr = Math.max(.8, Math.min(devicePixelRatio || 1, innerWidth < 800 ? 2 : 1.6) * quality);
    top = section.getBoundingClientRect().top + scrollY; run = section.offsetHeight - innerHeight;
    W = canvas.width = Math.round(canvas.clientWidth * dpr); H = canvas.height = Math.round(canvas.clientHeight * dpr);
    const tall = W / H < 1.05;
    size = tall ? Math.min(W * .98, H * .56) : Math.min(H * .88, W * .52);
    const mid = tall ? H * .47 : H * .51;
    cx = W / 2; cy = mid - size * .07; // the hood sits a little above the emblem's middle
    word.width = W; word.height = H;
    const g = word.getContext('2d');
    g.fillStyle = '#fff'; g.textBaseline = 'alphabetic';
    const font = (px) => { g.font = `900 ${px}px Geologica, sans-serif`; };
    const wide = (s) => g.measureText(s).width;
    font(100);
    // A N (emblem) R K: the emblem is the middle letter.
    if (tall) {
      const px = Math.min(100 * (W * .66) / wide('AN'), (mid - size / 2) * 1.02, H * .17);
      font(px); g.textAlign = 'center';
      g.fillText('AN', W / 2, mid - size / 2 - H * .012); g.fillText('RK', W / 2, mid + size / 2 + px * .75 + H * .012);
    } else {
      const gap = (W - size) / 2, pad = W * .022, px = Math.min(100 * (gap - pad * 1.9) / Math.max(wide('AN'), wide('RK')), H * .46);
      font(px); const base = mid + px * .36;
      g.textAlign = 'right'; g.fillText('AN', gap - pad * .55, base);
      g.textAlign = 'left'; g.fillText('RK', W - gap + pad * .55, base);
    }
    texture(3, word, 'tWord');
    gl.viewport(0, 0, W, H);
  }

  let mx = .5, my = .3, lx = .5, ly = .3, touched = false, first = 0;
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { touched = true; mx = e.clientX / innerWidth; my = e.clientY / innerHeight; } }, { passive: true });
  const ease = (x) => x * x * (3 - 2 * x), clamp = (x) => Math.max(0, Math.min(1, x));
  const tag = section.querySelector('.tag'), cue = section.querySelector('.cue');
  let eased = null, last = 0, inside = null;
  function draw(ms) {
    const t = still ? 0 : ms / 1000;
    if (!first) { first = ms; canvas.classList.add('on'); }
    // A wheel moves in steps; the camera glides between them.
    const aim = clamp((scrollY - top) / run), dt = Math.min(100, ms - last); last = ms;
    eased = still || eased === null ? aim : eased + (aim - eased) * (1 - Math.exp(-dt / 70));
    const s = eased, dive = clamp(s / .55);
    if (!touched && !still) { mx = .5 + Math.sin(t * .35) * .26; my = .34 + Math.cos(t * .27) * .1; }
    lx += (mx - lx) * .05; ly += (my - ly) * .05;
    const z = Math.exp(ease(dive) * Math.log(26)), calm = 1 - ease(clamp(dive * 1.4));
    gl.uniform2f(u.res, W, H);
    gl.uniform2f(u.center, cx, cy + (H / 2 - cy) * ease(clamp(dive * 1.3)));
    const k = (W / Math.max(1, canvas.clientWidth)) * calm;
    gl.uniform2f(u.par, still ? 0 : (lx - .5) * k, still ? 0 : (ly - .5) * k);
    gl.uniform2f(u.lamp, lx, ly);
    gl.uniform1f(u.inside, ease(clamp((s - .46) / .16)));
    gl.uniform1f(u.size, size); gl.uniform1f(u.zoom, z); gl.uniform1f(u.wzoom, 1 + (z - 1) * .55);
    gl.uniform1f(u.time, t); gl.uniform1f(u.fade, ease(clamp((dive - .5) / .38)));
    gl.uniform1f(u.on, 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    tag.style.opacity = cue.style.opacity = clamp(1 - dive * 5).toFixed(3);
    if (inside !== s > .52) section.classList.toggle('in', inside = s > .52);
  }
  // Phones fire resize when the address bar slides away; only a real change of size is worth a new layout.
  let seenW = 0, seenH = 0;
  const fit = () => {
    if (canvas.clientWidth === seenW && canvas.clientHeight === seenH) { run = section.offsetHeight - innerHeight; return; }
    seenW = canvas.clientWidth; seenH = canvas.clientHeight; layout(); draw(performance.now());
  };
  new ResizeObserver(fit).observe(canvas);
  seenW = canvas.clientWidth; seenH = canvas.clientHeight; layout();
  if (still) { draw(1e6); addEventListener('scroll', () => draw(1e6), { passive: true }); return; }
  // Draws only while the scene is on screen. A machine that cannot keep up gets fewer pixels, not fewer frames.
  let raf = 0, before = 0, slow = 0, n = 0;
  function loop(ms) {
    const gap = ms - before; before = ms;
    if (gap < 200 && ++n > 30) { slow += gap > 24 ? 1 : 0; if (n === 90) { if (slow > 40 && quality > .5) { quality -= .25; layout(); } n = slow = 0; } }
    draw(ms); raf = requestAnimationFrame(loop);
  }
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting && !raf) { before = 0; n = slow = 0; raf = requestAnimationFrame(loop); }
    if (!e.isIntersecting && raf) { cancelAnimationFrame(raf); raf = 0; }
  }).observe(section);
}
