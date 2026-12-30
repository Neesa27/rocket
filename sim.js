const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const MU = 3.986e14, R = 6371000;
const SCALE = 250 / R;
const dt = 0.05;

// Engine and masses
const THRUST = 7600000;   // N
const ISP = 300;          // s
const DRY = 25000;        // empty stage 1, kg
const UPPER = 114000;     // stage 2 + payload, kg
let fuel = 400000;        // kg


const GRAVITY_ON = true;  // set to false for the test
const CD = 0.5;       // drag coefficient
const AREA = 10.5;    // frontal area, m^2
let q = 0, maxQ = 0;  // dynamic pressure, Pa


let x = 0, y = R, vx = 0, vy = 0, time = 0;

function step() {
    const r = Math.hypot(x, y);
    const g = GRAVITY_ON ? MU / (r * r) : 0;
    const mass = DRY + UPPER + fuel;

    // Burn fuel, but never more than is left
    const fullBurn = THRUST / (ISP * 9.81) * dt;
    const burn = Math.min(fuel, fullBurn);
    const thrustAccel = (THRUST / mass) * (burn / fullBurn);
    fuel -= burn;
    // Air gets thinner with height
    const rho = 1.225 * Math.exp(-(r - R) / 8500);
    const speed = Math.hypot(vx, vy);
    q = 0.5 * rho * speed * speed;
    maxQ = Math.max(maxQ, q);
    const dragAccel = q * CD * AREA / mass;


    // Thrust points straight up (away from Earth's centre)
    vx += (-g + thrustAccel) * (x / r) * dt;
    vy += (-g + thrustAccel) * (y / r) * dt;
    // Drag points opposite to the velocity
    if (speed > 0) {
        vx -= dragAccel * (vx / speed) * dt;
        vy -= dragAccel * (vy / speed) * dt;
    }
    x += vx * dt;
    y += vy * dt;
    time += dt;
}


function circle(px, py, radius, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    ctx.fill();
}

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    circle(400, 300, R * SCALE, "#2b6cb0");
    circle(400 + x * SCALE, 300 - y * SCALE, 4, "#fff");

    ctx.fillStyle = "#fff";
    ctx.font = "16px monospace";
    ctx.fillText("Time: " + time.toFixed(0) + " s", 10, 20);
    ctx.fillText("Altitude: " + ((Math.hypot(x, y) - R) / 1000).toFixed(1) + " km", 10, 40);
    ctx.fillText("Speed: " + Math.hypot(vx, vy).toFixed(0) + " m/s", 10, 60);
    ctx.fillText("Fuel: " + (fuel / 1000).toFixed(0) + " t", 10, 80);

    ctx.fillText("Q: " + (q / 1000).toFixed(1) + " kPa", 10, 100);
    ctx.fillText("Max Q: " + (maxQ / 1000).toFixed(1) + " kPa", 10, 120);
}

function loop() {
    for (let i = 0; i < 4; i++) {
        if (Math.hypot(x, y) >= R) step();
    }
    draw();
    requestAnimationFrame(loop);
}
loop();

