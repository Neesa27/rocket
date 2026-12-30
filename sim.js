const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const MU = 3.986e14, R = 6371000;
const SCALE = 120 / R;          // zoomed out to fit the orbit
const dt = 0.05;
const CD = 0.5, AREA = 10.5;
let PAYLOAD = 10000;
let launched = false, mapView = false, won = false;
let mission = 0;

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

function read(id) {
  const box = document.getElementById(id);
  return Math.min(Number(box.max), Math.max(Number(box.min), Number(box.value)));
}

document.getElementById("launch").onclick = () => {
  mission = Number(document.getElementById("mission").value);
  const n = Math.round(read("engines"));
  const f1 = read("fuel1") * 1000, f2 = read("fuel2") * 1000;
  STAGES[0] = { fuel: f1, dry: 5000 + 0.03 * f1 + 1000 * n, thrust: 950000 * n, isp: 300 };
  STAGES[1] = { fuel: f2, dry: 1000 + 0.03 * f2, thrust: 930000, isp: 345 };
  if (mission === 2) PAYLOAD = 15000;
  document.getElementById("panel").style.display = "none";
  launched = true;
};

document.addEventListener("keydown", (e) => {
  if (e.key === "c") mapView = !mapView;
  if (e.key === "r") location.reload();
});

function drawWorld() {
  const alt = Math.hypot(x, y) - R;
  const follow = !mapView && alt < 600000;
  const s = follow ? 300 / Math.max(20000, alt * 3) : SCALE;
  const camX = follow ? x : 0, camY = follow ? y : 0;
  const sx = (wx) => 400 + (wx - camX) * s;
  const sy = (wy) => 300 - (wy - camY) * s;

  circle(sx(0), sy(0), R * s, "#2b6cb0");
  for (const p of trail) circle(sx(p.x), sy(p.y), 1, "#888");

  // Rocket points the way it is thrusting
  const up = Math.atan2(x, y);
  ctx.save();
  ctx.translate(sx(x), sy(y));
  ctx.rotate(up + tilt * Math.PI / 180);
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.moveTo(0, -12);
  ctx.lineTo(5, 8);
  ctx.lineTo(-5, 8);
  ctx.fill();
  if (launched && STAGES[stage].fuel > 0) circle(0, 12, 4, "#f97316");
  ctx.restore();
}

function checkMission() {
  const alt = Math.hypot(x, y) - R;
  if (mission === 0 && alt > 100000) won = true;
  if (mission > 0 && orbit().status === "ORBIT!") won = true;
  ctx.fillStyle = "#4ade80";
  ctx.font = "bold 24px monospace";
  if (won) ctx.fillText("MISSION COMPLETE!", 280, 50);
  ctx.font = "14px monospace";
  ctx.fillStyle = "#fff";
  ctx.fillText("Arrows: tilt  Space: pause  C: camera  R: restart", 10, 590);
}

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
  drawWorld();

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

  checkMission();
}

function loop() {
  // Fast-forward once all the fuel is gone
  const engineOff = stage === 1 && STAGES[1].fuel <= 0;
  const steps = engineOff ? 200 : 2;
  for (let i = 0; i < steps; i++) {
    if (launched && !paused && Math.hypot(x, y) >= R) step();
  }
  if (launched && !paused) trail.push({ x: x, y: y });
  if (trail.length > 2000) trail.shift();
  draw();
  requestAnimationFrame(loop);
}
loop();
