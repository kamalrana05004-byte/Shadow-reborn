import * as THREE from 'three';
import { CharacterCustomization, EnemyType, VehicleType } from '../types';

export interface CharacterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftLeg: THREE.Group;
  leftShin: THREE.Group;
  rightLeg: THREE.Group;
  rightShin: THREE.Group;
  leftArm: THREE.Group;
  leftForearm: THREE.Group;
  rightArm: THREE.Group;
  rightForearm: THREE.Group;
  torso: THREE.Mesh;
  headGroup: THREE.Group;
  weaponMount: THREE.Group;
  muzzleFlash: THREE.Mesh;
  hitBodyMeshes: THREE.Object3D[];
  hitHeadMeshes: THREE.Object3D[];
}

export function createWeaponMesh(weaponId: string): THREE.Group {
  const group = new THREE.Group();
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x262a30, metalness: 0.85, roughness: 0.28 });
  const polymer = new THREE.MeshStandardMaterial({ color: 0x17191d, metalness: 0.15, roughness: 0.72 });
  const accent = new THREE.MeshStandardMaterial({
    color: weaponId === 'veil_plasma' ? 0x06b6d4 : 0x525a65,
    metalness: 0.75,
    roughness: 0.22,
    emissive: weaponId === 'veil_plasma' ? 0x0891b2 : 0x000000,
    emissiveIntensity: weaponId === 'veil_plasma' ? 1.4 : 0,
  });

  if (weaponId === 'combat_knife') {
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.13, 10), polymer);
    handle.rotation.x = Math.PI / 2;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.018, 0.018), darkMetal);
    guard.position.z = 0.07;
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.24, 4), accent);
    blade.rotation.x = Math.PI / 2;
    blade.position.z = 0.19;
    group.add(handle, guard, blade);
    return group;
  }

  if (weaponId === 'm9_pistol') {
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.105, 0.046), polymer);
    grip.position.set(0, -0.04, -0.03);
    grip.rotation.x = -0.22;
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.042, 0.24), darkMetal);
    slide.position.set(0, 0.02, 0.04);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.09, 10), accent);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, 0.19);
    group.add(grip, slide, barrel);
    return group;
  }

  const isSniper = weaponId === 'm24_sniper';
  const isShotgun = weaponId === 'm870_shotgun';
  const receiverLen = isSniper ? 0.54 : isShotgun ? 0.44 : 0.36;

  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.082, receiverLen), darkMetal);
  receiver.position.set(0, 0.01, 0.04);

  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.095, 0.24), polymer);
  stock.position.set(0, -0.01, -0.22);

  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.105, 0.048), polymer);
  grip.position.set(0, -0.075, -0.05);
  grip.rotation.x = -0.28;

  const barrelLen = isSniper ? 0.58 : isShotgun ? 0.42 : 0.34;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.017, barrelLen, 10), accent);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.022, 0.22 + barrelLen * 0.45);

  const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.062, 0.26), polymer);
  handguard.position.set(0, 0.015, 0.26);

  const mag = new THREE.Mesh(
    new THREE.BoxGeometry(0.036, isSniper ? 0.08 : 0.16, 0.062),
    darkMetal,
  );
  mag.position.set(0, -0.1, 0.07);
  mag.rotation.x = 0.18;

  const optic = new THREE.Mesh(
    new THREE.CylinderGeometry(0.021, 0.021, isSniper ? 0.22 : 0.11, 10),
    darkMetal,
  );
  optic.rotation.x = Math.PI / 2;
  optic.position.set(0, 0.078, 0.04);

  group.add(receiver, stock, grip, barrel, handguard, mag, optic);
  return group;
}

export function createPlayerRig(custom: CharacterCustomization, shadowTex?: THREE.Texture): CharacterRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const skinMat = new THREE.MeshStandardMaterial({ color: custom.skinTone, roughness: 0.62, metalness: 0.02 });
  const armorMat = new THREE.MeshStandardMaterial({ color: custom.armorColor, roughness: 0.58, metalness: 0.18 });
  const vestMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.65, metalness: 0.24 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x202730, roughness: 0.8, metalness: 0.05 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x121418, roughness: 0.42, metalness: 0.35 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x1b1e23, roughness: 0.7, metalness: 0.1 });
  const packMat = new THREE.MeshStandardMaterial({ color: 0x3b4432, roughness: 0.82, metalness: 0.08 });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.3 });
  const irisMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.2 });
  const hairColors = [0x1c1816, 0x4b3322, 0x7c6244, 0x9ca3af];
  const hairMat = new THREE.MeshStandardMaterial({
    color: hairColors[custom.hairStyle % hairColors.length],
    roughness: 0.78,
  });

  if (shadowTex) {
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(1.18, 1.18),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.52 }),
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.02;
    root.add(shadowPlane);
  }

  const isFemale = custom.gender === 'female';
  const chestScaleX = isFemale ? 1.12 : 1.32;

  // Articulated Human Legs (Hip -> Thigh -> Knee -> Shin -> Boot)
  const makeLeg = (xOffset: number) => {
    const leg = new THREE.Group();
    leg.position.set(xOffset, 0.9, 0);

    const hipJoint = new THREE.Mesh(new THREE.SphereGeometry(0.086, 10, 8), pantsMat);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.068, 0.42, 10), pantsMat);
    thigh.position.y = -0.21;
    thigh.castShadow = true;

    const shin = new THREE.Group();
    shin.position.set(0, -0.43, 0);

    const kneePad = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), vestMat);
    kneePad.position.set(0, 0.01, 0.015);
    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.05, 0.37, 10), pantsMat);
    calf.position.y = -0.19;
    calf.castShadow = true;

    const bootAnkle = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.058, 0.12, 10), bootMat);
    bootAnkle.position.set(0, -0.39, 0);
    const bootFoot = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.085, 0.23), bootMat);
    bootFoot.position.set(0, -0.44, 0.045);
    bootFoot.castShadow = true;

    shin.add(kneePad, calf, bootAnkle, bootFoot);
    leg.add(hipJoint, thigh, shin);
    return { leg, shin, thigh, calf };
  };
  const leftLegData = makeLeg(-0.11);
  const rightLegData = makeLeg(0.11);

  // Pelvis / Waist Belt + Holster
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.15, 0.17, 12), pantsMat);
  pelvis.scale.set(1.22, 1, 0.78);
  pelvis.position.y = 0.92;
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.065, 12), vestMat);
  belt.scale.set(1.24, 1, 0.82);
  belt.position.y = 0.97;

  // Anatomical Sculpted Torso + Tactical Plate Carrier
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.145, 0.44, 12), armorMat);
  torso.scale.set(chestScaleX, 1, 0.72);
  torso.position.y = 1.22;
  torso.castShadow = true;

  const chestRig = new THREE.Mesh(new THREE.CylinderGeometry(0.184, 0.156, 0.31, 12), vestMat);
  chestRig.scale.set(chestScaleX * 1.02, 1, 0.82);
  chestRig.position.set(0, 0.03, 0);
  torso.add(chestRig);

  // Mag pouches on front of vest
  for (let i = -1; i <= 1; i++) {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.11, 0.048), packMat);
    pouch.position.set(i * 0.072, -0.04, 0.14);
    torso.add(pouch);
  }

  // Sculpted Backpack
  const packScale = custom.backpackStyle === 'expedition' ? 1.22 : custom.backpackStyle === 'compact' ? 0.76 : 1.0;
  const backpack = new THREE.Mesh(
    new THREE.BoxGeometry(0.28 * packScale, 0.38 * packScale, 0.16 * packScale),
    packMat,
  );
  backpack.position.set(0, 0.03, -0.19);
  backpack.castShadow = true;
  const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.055 * packScale, 0.055 * packScale, 0.28 * packScale, 10), vestMat);
  bedroll.rotation.z = Math.PI / 2;
  bedroll.position.set(0, 0.22 * packScale, -0.19);
  torso.add(backpack, bedroll);

  // Articulated Human Arms (Shoulder -> Upper Arm -> Elbow -> Forearm -> Gloved Hand)
  const makeArm = (xOffset: number) => {
    const arm = new THREE.Group();
    arm.position.set(xOffset, 1.4, 0);

    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), armorMat);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.048, 0.26, 10), armorMat);
    upper.position.y = -0.13;
    upper.castShadow = true;

    const forearm = new THREE.Group();
    forearm.position.set(0, -0.26, 0);

    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), vestMat);
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.038, 0.24, 10), skinMat);
    lower.position.y = -0.12;
    lower.castShadow = true;

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.04, 0.04, 8), vestMat);
    cuff.position.y = -0.22;

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 8), gloveMat);
    hand.scale.set(0.85, 1.15, 0.95);
    hand.position.y = -0.26;

    forearm.add(elbow, lower, cuff, hand);
    arm.add(shoulder, upper, forearm);
    return { arm, forearm, upper, lower };
  };
  const armX = isFemale ? 0.225 : 0.255;
  const leftArmData = makeArm(-armX);
  const rightArmData = makeArm(armX);

  const weaponMount = new THREE.Group();
  weaponMount.position.set(0, -0.26, 0.08);
  rightArmData.forearm.add(weaponMount);

  const muzzleFlash = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 6, 6),
    new THREE.MeshBasicMaterial({ color: 0xffb703, transparent: true, opacity: 0.9 }),
  );
  muzzleFlash.visible = false;
  muzzleFlash.position.set(0, 0.02, 0.55);
  weaponMount.add(muzzleFlash);

  // Sculpted Human Head + Neck + Facial Features + Hair / Helmet
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.46, 0);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.068, 0.12, 10), skinMat);
  neck.position.y = 0.04;

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.118, 14, 12), skinMat);
  cranium.scale.set(0.92, 1.08, 1.0);
  cranium.position.y = 0.17;
  cranium.castShadow = true;

  const jaw = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.064, 0.09, 10), skinMat);
  jaw.scale.set(0.92, 1, 1.05);
  jaw.position.set(0, 0.11, 0.02);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.048, 6), skinMat);
  nose.rotation.x = Math.PI / 2.2;
  nose.position.set(0, 0.165, 0.125);

  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 8), eyeWhiteMat);
  eyeL.position.set(-0.042, 0.185, 0.102);
  const irisL = new THREE.Mesh(new THREE.SphereGeometry(0.009, 6, 6), irisMat);
  irisL.position.set(-0.042, 0.185, 0.114);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.042;
  const irisR = irisL.clone();
  irisR.position.x = 0.042;

  const browL = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.01, 0.015), hairMat);
  browL.position.set(-0.042, 0.205, 0.106);
  const browR = browL.clone();
  browR.position.x = 0.042;

  const earL = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), skinMat);
  earL.scale.set(0.45, 1, 0.75);
  earL.position.set(-0.108, 0.165, 0);
  const earR = earL.clone();
  earR.position.x = 0.108;

  headGroup.add(neck, cranium, jaw, nose, eyeL, irisL, eyeR, irisR, browL, browR, earL, earR);

  if (custom.helmetOn) {
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.132, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6),
      vestMat,
    );
    helmet.position.set(0, 0.18, -0.005);
    const goggles = new THREE.Mesh(
      new THREE.BoxGeometry(0.175, 0.048, 0.045),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.12, metalness: 0.88 }),
    );
    goggles.position.set(0, 0.205, 0.105);
    headGroup.add(helmet, goggles);
  } else {
    const hairTop = new THREE.Mesh(
      new THREE.SphereGeometry(0.123, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat,
    );
    hairTop.position.set(0, 0.185, -0.01);
    const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.11, 0.09), hairMat);
    hairBack.position.set(0, 0.17, -0.078);
    headGroup.add(hairTop, hairBack);
  }

  bodyGroup.add(
    pelvis,
    belt,
    leftLegData.leg,
    rightLegData.leg,
    torso,
    leftArmData.arm,
    rightArmData.arm,
    headGroup,
  );

  return {
    root,
    bodyGroup,
    leftLeg: leftLegData.leg,
    leftShin: leftLegData.shin,
    rightLeg: rightLegData.leg,
    rightShin: rightLegData.shin,
    leftArm: leftArmData.arm,
    leftForearm: leftArmData.forearm,
    rightArm: rightArmData.arm,
    rightForearm: rightArmData.forearm,
    torso,
    headGroup,
    weaponMount,
    muzzleFlash,
    hitBodyMeshes: [
      torso,
      pelvis,
      leftLegData.thigh,
      leftLegData.calf,
      rightLegData.thigh,
      rightLegData.calf,
      leftArmData.upper,
      leftArmData.lower,
      rightArmData.upper,
      rightArmData.lower,
    ],
    hitHeadMeshes: [headGroup, cranium, jaw],
  };
}

export function createEnemyRig(type: EnemyType, shadowTex?: THREE.Texture): CharacterRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const isBoss = type === 'behemoth';
  const scale = isBoss ? 2.15 : type === 'brute' ? 1.32 : type === 'stalker' ? 0.95 : 1.0;

  const palette: Record<EnemyType, { skin: number; body: number; eye: number; armor: number }> = {
    infected: { skin: 0x6c7a6b, body: 0x3b3532, eye: 0xef4444, armor: 0x2a2725 },
    stalker: { skin: 0x56393c, body: 0x2b1d20, eye: 0xf97316, armor: 0x451a1d },
    brute: { skin: 0x4e524c, body: 0x282d33, eye: 0xf59e0b, armor: 0x4b5563 },
    raider: { skin: 0xb68666, body: 0x5b4431, eye: 0xe2e8f0, armor: 0x3a2e23 },
    veil_trooper: { skin: 0x1e293b, body: 0x111827, eye: 0x06b6d4, armor: 0x0f172a },
    behemoth: { skin: 0x3a2428, body: 0x1f1518, eye: 0xff2a2a, armor: 0x581c1c },
  };
  const pal = palette[type];

  const skinMat = new THREE.MeshStandardMaterial({ color: pal.skin, roughness: 0.72, metalness: 0.05 });
  const bodyMat = new THREE.MeshStandardMaterial({ color: pal.body, roughness: 0.65, metalness: 0.15 });
  const armorMat = new THREE.MeshStandardMaterial({ color: pal.armor, roughness: 0.35, metalness: 0.6 });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: pal.eye,
    emissive: pal.eye,
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });

  if (shadowTex) {
    const sh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.2 * scale, 1.2 * scale),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.55 }),
    );
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.02;
    root.add(sh);
  }

  const makeLeg = (xOffset: number) => {
    const leg = new THREE.Group();
    leg.position.set(xOffset * scale, 0.88 * scale, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.095 * scale, 0.075 * scale, 0.44 * scale, 10), bodyMat);
    thigh.position.y = -0.22 * scale;
    thigh.castShadow = true;

    const shin = new THREE.Group();
    shin.position.y = -0.44 * scale;
    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.072 * scale, 0.055 * scale, 0.42 * scale, 10), bodyMat);
    calf.position.y = -0.21 * scale;
    calf.castShadow = true;
    shin.add(calf);

    leg.add(thigh, shin);
    return { leg, shin, thigh, calf };
  };
  const leftLegData = makeLeg(-0.13);
  const rightLegData = makeLeg(0.13);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.21 * scale, 0.16 * scale, 0.56 * scale, 12), bodyMat);
  torso.scale.set(1.25, 1, 0.78);
  torso.position.y = 1.18 * scale;
  torso.castShadow = true;

  if (type === 'brute' || isBoss || type === 'veil_trooper') {
    const chestPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.23 * scale, 0.18 * scale, 0.36 * scale, 10), armorMat);
    chestPlate.scale.set(1.26, 1, 0.86);
    chestPlate.position.y = 0.06 * scale;
    torso.add(chestPlate);
  }

  if (isBoss) {
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.22 * scale, 0),
      new THREE.MeshStandardMaterial({ color: 0xff2222, emissive: 0xdc2626, emissiveIntensity: 2.2 }),
    );
    core.position.set(0, 0.06 * scale, 0.18 * scale);
    torso.add(core);
  }

  const makeArm = (xOffset: number) => {
    const arm = new THREE.Group();
    arm.position.set(xOffset * scale, 1.42 * scale, 0);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.068 * scale, 0.055 * scale, 0.28 * scale, 10), skinMat);
    upper.position.y = -0.14 * scale;
    upper.castShadow = true;

    const forearm = new THREE.Group();
    forearm.position.y = -0.28 * scale;
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.054 * scale, 0.044 * scale, 0.27 * scale, 10), skinMat);
    lower.position.y = -0.13 * scale;
    lower.castShadow = true;
    forearm.add(lower);

    arm.add(upper, forearm);
    if (isBoss || type === 'brute') {
      const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.11 * scale, 10, 8), armorMat);
      arm.add(pauldron);
    }
    return { arm, forearm, upper, lower };
  };
  const leftArmData = makeArm(-0.3);
  const rightArmData = makeArm(0.3);

  const weaponMount = new THREE.Group();
  weaponMount.position.set(0, -0.26 * scale, 0.1 * scale);
  rightArmData.forearm.add(weaponMount);
  if (type === 'raider' || type === 'veil_trooper') {
    weaponMount.add(createWeaponMesh(type === 'veil_trooper' ? 'veil_plasma' : 'm4a1_rifle'));
  }

  const muzzleFlash = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 6, 6),
    new THREE.MeshBasicMaterial({ color: 0xf59e0b }),
  );
  muzzleFlash.visible = false;
  weaponMount.add(muzzleFlash);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.54 * scale, 0);
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.132 * scale, 12, 10), skinMat);
  headMesh.scale.set(0.92, 1.08, 1.0);
  headMesh.position.y = 0.09 * scale;
  headMesh.castShadow = true;

  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.02 * scale, 6, 6), eyeMat);
  eyeL.position.set(-0.045 * scale, 0.105 * scale, 0.115 * scale);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.045 * scale;
  headGroup.add(headMesh, eyeL, eyeR);

  if (type === 'veil_trooper' || type === 'brute') {
    const helm = new THREE.Mesh(
      new THREE.SphereGeometry(0.145 * scale, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
      armorMat,
    );
    helm.position.y = 0.11 * scale;
    headGroup.add(helm);
  }

  bodyGroup.add(
    leftLegData.leg,
    rightLegData.leg,
    torso,
    leftArmData.arm,
    rightArmData.arm,
    headGroup,
  );

  return {
    root,
    bodyGroup,
    leftLeg: leftLegData.leg,
    leftShin: leftLegData.shin,
    rightLeg: rightLegData.leg,
    rightShin: rightLegData.shin,
    leftArm: leftArmData.arm,
    leftForearm: leftArmData.forearm,
    rightArm: rightArmData.arm,
    rightForearm: rightArmData.forearm,
    torso,
    headGroup,
    weaponMount,
    muzzleFlash,
    hitBodyMeshes: [torso, leftLegData.thigh, leftLegData.calf, rightLegData.thigh, rightLegData.calf, leftArmData.upper, rightArmData.upper],
    hitHeadMeshes: [headGroup, headMesh],
  };
}

export function createVehicleMesh(
  type: VehicleType,
  paintColor: string,
  shadowTex?: THREE.Texture,
): { group: THREE.Group; chassis: THREE.Group; wheels: THREE.Mesh[] } {
  const group = new THREE.Group();
  const chassis = new THREE.Group();
  group.add(chassis);
  const wheels: THREE.Mesh[] = [];

  const bodyMat = new THREE.MeshStandardMaterial({ color: paintColor, roughness: 0.36, metalness: 0.5 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.72, metalness: 0.35 });
  const interiorMat = new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.85, metalness: 0.1 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.08,
    metalness: 0.85,
    transparent: true,
    opacity: 0.42,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x141518, roughness: 0.88, metalness: 0.05 });
  const headLightMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfde68a, emissiveIntensity: 1.6 });
  const tailLightMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.3 });

  if (shadowTex) {
    const sh = new THREE.Mesh(
      new THREE.PlaneGeometry(type === 'motorcycle' ? 2.2 : 3.6, type === 'motorcycle' ? 3.2 : 5.4),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.65 }),
    );
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.03;
    group.add(sh);
  }

  const addWheel = (x: number, y: number, z: number, radius: number, width: number) => {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 18), tireMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(x, y, z);
    wheel.castShadow = true;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width + 0.02, 10), frameMat);
    wheel.add(rim);
    group.add(wheel);
    wheels.push(wheel);
  };

  if (type === 'motorcycle') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.32, 1.5), frameMat);
    frame.position.set(0, 0.52, 0);
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 0.58), bodyMat);
    tank.position.set(0, 0.78, 0.22);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.62), interiorMat);
    seat.position.set(0, 0.76, -0.32);
    const fork = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.68, 0.12), frameMat);
    fork.position.set(0, 0.68, 0.72);
    fork.rotation.x = -0.32;
    const bars = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.72, 8), frameMat);
    bars.rotation.z = Math.PI / 2;
    bars.position.set(0, 1.0, 0.58);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.1), headLightMat);
    lamp.position.set(0, 0.86, 0.86);
    addWheel(0, 0.38, 0.85, 0.38, 0.2);
    addWheel(0, 0.38, -0.82, 0.38, 0.24);
    chassis.add(frame, tank, seat, fork, bars, lamp);
    return { group, chassis, wheels };
  }

  if (type === 'armored') {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.05, 4.9), bodyMat);
    hull.position.set(0, 1.05, 0);
    hull.castShadow = true;
    const upper = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.68, 3.3), bodyMat);
    upper.position.set(0, 1.85, -0.2);
    upper.castShadow = true;
    const slit = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.22, 0.1), glassMat);
    slit.position.set(0, 1.86, 1.46);
    const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.75, 0.42, 10), frameMat);
    turret.position.set(0, 2.38, -0.25);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.75, 10), frameMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 2.38, 0.85);
    const bullbar = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.45, 0.26), frameMat);
    bullbar.position.set(0, 0.76, 2.52);
    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.08), headLightMat);
    hlL.position.set(-0.78, 1.15, 2.46);
    const hlR = hlL.clone();
    hlR.position.x = 0.78;
    chassis.add(hull, upper, slit, turret, barrel, bullbar, hlL, hlR);
    addWheel(-1.18, 0.56, 1.55, 0.56, 0.42);
    addWheel(1.18, 0.56, 1.55, 0.56, 0.42);
    addWheel(-1.18, 0.56, -1.55, 0.56, 0.42);
    addWheel(1.18, 0.56, -1.55, 0.56, 0.42);
    return { group, chassis, wheels };
  }

  // Nomad 4x4 Tactical Jeep with Visible Cabin Seats, Steering Wheel, Exhaust & Lightbar
  const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.68, 4.25), bodyMat);
  lowerBody.position.set(0, 0.82, 0);
  lowerBody.castShadow = true;

  const cabinRoof = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.1, 2.25), bodyMat);
  cabinRoof.position.set(0, 1.9, -0.35);
  cabinRoof.castShadow = true;

  // Pillars
  [
    [-0.84, 0.7],
    [0.84, 0.7],
    [-0.84, -1.38],
    [0.84, -1.38],
  ].forEach(([px, pz]) => {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.75, 0.1), frameMat);
    pillar.position.set(px, 1.5, pz);
    chassis.add(pillar);
  });

  // Interior Driver & Passenger Seats + Steering Wheel
  const seatL = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.55, 0.45), interiorMat);
  seatL.position.set(-0.44, 1.32, -0.22);
  const seatR = seatL.clone();
  seatR.position.x = 0.44;
  const steer = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 6, 12), frameMat);
  steer.position.set(-0.44, 1.36, 0.35);
  steer.rotation.x = 0.35;

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.56, 0.06), glassMat);
  windshield.position.set(0, 1.54, 0.78);
  windshield.rotation.x = -0.2;

  const roofRack = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.08, 2.0), frameMat);
  roofRack.position.set(0, 1.98, -0.35);

  const lightbar = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.1, 0.12), headLightMat);
  lightbar.position.set(0, 2.0, 0.65);

  const bullbar = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.36, 0.22), frameMat);
  bullbar.position.set(0, 0.74, 2.18);

  const spareWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.24, 14), tireMat);
  spareWheel.rotation.x = Math.PI / 2;
  spareWheel.position.set(0, 1.15, -2.22);

  const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.08), headLightMat);
  hlL.position.set(-0.68, 0.96, 2.14);
  const hlR = hlL.clone();
  hlR.position.x = 0.68;

  const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.08), tailLightMat);
  tlL.position.set(-0.72, 0.95, -2.14);
  const tlR = tlL.clone();
  tlR.position.x = 0.72;

  chassis.add(
    lowerBody,
    cabinRoof,
    seatL,
    seatR,
    steer,
    windshield,
    roofRack,
    lightbar,
    bullbar,
    spareWheel,
    hlL,
    hlR,
    tlL,
    tlR,
  );
  addWheel(-1.02, 0.46, 1.35, 0.46, 0.34);
  addWheel(1.02, 0.46, 1.35, 0.46, 0.34);
  addWheel(-1.02, 0.46, -1.35, 0.46, 0.34);
  addWheel(1.02, 0.46, -1.35, 0.46, 0.34);
  return { group, chassis, wheels };
}

export function createLootCrateMesh(crateTex: THREE.Texture): THREE.Group {
  const group = new THREE.Group();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.65, 0.65),
    new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.65, metalness: 0.25 }),
  );
  box.position.y = 0.325;
  box.castShadow = true;
  box.receiveShadow = true;

  const lid = new THREE.Mesh(
    new THREE.BoxGeometry(1.0, 0.1, 0.7),
    new THREE.MeshStandardMaterial({ color: 0x222629, roughness: 0.5, metalness: 0.5 }),
  );
  lid.position.y = 0.66;

  const beacon = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.06, 0.24),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 1.6 }),
  );
  beacon.position.y = 0.73;

  group.add(box, lid, beacon);
  return group;
}

export function createCampfireMesh(): { group: THREE.Group; light: THREE.PointLight; flame: THREE.Mesh } {
  const group = new THREE.Group();
  const logMat = new THREE.MeshStandardMaterial({ color: 0x3b281c, roughness: 0.9 });
  for (let i = 0; i < 5; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.9, 6), logMat);
    log.rotation.z = Math.PI / 2.4;
    log.rotation.y = (i * Math.PI * 2) / 5;
    log.position.y = 0.14;
    group.add(log);
  }
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.24, 0.65, 7),
    new THREE.MeshBasicMaterial({ color: 0xff7b00 }),
  );
  flame.position.y = 0.38;
  group.add(flame);

  const light = new THREE.PointLight(0xff7b29, 3.2, 16, 1.8);
  light.position.y = 0.8;
  group.add(light);

  return { group, light, flame };
}

export function createStructureMesh(
  type: 'shelter' | 'watchtower' | 'turret_barricade' | 'campfire',
): { group: THREE.Group; turretHead?: THREE.Group; light?: THREE.PointLight; flame?: THREE.Mesh } {
  if (type === 'campfire') {
    return createCampfireMesh();
  }

  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c4430, roughness: 0.85, metalness: 0.05 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.42, metalness: 0.65 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x29323c, roughness: 0.55, metalness: 0.45 });

  if (type === 'shelter') {
    const floor = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.2, 4.2), woodMat);
    floor.position.y = 0.1;
    floor.receiveShadow = true;

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(4.0, 2.7, 0.22), woodMat);
    backWall.position.set(0, 1.45, -1.95);
    backWall.castShadow = true;

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.7, 4.0), woodMat);
    leftWall.position.set(-1.95, 1.45, 0);
    leftWall.castShadow = true;

    const rightWall = leftWall.clone();
    rightWall.position.x = 1.95;

    const roof = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.22, 4.6), roofMat);
    roof.position.y = 2.9;
    roof.rotation.x = 0.08;
    roof.castShadow = true;

    const cot = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.35, 0.9), steelMat);
    cot.position.set(-0.7, 0.38, -1.2);

    const lantern = new THREE.PointLight(0xfbbf24, 2.4, 14, 1.6);
    lantern.position.set(0, 2.5, 0);

    group.add(floor, backWall, leftWall, rightWall, roof, cot, lantern);
    return { group, light: lantern };
  }

  if (type === 'watchtower') {
    [
      [-1.1, -1.1],
      [1.1, -1.1],
      [-1.1, 1.1],
      [1.1, 1.1],
    ].forEach(([px, pz]) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 4.4, 0.22), woodMat);
      post.position.set(px, 2.2, pz);
      post.castShadow = true;
      group.add(post);
    });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.22, 2.8), woodMat);
    deck.position.y = 2.9;
    deck.castShadow = true;

    // Ladder rungs on front (+Z) side
    for (let i = 0; i < 6; i++) {
      const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.6, 6), steelMat);
      rung.rotation.z = Math.PI / 2;
      rung.position.set(0, 0.4 + i * 0.45, 1.38);
      group.add(rung);
    }

    const railBack = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.6, 0.14), steelMat);
    railBack.position.set(0, 3.25, -1.35);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.2, 1.1, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 4.95;
    group.add(deck, railBack, roof);
    return { group };
  }

  // turret_barricade
  const wall = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.35, 0.7), steelMat);
  wall.position.y = 0.675;
  wall.castShadow = true;

  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 0.55, 8), steelMat);
  pedestal.position.y = 1.6;

  const turretHead = new THREE.Group();
  turretHead.position.y = 1.95;
  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.34, 0.65), roofMat);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 8), steelMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0, 0.55);
  const sensor = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0x10b981 }),
  );
  sensor.position.set(0, 0.22, 0.15);
  turretHead.add(housing, barrel, sensor);

  group.add(wall, pedestal, turretHead);
  return { group, turretHead };
}

export function createNpcMesh(role: string, shadowTex?: THREE.Texture): THREE.Group {
  const custom: CharacterCustomization = {
    gender: role.includes('Medic') || role.includes('Tech') ? 'female' : 'male',
    facePreset: 1,
    hairStyle: 2,
    skinTone: '#d4a373',
    armorColor: role.includes('Medic') ? '#0f766e' : '#3f6212',
    backpackStyle: 'compact',
    helmetOn: false,
  };
  const rig = createPlayerRig(custom, shadowTex);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.65, 0.82, 20),
    new THREE.MeshBasicMaterial({ color: 0x10b981, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  rig.root.add(ring);

  const marker = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.16, 0),
    new THREE.MeshBasicMaterial({ color: 0x34d399 }),
  );
  marker.position.y = 2.18;
  rig.root.add(marker);
  return rig.root;
}

export function createIntelMesh(): THREE.Group {
  const group = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.1, 0.42),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.7 }),
  );
  base.position.y = 0.06;
  const screen = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.04, 0.3),
    new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 1.8 }),
  );
  screen.position.y = 0.12;
  const halo = new THREE.PointLight(0x06b6d4, 1.5, 6);
  halo.position.y = 0.5;
  group.add(base, screen, halo);
  return group;
}

export function createHelicopterMesh(): { group: THREE.Group; rotor: THREE.Group } {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2b343b, roughness: 0.4, metalness: 0.55 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.12,
    metalness: 0.85,
    transparent: true,
    opacity: 0.55,
  });

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.7, 4.8), bodyMat);
  cabin.position.y = 1.65;
  cabin.castShadow = true;

  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.2, 1.6), glassMat);
  cockpit.position.set(0, 1.45, 2.55);
  cockpit.rotation.x = 0.35;

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.65, 4.6), bodyMat);
  tail.position.set(0, 1.9, -4.4);
  tail.castShadow = true;

  const skidL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4.6, 8), bodyMat);
  skidL.rotation.x = Math.PI / 2;
  skidL.position.set(-1.15, 0.14, 0.2);
  const skidR = skidL.clone();
  skidR.position.x = 1.15;

  const rotor = new THREE.Group();
  rotor.position.set(0, 2.75, 0);
  const blade1 = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.06, 0.32), bodyMat);
  const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 8.6), bodyMat);
  rotor.add(blade1, blade2);

  group.add(cabin, cockpit, tail, skidL, skidR, rotor);
  return { group, rotor };
}
