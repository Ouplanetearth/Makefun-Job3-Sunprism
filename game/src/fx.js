// Sparks, dust and floating words. Everything here is a few dozen particles in world space so it
// sorts naturally with the isometric camera and needs no assets: mining throws spinning voxel
// fragments, placing a light piece snaps a ring of gold, and a relic waking bursts into embers.

/** A face of a hex colour, darkened by `f`. */
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * f));
  const b = Math.min(255, Math.round((n & 255) * f));
  return `rgb(${r},${g},${b})`;
}

export function createFx() {
  const particles = [];
  const texts = [];

  function spawn(x, y, z, color, { speed = 2, life = 0.7, size = 3, gravity = 9, up = 1.4, voxel = false } = {}) {
    const angle = Math.random() * Math.PI * 2;
    const reach = Math.random() * speed;
    particles.push({
      x, y, z,
      vx: Math.cos(angle) * reach,
      vz: Math.sin(angle) * reach,
      vy: Math.random() * up + 0.4,
      color,
      gravity,
      life,
      max: life,
      size: size * (0.6 + Math.random() * 0.8),
      voxel,
      spin: Math.random() * Math.PI * 2,
      spinRate: (Math.random() - 0.5) * 9,
    });
  }

  function burst(x, y, z, colors, count = 10, options = {}) {
    for (let i = 0; i < count; i += 1) spawn(x, y, z, colors[i % colors.length], options);
  }

  function ring(x, y, z, color, count = 16, radius = 0.9) {
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2;
      particles.push({
        x: x + Math.cos(a) * 0.2,
        y,
        z: z + Math.sin(a) * 0.2,
        vx: Math.cos(a) * radius * 2.2,
        vz: Math.sin(a) * radius * 2.2,
        vy: 0.9 + Math.random(),
        color,
        gravity: 2.2,
        life: 0.9,
        max: 0.9,
        size: 3.4,
      });
    }
  }

  function say(x, y, z, message, color = '#ffe9a8') {
    texts.push({ x, y, z, text: message, color, life: 1.5, max: 1.5 });
  }

  function update(dt) {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.spin += p.spinRate * dt;
    }
    for (let i = texts.length - 1; i >= 0; i -= 1) {
      const t = texts[i];
      t.life -= dt;
      t.y += dt * 0.9;
      if (t.life <= 0) texts.splice(i, 1);
    }
  }

  function draw(ctx, project) {
    for (const p of particles) {
      const at = project(p.x, p.y, p.z);
      const alpha = Math.max(0, p.life / p.max);
      const s = p.size * (0.55 + alpha * 0.7);
      ctx.globalAlpha = alpha;
      if (p.voxel) {
        // A tumbling little three-face cube, so a dig really throws pieces of the block it broke.
        ctx.save();
        ctx.translate(at.x, at.y);
        ctx.rotate(p.spin);
        const w = s * 0.95;
        const h = s * 0.5;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, -h);
        ctx.lineTo(w, 0);
        ctx.lineTo(0, h);
        ctx.lineTo(-w, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = shade(p.color, 0.68);
        ctx.beginPath();
        ctx.moveTo(w, 0);
        ctx.lineTo(0, h);
        ctx.lineTo(0, h + s * 0.75);
        ctx.lineTo(w, s * 0.75);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = shade(p.color, 0.46);
        ctx.beginPath();
        ctx.moveTo(0, h);
        ctx.lineTo(-w, 0);
        ctx.lineTo(-w, s * 0.75);
        ctx.lineTo(0, h + s * 0.75);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else {
        ctx.fillStyle = p.color;
        ctx.fillRect(at.x - s / 2, at.y - s / 2, s, s);
      }
    }
    ctx.globalAlpha = 1;
    for (const t of texts) {
      const at = project(t.x, t.y, t.z);
      const alpha = Math.min(1, t.life / t.max * 1.4);
      ctx.globalAlpha = alpha;
      ctx.font = 'bold 14px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(8, 4, 18, 0.85)';
      ctx.strokeText(t.text, at.x, at.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, at.x, at.y);
    }
    ctx.globalAlpha = 1;
  }

  function clear() {
    particles.length = 0;
    texts.length = 0;
  }

  return { spawn, burst, ring, say, update, draw, clear, particles, texts };
}
