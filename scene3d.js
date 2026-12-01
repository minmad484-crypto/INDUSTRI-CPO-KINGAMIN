/**
 * scene3d.js
 * Model 3D Pabrik Kelapa Sawit (PKS) Kompleks & Realistis (TBS -> CPO)
 */
(function () {
  class PalmOilPlant3D {
    constructor(canvasId, labelsLayerId, onSelectMachine) {
      this.canvas = document.getElementById(canvasId);
      this.labelsLayer = document.getElementById(labelsLayerId);
      this.onSelectMachine = onSelectMachine;
      this.selectedId = "M-06";
      this.machineStates = [];
      this.simParams = { arrival: 32, hours: 14, pressRpm: 100, running: true, speed: 3 };
      this.clockTime = 0;
      this.useWebGL = false;

      if (!this.canvas) return;

      if (window.THREE) {
        try {
          this.initThree();
          this.useWebGL = true;
        } catch (e) {
          console.warn("WebGL fallback:", e);
          this.initFallback2D();
        }
      } else {
        this.initFallback2D();
      }
    }

    initThree() {
      const wrap = this.canvas.parentElement;
      const width = wrap.clientWidth || 800;
      const height = wrap.clientHeight || 460;

      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0xe3ecf5);
      this.scene.fog = new THREE.Fog(0xe3ecf5, 55, 125);

      this.camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 250);
      this.camTarget = new THREE.Vector3(0, 2.2, 0);
      const aspectFactor = width < 600 ? 1.38 : 1.0;
      this.camSpherical = { radius: 44 * aspectFactor, theta: 0.42, phi: 1.02 };
      this.desiredSpherical = { ...this.camSpherical };
      this.desiredTarget = this.camTarget.clone();
      this.updateCameraPosition();

      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
      this.renderer.setSize(width, height, false);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.08;

      const hemi = new THREE.HemisphereLight(0xffffff, 0x9fb3c8, 0.95);
      hemi.position.set(0, 30, 0);
      this.scene.add(hemi);

      const sun = new THREE.DirectionalLight(0xfffdf8, 1.15);
      sun.position.set(24, 38, 22);
      sun.castShadow = true;
      sun.shadow.mapSize.width = 2048;
      sun.shadow.mapSize.height = 2048;
      sun.shadow.camera.near = 5;
      sun.shadow.camera.far = 110;
      const d = 28;
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
      sun.shadow.bias = -0.0005;
      this.scene.add(sun);

      const fillLight = new THREE.DirectionalLight(0xcfe2ff, 0.45);
      fillLight.position.set(-22, 16, -18);
      this.scene.add(fillLight);

      this.mats = {
        concrete: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.88, metalness: 0.05 }),
        concreteDark: new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85, metalness: 0.08 }),
        walkwayBlue: new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.75, metalness: 0.1 }),
        safetyYellow: new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4, metalness: 0.3 }),
        steelNavy: new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.35, metalness: 0.72 }),
        steelBlue: new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.32, metalness: 0.68 }),
        steelGray: new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.35, metalness: 0.78 }),
        stainless: new THREE.MeshStandardMaterial({ color: 0xdbe4ee, roughness: 0.22, metalness: 0.88 }),
        copperGold: new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.25, metalness: 0.85 }),
        pipeSteam: new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.55 }),
        pipeWater: new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35, metalness: 0.55 }),
        pipeOil: new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.28, metalness: 0.65 }),
        tbsFruit: new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.82, metalness: 0.08 })
      };

      this.machineMeshes = {};
      this.beacons = {};
      this.labelAnchors = {};
      this.animated = {};
      this.clickable = [];

      this.buildFactoryEnvironment();
      this.buildAllMachines();
      this.buildPipingAndCatwalks();
      this.buildFlowStreams();
      this.createDomLabels();
      this.bindControls();

      window.addEventListener("resize", () => this.onResize());
      this.animate();
    }

    buildFactoryEnvironment() {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(54, 0.5, 24), this.mats.concrete);
      slab.position.set(0, -0.25, 0);
      slab.receiveShadow = true;
      this.scene.add(slab);

      const walkway = new THREE.Mesh(new THREE.BoxGeometry(50, 0.03, 2.2), this.mats.walkwayBlue);
      walkway.position.set(0, 0.015, 5.4);
      walkway.receiveShadow = true;
      this.scene.add(walkway);

      const stripe1 = new THREE.Mesh(new THREE.BoxGeometry(50, 0.035, 0.14), this.mats.safetyYellow);
      stripe1.position.set(0, 0.02, 4.35);
      this.scene.add(stripe1);
      const stripe2 = stripe1.clone();
      stripe2.position.z = 6.45;
      this.scene.add(stripe2);

      const trench = new THREE.Mesh(new THREE.BoxGeometry(44, 0.04, 0.55), this.mats.steelGray);
      trench.position.set(0, 0.01, 2.8);
      this.scene.add(trench);

      for (let x = -24; x <= 24; x += 8) {
        const colBack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 10.5, 0.42), this.mats.steelNavy);
        colBack.position.set(x, 5.25, -9.8);
        colBack.castShadow = true;
        this.scene.add(colBack);

        const rafter = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.35, 19.6), this.mats.steelGray);
        rafter.position.set(x, 10.3, 0);
        this.scene.add(rafter);
      }

      const girder = new THREE.Mesh(new THREE.BoxGeometry(49, 0.55, 0.45), this.mats.safetyYellow);
      girder.position.set(0, 8.6, -9.3);
      this.scene.add(girder);
    }

    registerStation(id, name, group, anchorPos) {
      this.machineMeshes[id] = group;
      this.labelAnchors[id] = { name, pos: anchorPos.clone() };

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 8), this.mats.steelGray);
      pole.position.set(anchorPos.x, anchorPos.y - 0.55, anchorPos.z);
      group.add(pole);

      const beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, 0.34, 16),
        new THREE.MeshStandardMaterial({
          color: 0x16a34a,
          emissive: 0x16a34a,
          emissiveIntensity: 0.75,
          roughness: 0.2
        })
      );
      beacon.position.set(anchorPos.x, anchorPos.y - 0.05, anchorPos.z);
      group.add(beacon);
      this.beacons[id] = beacon;

      group.traverse((obj) => {
        if (obj.isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          obj.userData.machineId = id;
          this.clickable.push(obj);
        }
      });
      this.scene.add(group);
    }

    addHandrail(group, x1, z1, x2, z2, yBase) {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      const angle = Math.atan2(dz, dx);

      const topRail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, len, 8), this.mats.safetyYellow);
      topRail.rotation.z = Math.PI / 2;
      topRail.rotation.y = -angle;
      topRail.position.set((x1 + x2) / 2, yBase + 1.0, (z1 + z2) / 2);
      group.add(topRail);

      const midRail = topRail.clone();
      midRail.position.y = yBase + 0.55;
      group.add(midRail);

      const posts = Math.max(2, Math.ceil(len / 1.4));
      for (let i = 0; i <= posts; i++) {
        const t = i / posts;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.05, 8), this.mats.safetyYellow);
        post.position.set(x1 + dx * t, yBase + 0.52, z1 + dz * t);
        group.add(post);
      }
    }

    buildAllMachines() {
      // M-01: LOADING RAMP
      const g1 = new THREE.Group();
      const rampDeck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.35, 5.8), this.mats.steelNavy);
      rampDeck.position.set(-20.5, 2.2, 0);
      rampDeck.rotation.z = -0.36;
      g1.add(rampDeck);

      for (let z = -2.4; z <= 2.4; z += 1.2) {
        const divider = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.7, 0.14), this.mats.safetyYellow);
        divider.position.set(-20.5, 2.65, z);
        divider.rotation.z = -0.36;
        g1.add(divider);
      }
      [[-22.2, 3.0], [-18.8, 1.5]].forEach(([px, h]) => {
        [-2.5, 2.5].forEach((pz) => {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.26, h, 0.26), this.mats.steelGray);
          leg.position.set(px, h / 2, pz);
          g1.add(leg);
        });
      });

      const tbsCluster = new THREE.Group();
      for (let i = 0; i < 18; i++) {
        const bunch = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 1), this.mats.tbsFruit);
        bunch.position.set(
          -20.2 + (i % 3) * 0.55 - 0.5,
          2.65 + Math.floor(i / 6) * 0.35,
          ((i % 6) - 2.5) * 0.75
        );
        tbsCluster.add(bunch);
      }
      g1.add(tbsCluster);
      this.animated.tbsCluster = tbsCluster;

      const conv1 = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.32, 1.1), this.mats.steelBlue);
      conv1.position.set(-17.2, 1.3, 0);
      conv1.rotation.z = 0.22;
      g1.add(conv1);

      this.registerStation("M-01", "M-01 Loading Ramp", g1, new THREE.Vector3(-20, 4.6, 0));

      // M-02: DUAL HORIZONTAL STERILIZER
      const g2 = new THREE.Group();
      this.animated.sterilizerSteams = [];

      [-1.75, 1.75].forEach((zOff, idx) => {
        const vessel = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.18, 5.6, 28), this.mats.stainless);
        vessel.rotation.z = Math.PI / 2;
        vessel.position.set(-12.5, 1.55, zOff);
        g2.add(vessel);

        [-14.8, -12.5, -10.2].forEach((fx) => {
          const flange = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.08, 10, 28), this.mats.steelNavy);
          flange.rotation.y = Math.PI / 2;
          flange.position.set(fx, 1.55, zOff);
          g2.add(flange);
        });

        const door = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.05, 0.25, 24), this.mats.steelBlue);
        door.rotation.z = Math.PI / 2;
        door.position.set(-9.6, 1.55, zOff);
        g2.add(door);

        const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.04, 8, 18), this.mats.safetyYellow);
        wheel.rotation.y = Math.PI / 2;
        wheel.position.set(-9.42, 1.55, zOff);
        g2.add(wheel);

        const rail = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.12, 1.2), this.mats.steelGray);
        rail.position.set(-12.2, 0.1, zOff);
        g2.add(rail);

        const cage = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.85, 1.15), this.mats.steelNavy);
        cage.position.set(-8.6 + idx * 0.6, 0.65, zOff);
        g2.add(cage);

        for (let s = 0; s < 4; s++) {
          const puff = new THREE.Mesh(
            new THREE.SphereGeometry(0.28 + s * 0.07, 10, 10),
            new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 })
          );
          puff.position.set(-13.5 + s * 0.9, 3.1 + s * 0.35, zOff);
          g2.add(puff);
          this.animated.sterilizerSteams.push({ mesh: puff, baseY: 3.0, phase: s * 0.7 + idx });
        }
      });

      this.registerStation("M-02", "M-02 Sterilizer (2 Unit)", g2, new THREE.Vector3(-12.5, 4.3, 0));

      // M-03: OVERHEAD HOISTING CRANE
      const g3 = new THREE.Group();
      [[-7.8, -2.6], [-7.8, 2.6], [-5.8, -2.6], [-5.8, 2.6]].forEach(([cx, cz]) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 5.4, 0.24), this.mats.steelNavy);
        leg.position.set(cx, 2.7, cz);
        g3.add(leg);
      });
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.35, 5.6), this.mats.safetyYellow);
      bridge.position.set(-6.8, 5.4, 0);
      g3.add(bridge);

      const trolley = new THREE.Group();
      const hoistBox = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.6, 1.1), this.mats.steelBlue);
      hoistBox.position.set(-6.8, 5.0, 0);
      trolley.add(hoistBox);

      const cable1 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 6), this.mats.steelGray);
      cable1.position.set(-6.8, 3.8, -0.3);
      trolley.add(cable1);
      const cable2 = cable1.clone();
      cable2.position.z = 0.3;
      trolley.add(cable2);

      const liftedCage = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.8, 1.1), this.mats.copperGold);
      liftedCage.position.set(-6.8, 2.5, 0);
      trolley.add(liftedCage);

      g3.add(trolley);
      this.animated.craneTrolley = trolley;

      const elevator = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.35, 1.1), this.mats.steelBlue);
      elevator.position.set(-5.2, 2.4, 0);
      elevator.rotation.z = 0.45;
      g3.add(elevator);

      this.registerStation("M-03", "M-03 Hoisting Crane", g3, new THREE.Vector3(-6.8, 6.4, 0));

      // M-04: ROTARY DRUM THRESHER
      const g4 = new THREE.Group();
      const frame4 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.4, 2.8), this.mats.steelNavy);
      frame4.position.set(-1.8, 0.7, 0);
      g4.add(frame4);

      const drumGroup = new THREE.Group();
      drumGroup.position.set(-1.8, 2.65, 0);

      [-1.7, 0, 1.7].forEach((rx) => {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.09, 10, 24), this.mats.steelBlue);
        ring.rotation.y = Math.PI / 2;
        ring.position.x = rx;
        drumGroup.add(ring);
      });
      for (let a = 0; a < 12; a++) {
        const theta = (a / 12) * Math.PI * 2;
        const bar = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.08, 0.12), this.mats.stainless);
        bar.position.set(0, Math.cos(theta) * 1.18, Math.sin(theta) * 1.18);
        bar.rotation.x = -theta;
        drumGroup.add(bar);
      }
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 4.3, 12), this.mats.safetyYellow);
      shaft.rotation.z = Math.PI / 2;
      drumGroup.add(shaft);

      g4.add(drumGroup);
      this.animated.thresherDrum = drumGroup;

      const efbConv = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.25, 4.5), this.mats.steelGray);
      efbConv.position.set(-0.2, 2.1, -3.2);
      efbConv.rotation.x = -0.25;
      g4.add(efbConv);

      this.registerStation("M-04", "M-04 Rotary Thresher", g4, new THREE.Vector3(-1.8, 4.8, 0));

      // M-05: DUAL STEAM-HEATED DIGESTER
      const g5 = new THREE.Group();
      this.animated.digesterAgitators = [];

      const digPlat = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.22, 4.8), this.mats.steelNavy);
      digPlat.position.set(2.8, 2.3, 0);
      g5.add(digPlat);

      [-1.25, 1.25].forEach((zOff) => {
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 2.6, 24), this.mats.stainless);
        body.position.set(2.8, 3.7, zOff);
        g5.add(body);

        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 0.96, 0.18, 24), this.mats.steelBlue);
        cap.position.set(2.8, 5.05, zOff);
        g5.add(cap);

        const gearbox = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.65, 16), this.mats.steelNavy);
        gearbox.position.set(2.8, 5.45, zOff);
        g5.add(gearbox);

        const rotor = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.14, 0.16), this.mats.safetyYellow);
        rotor.position.set(2.8, 5.85, zOff);
        g5.add(rotor);
        this.animated.digesterAgitators.push(rotor);
      });

      this.registerStation("M-05", "M-05 Steam Digester", g5, new THREE.Vector3(2.8, 6.7, 0));

      // M-06: TWIN SCREW PRESS STATION
      const g6 = new THREE.Group();
      this.animated.pressScrews = [];

      [-1.25, 1.25].forEach((zOff) => {
        const base = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.85, 1.5), this.mats.steelNavy);
        base.position.set(6.6, 0.42, zOff);
        g6.add(base);

        const gearHousing = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.25, 1.35), this.mats.steelBlue);
        gearHousing.position.set(5.4, 1.45, zOff);
        g6.add(gearHousing);

        const cageBarTop = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.12, 0.9), this.mats.stainless);
        cageBarTop.position.set(7.0, 1.85, zOff);
        g6.add(cageBarTop);

        [-0.22, 0.22].forEach((sz, sIdx) => {
          const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 2.2, 14), this.mats.copperGold);
          screw.rotation.z = Math.PI / 2;
          screw.position.set(7.0, 1.35, zOff + sz);
          g6.add(screw);
          this.animated.pressScrews.push({ mesh: screw, dir: sIdx === 0 ? 1 : -1 });
        });

        const hydCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.85, 14), this.mats.safetyYellow);
        hydCyl.rotation.z = Math.PI / 2;
        hydCyl.position.set(8.35, 1.35, zOff);
        g6.add(hydCyl);
      });

      this.registerStation("M-06", "M-06 Twin Screw Press", g6, new THREE.Vector3(6.6, 3.6, 0));

      // M-07: VIBRATING SCREEN & HYDROCYCLONE
      const g7 = new THREE.Group();
      const stand7 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.15, 3.2), this.mats.steelNavy);
      stand7.position.set(11.4, 0.58, 0);
      g7.add(stand7);

      const screenDeck = new THREE.Group();
      screenDeck.position.set(11.4, 1.65, -0.4);
      const tray = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.45, 1.8), this.mats.stainless);
      tray.rotation.z = -0.14;
      screenDeck.add(tray);

      const vibMotor = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.2, 12), this.mats.steelBlue);
      vibMotor.rotation.x = Math.PI / 2;
      vibMotor.position.set(0, 0.42, 0);
      screenDeck.add(vibMotor);

      g7.add(screenDeck);
      this.animated.vibScreen = screenDeck;

      [0.85, 1.55].forEach((cz) => {
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.1, 16), this.mats.steelBlue);
        cyl.position.set(11.6, 2.3, cz);
        g7.add(cyl);
        const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.08, 0.9, 16), this.mats.stainless);
        cone.position.set(11.6, 1.3, cz);
        g7.add(cone);
      });

      this.registerStation("M-07", "M-07 Vibrating Screen", g7, new THREE.Vector3(11.4, 3.8, 0));

      // M-08: CST, PURIFIER & TANGKI CPO
      const g8 = new THREE.Group();

      const cstTank = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 4.4, 28), this.mats.stainless);
      cstTank.position.set(15.6, 2.4, -1.5);
      g8.add(cstTank);

      const cstCone = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 0.35, 0.9, 28), this.mats.steelNavy);
      cstCone.position.set(15.6, 0.45, -1.5);
      g8.add(cstCone);

      const skimmerDrive = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.25, 0.35), this.mats.steelBlue);
      skimmerDrive.position.set(15.6, 4.72, -1.5);
      g8.add(skimmerDrive);
      this.animated.cstSkimmer = skimmerDrive;

      const purifierSkid = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.4, 1.8), this.mats.steelBlue);
      purifierSkid.position.set(15.6, 0.7, 1.7);
      g8.add(purifierSkid);

      [
        { x: 20.4, z: -1.6 },
        { x: 20.4, z: 1.8 }
      ].forEach((tk, idx) => {
        const tankWall = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.55, 5.2, 32), this.mats.stainless);
        tankWall.position.set(tk.x, 2.6, tk.z);
        g8.add(tankWall);

        const band = new THREE.Mesh(new THREE.CylinderGeometry(1.57, 1.57, 0.55, 32), this.mats.steelBlue);
        band.position.set(tk.x, 4.3, tk.z);
        g8.add(band);

        const roof = new THREE.Mesh(new THREE.ConeGeometry(1.62, 0.65, 32), this.mats.steelNavy);
        roof.position.set(tk.x, 5.52, tk.z);
        g8.add(roof);

        const gaugeBoard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 4.4, 0.32), this.mats.steelNavy);
        gaugeBoard.position.set(tk.x, 2.6, tk.z + 1.6);
        g8.add(gaugeBoard);

        if (idx === 1) {
          const indicator = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 0.42), this.mats.copperGold);
          indicator.position.set(tk.x, 2.8, tk.z + 1.62);
          g8.add(indicator);
          this.animated.cpoLevelMarker = indicator;
        }
      });

      this.registerStation("M-08", "M-08 CST & Tangki CPO", g8, new THREE.Vector3(18.5, 6.4, 0));
    }

    buildPipingAndCatwalks() {
      const envGroup = new THREE.Group();

      const catwalk = new THREE.Mesh(new THREE.BoxGeometry(15.5, 0.16, 1.15), this.mats.steelGray);
      catwalk.position.set(11.2, 2.25, 3.15);
      envGroup.add(catwalk);

      for (let x = 4.0; x <= 18.5; x += 3.6) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.25, 0.16), this.mats.steelNavy);
        post.position.set(x, 1.12, 3.65);
        envGroup.add(post);
      }
      this.addHandrail(envGroup, 3.5, 3.68, 18.9, 3.68, 2.32);

      const steamHeader = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 21, 12), this.mats.pipeSteam);
      steamHeader.rotation.z = Math.PI / 2;
      steamHeader.position.set(-4.5, 6.2, -3.4);
      envGroup.add(steamHeader);

      [-12.5, 2.8].forEach((dropX) => {
        const dropPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.2, 10), this.mats.pipeSteam);
        dropPipe.position.set(dropX, 5.1, -3.4);
        envGroup.add(dropPipe);
      });

      const oilPipe1 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 13.8, 12), this.mats.pipeOil);
      oilPipe1.rotation.z = Math.PI / 2;
      oilPipe1.position.set(13.5, 3.4, 2.4);
      envGroup.add(oilPipe1);

      const waterPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 8.0, 12), this.mats.pipeWater);
      waterPipe.rotation.z = Math.PI / 2;
      waterPipe.position.set(13.5, 4.1, 2.4);
      envGroup.add(waterPipe);

      this.scene.add(envGroup);
    }

    buildFlowStreams() {
      this.particles = [];
      const geo = new THREE.SphereGeometry(0.15, 10, 10);
      for (let i = 0; i < 42; i++) {
        const p = i / 42;
        const isOil = p > 0.62;
        const mat = new THREE.MeshBasicMaterial({ color: isOil ? 0xf59e0b : 0x16a34a });
        const mesh = new THREE.Mesh(geo, mat);
        this.scene.add(mesh);
        this.particles.push({ mesh, progress: p });
      }
    }

    createDomLabels() {
      if (!this.labelsLayer) return;
      this.labelsLayer.innerHTML = "";
      this.pinElements = {};

      Object.keys(this.labelAnchors).forEach((id) => {
        const info = this.labelAnchors[id];
        const el = document.createElement("div");
        el.className = "pin-label";
        el.textContent = info.name;
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          this.selectedId = id;
          if (this.onSelectMachine) this.onSelectMachine(id);
        });
        this.labelsLayer.appendChild(el);
        this.pinElements[id] = el;
      });
    }

    updateDomLabels() {
      if (!this.pinElements || !this.camera) return;
      const width = this.canvas.clientWidth;
      const height = this.canvas.clientHeight;
      const proj = new THREE.Vector3();

      Object.keys(this.labelAnchors).forEach((id) => {
        const el = this.pinElements[id];
        const anchor = this.labelAnchors[id];
        if (!el || !anchor) return;

        proj.copy(anchor.pos);
        proj.y += 0.45;
        proj.project(this.camera);

        if (proj.z > 1) {
          el.style.display = "none";
          return;
        }
        const x = (proj.x * 0.5 + 0.5) * width;
        const y = (-proj.y * 0.5 + 0.5) * height;
        el.style.display = "block";
        el.style.left = `${x}px`;
        el.style.top = `${y}px`;

        const mState = this.machineStates.find((m) => m.id === id);
        if (mState) {
          el.textContent = `${id} · ${mState.isFaulted ? "RUSAK" : mState.util.toFixed(0) + "%"}`;
          el.className = `pin-label ${mState.level === "crit" ? "crit" : mState.level === "warn" ? "warn" : ""} ${
            this.selectedId === id ? "selected" : ""
          }`;
        }
      });
    }

    setCameraPreset(preset) {
      const width = this.canvas ? this.canvas.clientWidth : 800;
      const mobileScale = width < 600 ? 1.32 : 1.0;

      const presets = {
        overview: { target: [0, 2.2, 0], radius: 44 * mobileScale, theta: 0.42, phi: 1.02 },
        reception: { target: [-15.5, 2.2, 0], radius: 19 * mobileScale, theta: 0.48, phi: 1.04 },
        pressing: { target: [2.8, 2.4, 0], radius: 18 * mobileScale, theta: 0.36, phi: 1.05 },
        clarification: { target: [16.5, 2.6, 0], radius: 19 * mobileScale, theta: 0.44, phi: 1.03 }
      };
      const p = presets[preset] || presets.overview;
      this.desiredTarget.set(...p.target);
      this.desiredSpherical = { radius: p.radius, theta: p.theta, phi: p.phi };
    }

    updateCameraPosition() {
      const { radius, theta, phi } = this.camSpherical;
      const sinPhi = Math.sin(phi);
      this.camera.position.set(
        this.camTarget.x + radius * sinPhi * Math.sin(theta),
        this.camTarget.y + radius * Math.cos(phi),
        this.camTarget.z + radius * sinPhi * Math.cos(theta)
      );
      this.camera.lookAt(this.camTarget);
    }

    bindControls() {
      let dragging = false;
      let prevX = 0;
      let prevY = 0;
      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();

      this.canvas.addEventListener("pointerdown", (e) => {
        dragging = true;
        prevX = e.clientX;
        prevY = e.clientY;
        this.downX = e.clientX;
        this.downY = e.clientY;
      });

      window.addEventListener("pointermove", (e) => {
        if (!dragging) return;
        const dx = e.clientX - prevX;
        const dy = e.clientY - prevY;
        prevX = e.clientX;
        prevY = e.clientY;
        this.desiredSpherical.theta -= dx * 0.0065;
        this.desiredSpherical.phi = Math.max(0.32, Math.min(1.44, this.desiredSpherical.phi - dy * 0.0065));
      });

      window.addEventListener("pointerup", (e) => {
        if (!dragging) return;
        dragging = false;
        const dist = Math.hypot(e.clientX - this.downX, e.clientY - this.downY);
        if (dist < 5) {
          const rect = this.canvas.getBoundingClientRect();
          pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
          raycaster.setFromCamera(pointer, this.camera);
          const hits = raycaster.intersectObjects(this.clickable);
          if (hits.length > 0 && hits[0].object.userData.machineId) {
            this.selectedId = hits[0].object.userData.machineId;
            if (this.onSelectMachine) this.onSelectMachine(this.selectedId);
          }
        }
      });

      this.canvas.addEventListener(
        "wheel",
        (e) => {
          e.preventDefault();
          this.desiredSpherical.radius = Math.max(10, Math.min(62, this.desiredSpherical.radius + e.deltaY * 0.018));
        },
        { passive: false }
      );
    }

    updateState(machineStates, simParams, dailyCpoTons = 96) {
      this.machineStates = machineStates;
      this.simParams = simParams;

      if (!this.useWebGL) return;

      let totalQueue = 0;
      machineStates.forEach((m) => {
        totalQueue += m.queue;
        const beacon = this.beacons[m.id];
        if (beacon) {
          const hex = m.level === "crit" ? 0xdc2626 : m.level === "warn" ? 0xd97706 : 0x16a34a;
          beacon.material.color.setHex(hex);
          beacon.material.emissive.setHex(hex);
        }
      });

      if (this.animated.tbsCluster) {
        const s = Math.min(1.75, 0.72 + totalQueue * 0.032);
        this.animated.tbsCluster.scale.set(s, s, s);
      }

      if (this.animated.cpoLevelMarker) {
        const norm = Math.min(1, Math.max(0.15, dailyCpoTons / 220));
        this.animated.cpoLevelMarker.position.y = 0.8 + norm * 3.8;
      }
    }

    onResize() {
      if (!this.useWebGL) return;
      const wrap = this.canvas.parentElement;
      const w = wrap.clientWidth || 800;
      const h = wrap.clientHeight || 460;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h, false);
    }

    animate() {
      requestAnimationFrame(() => this.animate());

      this.camSpherical.radius += (this.desiredSpherical.radius - this.camSpherical.radius) * 0.1;
      this.camSpherical.theta += (this.desiredSpherical.theta - this.camSpherical.theta) * 0.1;
      this.camSpherical.phi += (this.desiredSpherical.phi - this.camSpherical.phi) * 0.1;
      this.camTarget.lerp(this.desiredTarget, 0.1);
      this.updateCameraPosition();

      if (this.simParams.running) {
        const speedFactor = (this.simParams.arrival / 32) * (this.simParams.speed / 3);
        this.clockTime += 0.02 * speedFactor;

        const isBroken = (id) => {
          const st = this.machineStates.find((x) => x.id === id);
          return st ? st.isFaulted : false;
        };

        if (this.animated.sterilizerSteams && !isBroken("M-02")) {
          this.animated.sterilizerSteams.forEach((s) => {
            s.mesh.position.y = s.baseY + ((this.clockTime * 1.2 + s.phase) % 1.45);
          });
        }

        if (this.animated.craneTrolley && !isBroken("M-03")) {
          this.animated.craneTrolley.position.z = Math.sin(this.clockTime * 1.1) * 1.65;
        }

        if (this.animated.thresherDrum && !isBroken("M-04")) {
          this.animated.thresherDrum.rotation.x += 0.032 * speedFactor;
        }

        if (this.animated.digesterAgitators && !isBroken("M-05")) {
          this.animated.digesterAgitators.forEach((rot) => {
            rot.rotation.y += 0.06 * speedFactor;
          });
        }

        if (this.animated.pressScrews && !isBroken("M-06")) {
          const rpmScale = this.simParams.pressRpm / 100;
          this.animated.pressScrews.forEach((sc) => {
            sc.mesh.rotation.x += 0.075 * speedFactor * rpmScale * sc.dir;
          });
        }

        if (this.animated.vibScreen && !isBroken("M-07")) {
          this.animated.vibScreen.position.y = 1.65 + Math.sin(this.clockTime * 18) * 0.045;
        }

        if (this.animated.cstSkimmer && !isBroken("M-08")) {
          this.animated.cstSkimmer.rotation.y += 0.018 * speedFactor;
        }

        this.particles.forEach((p) => {
          p.progress = (p.progress + 0.0022 * speedFactor) % 1;
          const x = -20 + p.progress * 40.5;
          const isOil = x > 8.2;
          p.mesh.material.color.setHex(isOil ? 0xd97706 : 0x15803d);
          p.mesh.position.set(x, isOil ? 3.4 : 2.1, isOil ? 2.4 : 0);
        });
      }

      this.renderer.render(this.scene, this.camera);
      this.updateDomLabels();
    }

    initFallback2D() {
      const ctx = this.canvas.getContext("2d");
      const draw = () => {
        const w = (this.canvas.width = this.canvas.parentElement.clientWidth || 760);
        const h = (this.canvas.height = 360);
        ctx.fillStyle = "#eef3f8";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#0f294a";
        ctx.font = "bold 13px 'IBM Plex Mono', monospace";
        ctx.fillText("SKEMATIK 8 STASIUN MESIN PKS (TBS → CPO)", 18, 28);

        const n = Math.max(1, this.machineStates.length);
        const slot = (w - 36) / n;
        this.machineStates.forEach((m, i) => {
          const x = 18 + i * slot + 5;
          const bw = slot - 10;
          ctx.fillStyle = m.level === "crit" ? "#fee2e2" : m.level === "warn" ? "#fef3c7" : "#ffffff";
          ctx.fillRect(x, 65, bw, 190);
          ctx.strokeStyle = m.level === "crit" ? "#dc2626" : m.level === "warn" ? "#d97706" : "#1557a8";
          ctx.lineWidth = 2;
          ctx.strokeRect(x, 65, bw, 190);
          ctx.fillStyle = "#0f294a";
          ctx.fillText(m.id, x + 8, 92);
          ctx.fillText(`${m.util.toFixed(0)}%`, x + 8, 120);
        });
        requestAnimationFrame(draw);
      };
      draw();
    }
  }

  window.PalmOilPlant3D = PalmOilPlant3D;
})();
