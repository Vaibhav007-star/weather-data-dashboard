import * as THREE from "three";

export class AtmosphericSky3D {
  constructor(containerEl) {
    this.container = containerEl;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x091626);

    const w = containerEl.clientWidth || 560;
    const h = containerEl.clientHeight || 270;
    this.camera = new THREE.PerspectiveCamera(45, w / h, 0.5, 200);
    this.camera.position.set(0, 6, 32);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    containerEl.appendChild(this.renderer.domElement);

    this.scene.add(new THREE.AmbientLight(0xe0f2fe, 0.9));
    const dir = new THREE.DirectionalLight(0xffffff, 1.2);
    dir.position.set(15, 25, 20);
    this.scene.add(dir);

    this.weatherGroup = new THREE.Group();
    this.scene.add(this.weatherGroup);

    this.mode = "clear";
    this.rainDrops = [];
    this.clouds = [];
    this.sunMesh = null;

    window.addEventListener("resize", () => {
      const nw = this.container.clientWidth || 560;
      const nh = this.container.clientHeight || 270;
      this.camera.aspect = nw / nh;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(nw, nh);
    });

    this._animate();
  }

  setCondition(mode) {
    this.mode = mode;
    while (this.weatherGroup.children.length > 0) {
      const c = this.weatherGroup.children[0];
      this.weatherGroup.remove(c);
      if (c.geometry) c.geometry.dispose();
      if (c.material) c.material.dispose();
    }
    this.rainDrops = [];
    this.clouds = [];
    this.sunMesh = null;

    if (mode === "clear") {
      this.scene.background = new THREE.Color(0x0b223f);
      this.sunMesh = new THREE.Mesh(
        new THREE.SphereGeometry(4.2, 24, 24),
        new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
      );
      this.sunMesh.position.set(0, 5, -4);
      this.weatherGroup.add(this.sunMesh);

      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(6.2, 0.16, 10, 64),
        new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.65 })
      );
      halo.position.copy(this.sunMesh.position);
      this.weatherGroup.add(halo);
    } else {
      this.scene.background = new THREE.Color(mode === "rain" ? 0x07111e : 0x0f243a);
      const cloudMat = new THREE.MeshStandardMaterial({
        color: mode === "rain" ? 0x64748b : 0xe2e8f0,
        roughness: 0.85,
      });

      for (let i = 0; i < 6; i++) {
        const cluster = new THREE.Group();
        for (let j = 0; j < 4; j++) {
          const puff = new THREE.Mesh(new THREE.SphereGeometry(1.4 + (j % 2) * 0.5, 14, 14), cloudMat);
          puff.position.set(j * 1.4 - 2.1, (j % 2) * 0.6, (j % 3) * 0.4);
          cluster.add(puff);
        }
        cluster.position.set(-14 + i * 5.5, 6 + (i % 2) * 2.2, -3 + (i % 3) * 2);
        this.weatherGroup.add(cluster);
        this.clouds.push(cluster);
      }

      if (mode === "rain") {
        const dropGeo = new THREE.CylinderGeometry(0.05, 0.05, 1.1, 6);
        const dropMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.75 });
        for (let r = 0; r < 90; r++) {
          const drop = new THREE.Mesh(dropGeo, dropMat);
          drop.position.set((Math.random() - 0.5) * 28, Math.random() * 14 - 4, (Math.random() - 0.5) * 10);
          this.weatherGroup.add(drop);
          this.rainDrops.push(drop);
        }
      }
    }
  }

  _animate() {
    requestAnimationFrame(() => this._animate());

    if (this.sunMesh) {
      this.sunMesh.rotation.y += 0.008;
    }
    this.clouds.forEach((c, idx) => {
      c.position.x += 0.018 + idx * 0.002;
      if (c.position.x > 18) c.position.x = -18;
    });
    this.rainDrops.forEach((d) => {
      d.position.y -= 0.25;
      if (d.position.y < -6) d.position.y = 8;
    });

    this.renderer.render(this.scene, this.camera);
  }
}
