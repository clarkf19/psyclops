// A made-up person for testing. It draws a face and hands it to the page as the webcam.
// The eyes turn the way real ones would to look at things on this screen: the little monster, the star, a card.
// Settings come from window.pretend, and the test can change them at any time.
(() => {
  const me = (window.pretend = Object.assign({
    here: true,        // false: an empty room
    follows: true,     // false: looks around instead of following the watch
    stares: false,     // true: never blinks, until the test says so
    dozes: false,      // true: stares at the middle in the arcade games
    looksForCard: true, // false: never settles on the secret card
    fickle: false,     // true: settles on a different card each time
    secret: "",        // the card it has in mind, by name
    number: "",        // the four digits it has in mind
    wants: 0,          // the trick it chooses, from the left
    glimpses: [],      // how long it was looking right at the Queen, each time, in ms
    shift: [0, 0, 0],  // how far the head has moved, in mm: right, down, back
    sits: [0, 0],      // how far off its eyes read because it sits differently now, in mm on the screen: right, down
    light: 1,
  }, window.pretend));

  const SCREEN_MM = 345, CAMERA_ABOVE_MM = 8, FOCAL = 880; // a 16-inch laptop and its webcam
  const EYE_GAP = 31.5, IRIS_FROM_CENTRE = 10.5, PURSUIT_MS = 110, CAMERA_DELAY_MS = 60;
  const bell = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());

  // ---------- Where it wants to look, in page pixels ----------

  let targets = () => [];
  addEventListener("load", async () => { const { show } = await import(new URL("stage.js", document.baseURI).href); targets = () => show.targets(); });
  const trail = [];
  let search = null, tried = [], hop = { until: 0, at: null }, slip = [0, 0];

  function middleOf(el) {
    const box = el.getBoundingClientRect();
    return [box.x + box.width / 2, box.y + box.height / 2];
  }

  function wanted(now) {
    const centre = [innerWidth / 2, innerHeight / 2], body = document.body;
    const anywhere = () => {
      if (now > hop.until) hop = { until: now + 250 + 350 * Math.random(), at: [innerWidth * Math.random(), innerHeight * Math.random()] };
      return hop.at;
    };
    if (body?.dataset.scene === "menu") return body.classList.contains("lit") ? middleOf(document.querySelectorAll(".offer")[me.wants]) : anywhere();
    if (body?.dataset.scene !== "show") return centre;
    if (body.classList.contains("playing")) {
      if (body.dataset.game === "stare" || me.dozes) return centre;
      if (now > hop.until) { // looks at whatever is closest to getting them
        const worst = targets().sort((a, b) => b[2] - a[2])[0];
        hop = { until: now + 240 + 160 * Math.random(), at: worst ? [worst[0], worst[1]].map((v) => v + (6 * bell() * innerWidth) / SCREEN_MM) : centre };
      }
      return hop.at;
    }
    if (body.classList.contains("swinging")) {
      if (!me.follows) return anywhere();
      trail.push([now, middleOf(document.getElementById("jewel"))]);
      while (trail.length > 1 && trail[1][0] < now - PURSUIT_MS) trail.shift();
      return trail[0][1];
    }
    const up = [...document.querySelectorAll(".card.up")];
    if (body.classList.contains("hunting")) return up.length < 12 ? centre : hunt(now, up);
    if (body.classList.contains("counting")) return up.length < 10 ? centre : digit(now, up);
    if (up.length < 12) { search = null; return centre; }
    search ??= { found: now + 400 - 1300 * Math.log(1 - Math.random()), other: up.filter((c) => !tried.includes(c))[0] };
    if (!tried.includes(search.other)) tried = [...tried.slice(-10), search.other];
    const secret = me.fickle ? search.other : up.find((c) => c.dataset.name === me.secret);
    if (now > hop.until) {
      const settled = secret && me.looksForCard && now > search.found, glance = Math.random() < 0.06;
      hop = { until: now + 180 + 140 * Math.random(), at: middleOf(settled && !glance ? secret : up[Math.floor(Math.random() * 12)]) };
      if (!settled || glance || !search.settled) slip = [7 * bell(), 7 * bell()]; // nobody looks at the exact middle
      if (settled && !glance) search.settled = true;
      me.settled = Boolean(search.settled); // tells the test they have found it
    }
    const mm = innerWidth / SCREEN_MM;
    return [hop.at[0] + slip[0] * mm, hop.at[1] + slip[1] * mm];
  }

  /** Looks at the digit whose lamp is on, after a moment to react and find it. */
  let lamp = "", arrive = 0;
  function digit(now, up) {
    const beat = document.body.dataset.beat;
    if (beat === undefined) return hop.at || [innerWidth / 2, innerHeight / 2];
    if (beat !== lamp) { lamp = beat; arrive = now + (beat === "0" ? 550 : 400) - 350 * Math.log(1 - Math.random()); }
    if (now > hop.until) {
      const there = now > arrive && Math.random() > 0.05;
      hop = { until: now + 180 + 140 * Math.random(), at: middleOf(there ? up.find((c) => c.dataset.name === me.number[beat]) : up[Math.floor(Math.random() * 10)]) };
      hop.at = hop.at.map((v) => v + (7 * bell() * innerWidth) / SCREEN_MM);
    }
    return now > arrive - 250 || beat === "0" ? hop.at : (hop.at ??= [innerWidth / 2, innerHeight / 2]);
  }

  /** Reads the cards one by one, mostly nearby ones it has not just read, and sometimes jumps across the table. */
  let here = 0, read = [], onHer = 0, before = 0;
  function hunt(now, up) {
    const at = up.map(middleOf);
    if (now > hop.until) {
      read[here] = now;
      const jump = Math.random() < 0.2, pull = at.map((p, i) => (i === here ? 0 : (jump ? 1 : Math.exp(-Math.hypot(p[0] - at[here][0], p[1] - at[here][1]) / (0.18 * innerWidth))) * (now - (read[i] ?? -1e9) < 5000 ? 0.15 : 1)));
      let pick = Math.random() * pull.reduce((a, b) => a + b, 0);
      here = Math.max(0, pull.findIndex((v) => (pick -= v) <= 0));
      hop = { until: now + 200 + 80 * Math.random() - 80 * Math.log(1 - Math.random()), at: at[here].map((v) => v + (5 * bell() * innerWidth) / SCREEN_MM) };
    }
    if (up[here].dataset.name === "Queen of Hearts") onHer += Math.min(100, now - before);
    else if (onHer) { me.glimpses.push(Math.round(onHer)); onHer = 0; }
    before = now;
    return hop.at;
  }

  // ---------- The body ----------

  const canvas = document.createElement("canvas"), g = canvas.getContext("2d");
  canvas.width = 1280;
  canvas.height = 720;
  const grain = document.createElement("canvas");
  grain.width = grain.height = 256;
  {
    const c = grain.getContext("2d"), d = c.createImageData(256, 256);
    for (let i = 0; i < d.data.length; i += 4) { const v = 128 + 110 * bell(); d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 22; }
    c.putImageData(d, 0, 0);
  }

  let gaze = null, blinkAt = 0;
  const film = [];

  function live(now) {
    const s = now / 1000, to = wanted(now);
    gaze = gaze ? gaze.map((v, i) => v + 0.65 * (to[i] - v)) : to;
    if (now > blinkAt + 160) blinkAt = now + (me.stares ? 1e9 : 2500 + 3000 * Math.random());
    if (!me.stares && blinkAt > now + 1e6) blinkAt = now;
    const head = [
      3 * Math.sin(s / 1.8) + 1.5 * Math.sin(s / 0.7) + me.shift[0],
      22 + 2 * Math.sin(s / 1.3) + me.shift[1],
      550 + 6 * Math.sin(s / 2.3) + me.shift[2],
    ];
    const mm = SCREEN_MM / innerWidth;
    film.push({ now, head, at: [gaze[0] * mm - SCREEN_MM / 2 + me.sits[0], gaze[1] * mm + CAMERA_ABOVE_MM + me.sits[1]], shut: now > blinkAt ? 1 : 0, tilt: 0.008 * Math.sin(s / 2.9) });
    while (film.length > 1 && film[1].now < now - CAMERA_DELAY_MS) film.shift();
    draw(film[0]);
  }

  // Drawn in mm around the point between the eyes. The camera sees the person's right on its left.
  function draw({ head, at, shut, tilt }) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    const wall = g.createLinearGradient(0, 0, 1280, 720);
    wall.addColorStop(0, "#8f8a80");
    wall.addColorStop(1, "#5f5c56");
    g.fillStyle = wall;
    g.fillRect(0, 0, 1280, 720);
    g.fillStyle = "#4b4740";
    g.fillRect(930, 60, 220, 430);
    if (me.here) {
      const zoom = FOCAL / head[2];
      g.translate(640 - head[0] * zoom, 360 + head[1] * zoom);
      g.rotate(tilt);
      g.scale(zoom, zoom);
      body();
      for (const side of [-1, 1]) {
        // side -1 is the person's right eye, on the left of the picture
        const eye = [-side * EYE_GAP + head[0], head[1]], away = [at[0] - eye[0], at[1] - eye[1]], far = Math.hypot(away[0], away[1], head[2]);
        drawEye(side, (-IRIS_FROM_CENTRE * away[0]) / far, (IRIS_FROM_CENTRE * away[1]) / far, shut);
      }
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 0.5;
    g.drawImage(canvas, 0.8, 0.8); // webcams are a little soft
    g.globalAlpha = 1;
    if (me.light < 1) { g.fillStyle = `rgb(0 0 0 / ${1 - me.light})`; g.fillRect(0, 0, 1280, 720); }
    const dx = -256 * Math.random(), dy = -256 * Math.random();
    for (let x = dx; x < 1280; x += 256) for (let y = dy; y < 720; y += 256) g.drawImage(grain, x, y);
  }

  const oval = (x, y, rx, ry, fill, turn = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, turn, 0, 7); g.fillStyle = fill; g.fill(); };
  function shade(x, y, r, from, to) {
    const c = g.createRadialGradient(x, y, 0, x, y, r);
    c.addColorStop(0, from);
    c.addColorStop(1, to);
    return c;
  }

  function body() {
    g.fillStyle = "#2c4a5c"; // shirt
    g.beginPath(); g.moveTo(-190, 330); g.bezierCurveTo(-185, 185, -90, 172, -42, 156); g.lineTo(42, 156); g.bezierCurveTo(90, 172, 185, 185, 190, 330); g.fill();
    g.fillStyle = "#a9714f"; // neck
    g.beginPath(); g.moveTo(-44, 70); g.lineTo(-42, 160); g.quadraticCurveTo(0, 190, 42, 160); g.lineTo(44, 70); g.fill();
    oval(0, -28, 84, 92, "#1f1814"); // hair
    for (const s of [-1, 1]) { oval(s * 78, 16, 10, 22, "#b57a57"); oval(s * 78, 16, 5, 14, "#94603f"); }
    g.beginPath(); // face
    g.moveTo(-72, -40);
    g.bezierCurveTo(-78, 20, -70, 66, -42, 96); g.bezierCurveTo(-22, 116, 22, 116, 42, 96); g.bezierCurveTo(70, 66, 78, 20, 72, -40); g.bezierCurveTo(60, -84, -60, -84, -72, -40);
    const skin = g.createRadialGradient(-10, 0, 20, 0, 20, 120);
    skin.addColorStop(0, "#dba27c"); skin.addColorStop(0.6, "#c98d68"); skin.addColorStop(1, "#9b6545");
    g.fillStyle = skin; g.fill();
    g.fillStyle = "#1f1814"; // fringe
    g.beginPath(); g.moveTo(-76, -30); g.bezierCurveTo(-70, -72, -20, -62, 6, -66); g.bezierCurveTo(40, -70, 66, -60, 76, -28); g.bezierCurveTo(78, -100, -78, -100, -76, -30); g.fill();
    for (const s of [-1, 1]) {
      oval(s * 40, 42, 22, 16, shade(s * 40, 42, 22, "rgb(200 110 85 / .35)", "rgb(200 110 85 / 0)"));
      oval(s * EYE_GAP, -3, 25, 15, shade(s * EYE_GAP, -3, 25, "rgb(110 62 40 / .5)", "rgb(110 62 40 / 0)")); // eye socket
      g.fillStyle = "#2a1d16"; // eyebrow
      g.beginPath(); g.moveTo(s * 13, -17); g.quadraticCurveTo(s * 32, -28, s * 53, -17); g.quadraticCurveTo(s * 32, -22, s * 13, -12); g.fill();
      oval(s * 9, 24, 5, 24, shade(s * 11, 24, 22, "rgb(120 70 45 / .35)", "rgb(120 70 45 / 0)")); // sides of the nose
      oval(s * 13, 45, 6, 5, "rgb(140 82 55 / .55)");
      oval(s * 7, 49, 4, 2.2, "#4c2a1b", s * 0.25);
    }
    oval(0, 40, 9, 9, shade(-2, 37, 10, "rgb(255 220 190 / .6)", "rgb(255 220 190 / 0)"));
    oval(0, 10, 4, 28, shade(0, 10, 26, "rgb(255 220 190 / .4)", "rgb(255 220 190 / 0)"));
    g.fillStyle = "#a2503f"; // lips
    g.beginPath(); g.moveTo(-26, 73); g.bezierCurveTo(-14, 65, -5, 64, 0, 67); g.bezierCurveTo(5, 64, 14, 65, 26, 73); g.quadraticCurveTo(0, 77, -26, 73); g.fill();
    g.fillStyle = "#b9604d";
    g.beginPath(); g.moveTo(-26, 73); g.quadraticCurveTo(0, 77, 26, 73); g.bezierCurveTo(14, 87, -14, 87, -26, 73); g.fill();
    g.strokeStyle = "#5e2a20"; g.lineWidth = 1; g.beginPath(); g.moveTo(-26, 73); g.quadraticCurveTo(0, 77, 26, 73); g.stroke();
    oval(0, 93, 14, 4, "rgb(120 70 45 / .25)");
  }

  function drawEye(side, dx, dy, shut) {
    const top = shut ? 3.6 : -7.4 + 0.65 * dy, bottom = 5 + 0.25 * dy; // the lids follow the eye up and down
    g.save();
    g.translate(side * EYE_GAP, 0);
    g.beginPath();
    g.moveTo(-15, 1); g.bezierCurveTo(-8, top * 1.25, 8, top * 1.25, 15, 1); g.bezierCurveTo(8, bottom * 1.25, -8, bottom * 1.25, -15, 1);
    g.save();
    g.clip();
    g.fillStyle = shade(0, 0, 17, "#efe9e2", "#bdb0a6");
    g.fillRect(-16, -14, 32, 28);
    oval(dx, dy, 5.9, 5.9, "#2b1a12");
    oval(dx, dy, 5, 5, shade(dx, dy, 5, "#5b3620", "#3d2415"));
    oval(dx, dy, 2.1, 2.1, "#0a0605");
    oval(dx * 0.4 - 1.4, dy * 0.4 - 2, 0.9, 0.9, "#ffffff");
    g.fillStyle = "rgb(40 20 12 / .35)"; // shadow under the top lid
    g.beginPath(); g.moveTo(-15, 1); g.bezierCurveTo(-8, top * 1.25, 8, top * 1.25, 15, 1); g.bezierCurveTo(8, top * 1.25 + 3, -8, top * 1.25 + 3, -15, 1); g.fill();
    g.restore();
    g.strokeStyle = "#20130d"; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(-15, 1); g.bezierCurveTo(-8, top * 1.25, 8, top * 1.25, 15, 1); g.stroke();
    g.strokeStyle = "rgb(90 50 34 / .8)"; g.lineWidth = 0.6;
    g.beginPath(); g.moveTo(-15, 1); g.bezierCurveTo(-8, bottom * 1.25, 8, bottom * 1.25, 15, 1); g.stroke();
    g.beginPath(); g.moveTo(-15, -3); g.bezierCurveTo(-8, top * 1.25 - 5, 8, top * 1.25 - 5, 15, -3); g.stroke();
    g.restore();
  }

  // ---------- The camera ----------

  let timer = 0;
  navigator.mediaDevices.getUserMedia = async () => {
    if (me.blocked) throw new DOMException("Permission denied", "NotAllowedError");
    clearInterval(timer);
    timer = setInterval(() => live(performance.now()), 1000 / 30);
    live(performance.now());
    return canvas.captureStream(30);
  };
})();
