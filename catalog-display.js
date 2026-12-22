/**
 * games/mineminer/catalog-display.js
 * Custom 3D catalog backdrop for MineMiner:
 * Floating 3D stone vault voxels, glowing floating number clues (1-4), and caution mine flags.
 */

function makeDigitSprite(THREE, digit, colorHex) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.clearRect(0, 0, 128, 128);
  ctx.font = '800 84px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = colorHex;
  ctx.shadowBlur = 18;
  ctx.fillStyle = colorHex;
  ctx.fillText(String(digit), 64, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.92, depthWrite: false })
  );
}

export function createCatalogDisplay({ THREE, group, accentColor, palette }) {
  const cubeGeo = new THREE.BoxGeometry(0.68, 0.68, 0.68);
  const edgeGeo = new THREE.EdgesGeometry(cubeGeo);
  const cubeMat = new THREE.MeshStandardMaterial({
    color: palette.isLight ? 0x8a95a8 : 0x263148,
    roughness: 0.65,
    metalness: 0.25,
    transparent: true,
    opacity: 0.72,
  });
  const edgeMat = new THREE.LineBasicMaterial({
    color: accentColor,
    transparent: true,
    opacity: 0.6,
  });

  const digitColors = ['#4cc9f0', '#3ee69a', '#f5b82e', '#ff5c5c'];
  const items = [];

  for (let i = 0; i < 22; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * (3.2 + (i % 5) * 1.65) + (Math.random() - 0.5) * 0.8;
    const y = 0.2 + ((i * 1.37) % 6.2);
    const z = -3.4 - (i % 5) * 1.35;

    if (i % 3 === 0) {
      // Glowing floating clue number
      const digit = (i % 4) + 1;
      const sp = makeDigitSprite(THREE, digit, digitColors[digit - 1]);
      sp.position.set(x, y, z);
      sp.scale.set(1.05, 1.05, 1);
      sp.userData = { baseY: y, phase: i * 0.8, speed: 0.9 + (i % 3) * 0.3, isCube: false };
      group.add(sp);
      items.push(sp);
    } else {
      // Stone voxel block with glowing wireframe edges
      const holder = new THREE.Group();
      const mesh = new THREE.Mesh(cubeGeo, cubeMat);
      const wire = new THREE.LineSegments(edgeGeo, edgeMat);
      holder.add(mesh, wire);

      if (i % 5 === 1) {
        // Caution flag marker on top
        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.025, 0.025, 0.55, 6),
          new THREE.MeshBasicMaterial({ color: 0xeef2ff })
        );
        pole.position.y = 0.56;
        const flag = new THREE.Mesh(
          new THREE.ConeGeometry(0.18, 0.32, 3),
          new THREE.MeshBasicMaterial({ color: 0xff5c5c })
        );
        flag.rotation.z = -Math.PI / 2;
        flag.position.set(0.16, 0.72, 0);
        holder.add(pole, flag);
      }

      holder.position.set(x, y, z);
      holder.userData = {
        baseY: y,
        phase: i * 0.65,
        speed: 0.65 + (i % 4) * 0.2,
        rx: (i % 2 === 0 ? 1 : -1) * 0.25,
        ry: 0.35 + (i % 3) * 0.12,
        isCube: true,
      };
      group.add(holder);
      items.push(holder);
    }
  }

  return {
    update(dt, t) {
      for (const item of items) {
        item.position.y =
          item.userData.baseY + Math.sin(t * item.userData.speed + item.userData.phase) * 0.32;
        if (item.userData.isCube) {
          item.rotation.x += item.userData.rx * dt;
          item.rotation.y += item.userData.ry * dt;
        }
      }
    },
    onThemeChange(nextPalette) {
      cubeMat.color.setHex(nextPalette.isLight ? 0x8a95a8 : 0x263148);
    },
  };
}
