// Sparks, dust and floating words. Everything here is a few dozen particles in world space so it
// sorts naturally with the isometric camera and needs no assets: mining throws block-coloured dust,
// placing a light piece snaps a ring of gold, and a relic waking bursts into embers and light.

export function createFx() {
  const particles = [];
  const texts = [];

  function spawn(x, y, z, color, { speed = 2, life = 0.7, size = 3, gravity = 9, up = 1.4 } = {}) {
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
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      const s = p.size * (0.55 + alpha * 0.7);
      ctx.fillRect(at.x - s / 2, at.y - s / 2, s, s);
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
