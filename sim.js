const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const MU = 3.986e14, R = 6371000;
const SCALE = 120 / R;          // zoomed out to fit the orbit
const dt = 0.05;
const CD = 0.5, AREA = 10.5;
const PAYLOAD = 10000;

const STAGES = [
  { dry: 25000, fuel: 400000, thrust: 7600000, isp: 300 },
  { dry: 4000,  fuel: 100000, thrust: 930000,  isp: 345 }
];

let stage = 0, tilt = 0, paused = false;   // tilt: 0 = up, 90 = sideways
let x = 0, y = R, vx = 0, vy = 0, time = 0;
let q = 0, maxQ = 0;
const trail = [];

function totalMass() {
  let m = PAYLOAD;
  for (let i = stage; i < STAGES.length; i++) {
    m += STAGES[i].dry + STAGES[i].fuel;
  }
  return m;
}

function step() {
  const s = STAGES[stage];
  const r = Math.hypot(x, y);
  const g = MU / (r * r);
  const mass = totalMass();

  const fullBurn = s.thrust / (s.isp * 9.81) * dt;
  const burn = Math.min(s.fuel, fullBurn);
  const thrustAccel = (s.thrust / mass) * (burn / fullBurn);
  s.fuel -= burn;

  const rho = 1.225 * Math.exp(-(r - R) / 8500);
  const speed = Math.hypot(vx, vy);
  q = 0.5 * rho * speed * speed;
  maxQ = Math.max(maxQ, q);
  const dragAccel = q * CD * AREA / mass;

  // "Up" direction, then tilt the thrust away from it
  const ux = x / r, uy = y / r;
  const a = tilt * Math.PI / 180;
  const tx = Math.cos(a) * ux + Math.sin(a) * uy;
  const ty = Math.cos(a) * uy - Math.sin(a) * ux;

  let ax = thrustAccel * tx - g * ux;
  let ay = thrustAccel * ty - g * uy;
  if (speed > 0) {
    ax -= dragAccel * vx / speed;
    ay -= dragAccel * vy / speed;
  }
  vx += ax * dt;
  vy += ay * dt;
  x += vx * dt;
  y += vy * dt;
  time += dt;

  // Drop the empty first stage
  if (s.fuel <= 0 && stage < STAGES.length - 1) stage++;
}

document.addEventListener("keydown", (e) => {
  if (e.key === "ArrowRight") tilt = Math.min(tilt + 5, 180);
  if (e.key === "ArrowLeft") tilt = Math.max(tilt - 5, -180);
  if (e.key === " ") paused = !paused;
});

function circle(px, py, radius, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(px, py, radius, 0, Math.PI * 2);
  ctx.fill();
}

function orbit() {
    const r = Math.hypot(x, y);
    const v2 = vx * vx + vy * vy;
    const a = 1 / (2 / r - v2 / MU);    // semi-major axis
    const L = x * vy - y * vx; // angular momentum
    const e = Math.sqrt(Math.max(0, 1 - L * L / (MU * a)));
    const low = (a * (1 - e) - R) / 1000; // km above surface
    const high = (a * (1 + e) - R) / 1000;
    const bound = v2 / 2 - MU / r < 0;    // not fast enough to escape

    let status = "Suborbital";
    if (!bound) status = "ESCAPING EARTH";
    else if (low > 160) status = "ORBIT!";
    if (r < R) status = "CRASHED";

    return { low, high, bound, status };
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  circle(400, 300, R * SCALE, "#2b6cb0");
  for (const p of trail) circle(p.x, p.y, 1, "#888");
  circle(400 + x * SCALE, 300 - y * SCALE, 4, "#fff");

  const r = Math.hypot(x, y);
  const lines = [
    "Time: " + time.toFixed(0) + " s",
    "Altitude: " + ((r - R) / 1000).toFixed(1) + " km",
    "Speed: " + Math.hypot(vx, vy).toFixed(0) + " m/s",
    "Stage: " + (stage + 1),
    "Fuel: " + (STAGES[stage].fuel / 1000).toFixed(0) + " t",
    "Tilt: " + tilt + " deg",
    "Max Q: " + (maxQ / 1000).toFixed(1) + " kPa"
  ];
  ctx.fillStyle = "#fff";
  ctx.font = "16px monospace";
  lines.forEach((text, i) => ctx.fillText(text, 10, 20 + i * 20));

  const o = orbit();
  ctx.fillText("Lowest point: " + o.low.toFixed(0) + " km", 10, 160);
  ctx.fillText("Highest point: " + (o.bound ? o.high.toFixed(0) + " km" : "none"), 10, 180);
  ctx.fillStyle = o.status === "ORBIT!" ? "#4ade80" : "#fbbf24";
  ctx.font = "bold 20px monospace";
  ctx.fillText(o.status, 10, 210);
}

function loop() {
  // Fast-forward once all the fuel is gone
  const engineOff = stage === 1 && STAGES[1].fuel <= 0;
  const steps = engineOff ? 200 : 2;
  for (let i = 0; i < steps; i++) {
    if (!paused && Math.hypot(x, y) >= R) step();
  }
  trail.push({ x: 400 + x * SCALE, y: 300 - y * SCALE });
  if (trail.length > 2000) trail.shift();
  draw();
  requestAnimationFrame(loop);
}
loop();
