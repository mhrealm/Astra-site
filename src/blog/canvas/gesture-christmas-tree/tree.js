import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { THEMES } from './themes.js'

const TREE_BASE_Y = -4.5
const TREE_HEIGHT = 10.0
const TREE_RADIUS = 4.3

function rand(min, max) {
  return min + Math.random() * (max - min)
}

function makeGlowTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const ctx = c.getContext('2d')
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128)
  g.addColorStop(0, inner)
  g.addColorStop(0.25, 'rgba(255,255,255,0.45)')
  g.addColorStop(1, outer)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 256, 256)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function makeHeartTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')
  ctx.translate(64, 64)
  ctx.scale(1.0, 1.0)
  ctx.beginPath()
  ctx.moveTo(0, 42)
  ctx.bezierCurveTo(-58, 2, -56, -46, -26, -46)
  ctx.bezierCurveTo(-10, -46, -3, -36, 0, -30)
  ctx.bezierCurveTo(3, -36, 10, -46, 26, -46)
  ctx.bezierCurveTo(56, -46, 58, 2, 0, 42)
  ctx.closePath()
  const g = ctx.createLinearGradient(0, -46, 0, 44)
  g.addColorStop(0, 'rgba(255,225,246,1)')
  g.addColorStop(0.45, 'rgba(255,130,214,1)')
  g.addColorStop(1, 'rgba(255,80,175,1)')
  ctx.fillStyle = g
  ctx.shadowColor = 'rgba(255,120,210,0.8)'
  ctx.shadowBlur = 10
  ctx.fill()
  ctx.shadowBlur = 0
  // 高光
  ctx.fillStyle = 'rgba(255,255,255,0.7)'
  ctx.beginPath()
  ctx.ellipse(-22, -26, 9, 5, -0.5, 0, Math.PI * 2)
  ctx.fill()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

const FOLIAGE_VERT = /* glsl */ `
  attribute vec3 aChaos;
  attribute float aSeed;
  attribute float aMix;
  attribute float aSize;
  uniform float uTime;
  uniform float uMorph;
  uniform float uSpread;
  uniform float uPixelRatio;
  varying float vMix;
  varying float vGlow;

  void main() {
    float m = clamp((uMorph - aSeed * 0.32) / 0.68, 0.0, 1.0);
    m = m * m * (3.0 - 2.0 * m);

    float swirl = m * (1.0 - m) * 7.0 + m * aSeed * 4.0;
    float cs = cos(swirl);
    float sn = sin(swirl);
    vec3 chaos = aChaos;
    chaos.xz = mat2(cs, -sn, sn, cs) * chaos.xz;
    vec3 chaosPos = chaos * uSpread + vec3(
      sin(uTime * 0.35 + aSeed * 31.0) * 0.7,
      cos(uTime * 0.28 + aSeed * 17.0) * 0.7,
      sin(uTime * 0.31 + aSeed * 23.0) * 0.7
    );

    vec3 treePos = position;
    float breathe = sin(uTime * 1.3 + treePos.y * 0.9) * 0.022;
    treePos.xz *= (1.0 + breathe);
    treePos.y += sin(uTime * 1.7 + aSeed * 40.0) * 0.02;

    vec3 p = mix(treePos, chaosPos, m);
    vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float twinkle = 0.78 + 0.25 * sin(uTime * 3.2 + aSeed * 80.0);
    gl_PointSize = aSize * uPixelRatio * twinkle * (115.0 / max(-mvPosition.z, 1.0));
    vGlow = twinkle;
    vMix = aMix;
  }
`

const FOLIAGE_FRAG = /* glsl */ `
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec3 uColorC;
  uniform float uTime;
  varying float vMix;
  varying float vGlow;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv) * 2.0;
    if (d > 1.0) discard;
    float mixV = clamp(vMix + sin(uTime * 0.6 + vMix * 18.0) * 0.06, 0.0, 1.0);
    vec3 col = mix(uColorA, uColorB, smoothstep(0.15, 0.85, mixV));
    float glow = exp(-d * d * 5.0);
    float core = exp(-d * d * 28.0);
    if (vMix > 0.9) {
      // 螺旋灯带：高亮发光，触发辉光
      vec3 lamp = mix(uColorB, uColorC, 0.55);
      gl_FragColor = vec4(lamp * (glow * 0.4 + core * 1.8), 1.0);
    } else {
      gl_FragColor = vec4(col * (glow * 0.11 + core * 0.21) * vGlow, 1.0);
    }
  }
`

const SNOW_VERT = /* glsl */ `
  attribute float aSeed;
  uniform float uTime;
  uniform float uPixelRatio;
  varying float vAlpha;
  void main() {
    vec3 p = position;
    float speed = 1.4 + aSeed * 2.2;
    p.y = 16.0 - mod(16.0 - position.y + uTime * speed, 28.0);
    p.x += sin(uTime * 0.7 + aSeed * 50.0 + position.y) * 1.2;
    p.z += cos(uTime * 0.5 + aSeed * 30.0) * 0.8;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = (0.9 + aSeed * 1.2) * uPixelRatio * (50.0 / max(-mv.z, 1.0));
    vAlpha = 0.35 + aSeed * 0.45;
  }
`

const SNOW_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    float a = smoothstep(1.0, 0.25, d) * vAlpha * uOpacity;
    gl_FragColor = vec4(uColor, a);
  }
`

const SKY_VERT = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vWorld = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const SKY_FRAG = /* glsl */ `
  uniform vec3 uTop;
  uniform vec3 uMid;
  uniform vec3 uBottom;
  uniform vec3 uAuroraA;
  uniform vec3 uAuroraB;
  uniform float uTime;
  varying vec3 vWorld;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p *= 2.03;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorld);
    float h = dir.y;
    vec3 base = mix(uBottom, uMid, smoothstep(-0.35, 0.15, h));
    base = mix(base, uTop, smoothstep(0.1, 0.85, h));

    // 极光帘幕
    float angle = atan(dir.z, dir.x);
    vec2 uv = vec2(angle * 2.2, h * 3.0);
    float n1 = fbm(uv + vec2(uTime * 0.06, uTime * 0.03));
    float n2 = fbm(uv * 1.7 - vec2(uTime * 0.045, 0.0));
    float curtain1 = exp(-pow((h - (0.22 + (n1 - 0.5) * 0.35)) * 6.5, 2.0));
    float curtain2 = exp(-pow((h - (0.38 + (n2 - 0.5) * 0.4)) * 7.5, 2.0));
    float rays = pow(0.5 + 0.5 * sin(angle * 48.0 + n1 * 12.0 + uTime * 0.25), 3.0);

    vec3 aurora = uAuroraA * curtain1 * (0.35 + rays * 0.85) + uAuroraB * curtain2 * (0.3 + rays * 0.7);
    vec3 col = base + aurora * 0.25;
    gl_FragColor = vec4(col, 1.0);
  }
`

export class ChristmasTreeScene {
  constructor(container, callbacks = {}) {
    this.container = container
    this.callbacks = callbacks
    this.themeIndex = 0
    this.theme = THEMES[0]
    this.isMobile =
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || window.innerWidth < 768

    this.morph = 0 // 当前展开度
    this.morphTarget = 0 // 目标展开度
    this.spread = 1.0
    this.spreadTarget = 1.0
    this.autoRotate = true
    this.snowHeavy = false
    this.snowOpacity = 0.55
    this.snowOpacityTarget = 0.55

    this.orbitTheta = 0.35
    this.orbitPhi = 1.28 // 与 y 轴夹角
    const baseR = Math.min(34, 18.5 * Math.max(1, 0.88 / (window.innerWidth / window.innerHeight)))
    this.baseRadius = baseR
    this.orbitRadius = baseR
    this.targetTheta = 0.35
    this.targetPhi = 1.28
    this.targetRadius = baseR
    this.lookTarget = new THREE.Vector3(0, 0.8, 0)

    this.photos = []
    this.grabbedPhoto = null
    this.lastGrabbedPhoto = null
    this.photoQueue = []
    this.heartRainUntil = 0
    this.hearts = []
    this.clock = new THREE.Clock()
    this.elapsed = 0

    this._initRenderer()
    this._initScene()
    this._initLights()
    this._initSky()
    this._initFoliage()
    this._initStar()
    this._initOrnaments()
    this._initGround()
    this._initSnow()
    this._initHearts()
    this._initPost()
    this.setTheme(0)

    window.addEventListener('resize', () => this.resize())
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.isMobile ? 1.25 : 2))
    this.renderer.setSize(window.innerWidth, window.innerHeight)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 0.95
    this.renderer.domElement.classList.add('webgl')
    this.container.appendChild(this.renderer.domElement)
  }

  _initScene() {
    this.scene = new THREE.Scene()
    this.camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 200)
    this.camera.position.set(0, 2, 18.5)
    this.world = new THREE.Group() // 整体可旋转容器
    this.scene.add(this.world)
  }

  _initLights() {
    this.ambient = new THREE.AmbientLight(0x8fb8ff, 0.9)
    this.scene.add(this.ambient)
    this.keyLight = new THREE.DirectionalLight(0xd8f2ff, 2.2)
    this.keyLight.position.set(6, 12, 8)
    this.scene.add(this.keyLight)
    this.pinkLight = new THREE.PointLight(0xff8fe0, 22, 40)
    this.pinkLight.position.set(-8, 2, 7)
    this.scene.add(this.pinkLight)
    this.blueLight = new THREE.PointLight(0x6fd8ff, 24, 40)
    this.blueLight.position.set(8, -2, -6)
    this.scene.add(this.blueLight)
  }

  _initSky() {
    this.skyUniforms = {
      uTop: { value: new THREE.Color('#03081a') },
      uMid: { value: new THREE.Color('#0b1e3d') },
      uBottom: { value: new THREE.Color('#1b1038') },
      uAuroraA: { value: new THREE.Color('#4be1ff') },
      uAuroraB: { value: new THREE.Color('#ff7edb') },
      uTime: { value: 0 },
    }
    const skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
    })
    const sky = new THREE.Mesh(new THREE.SphereGeometry(90, 48, 32), skyMat)
    sky.renderOrder = -10
    this.scene.add(sky)

    // 远景星空
    const starCount = 2200
    const pos = new Float32Array(starCount * 3)
    for (let i = 0; i < starCount; i++) {
      const r = rand(60, 82)
      const theta = rand(0, Math.PI * 2)
      const phi = Math.acos(rand(-0.4, 1))
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta)
      pos[i * 3 + 1] = r * Math.cos(phi)
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    this.starfield = new THREE.Points(
      g,
      new THREE.PointsMaterial({
        color: 0xd8ecff,
        size: 0.16,
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
      }),
    )
    this.scene.add(this.starfield)
  }

  _initFoliage() {
    const count = 38000
    const target = new Float32Array(count * 3)
    const chaos = new Float32Array(count * 3)
    const seed = new Float32Array(count)
    const mixArr = new Float32Array(count)
    const size = new Float32Array(count)
    const tiers = 15

    for (let i = 0; i < count; i++) {
      let x, y, z, mixV
      if (i < count * 0.86) {
        // 分层裙摆树冠
        const t = 0.015 + Math.pow(Math.random(), 1.12) * 0.965
        const tierIdx = Math.floor(t * tiers)
        const local = (t * tiers) % 1
        // 每层形成小裙摆弧度
        const tierBase = 1 - tierIdx / tiers
        const skirt = Math.pow(local, 0.6)
        const r = tierBase * TREE_RADIUS * (0.38 + 0.62 * skirt)
        const angle = Math.random() * Math.PI * 2 + tierIdx * 0.6
        const jitter = 0.88 + Math.random() * 0.2
        const spreadR = r * jitter + rand(0.02, 0.24)
        x = Math.cos(angle) * spreadR
        z = Math.sin(angle) * spreadR
        y = TREE_BASE_Y + t * TREE_HEIGHT + (Math.random() - 0.5) * 0.16
        mixV = Math.min(1, Math.max(0, 1 - skirt * 0.8 + (Math.random() - 0.5) * 0.5))
      } else if (i < count * 0.91) {
        // 螺旋灯带（5 条）
        const strand = i % 5
        const t = ((i - count * 0.86) / (count * 0.05)) % 1
        const angle = t * Math.PI * 2 * 4.2 + (strand * Math.PI * 2) / 5
        const r = (1 - t) * TREE_RADIUS * 1.02 + 0.06
        x = Math.cos(angle) * r + rand(-0.08, 0.08)
        z = Math.sin(angle) * r + rand(-0.08, 0.08)
        y = TREE_BASE_Y + t * (TREE_HEIGHT - 0.3) + rand(-0.06, 0.06)
        mixV = 0.96 // 高亮灯带
      } else {
        // 树冠星尘薄雾
        const t = Math.random()
        const r = (1 - t) * (TREE_RADIUS + rand(0.2, 1.8))
        const angle = Math.random() * Math.PI * 2
        x = Math.cos(angle) * r
        z = Math.sin(angle) * r
        y = TREE_BASE_Y + t * TREE_HEIGHT + rand(-0.3, 0.3)
        mixV = Math.random() * 0.6
      }

      target[i * 3] = x
      target[i * 3 + 1] = y
      target[i * 3 + 2] = z

      // 混沌星云坐标：旋臂球壳
      const arm = i % 3
      const rad = Math.pow(Math.random(), 0.6) * 12.5 + 2.5
      const theta = arm * ((Math.PI * 2) / 3) + rad * 0.32 + rand(-0.45, 0.45)
      const elev = rand(-0.55, 0.65)
      chaos[i * 3] = Math.cos(theta) * rad * Math.cos(elev)
      chaos[i * 3 + 1] = Math.sin(elev) * rad * 0.72 + rand(-1.2, 1.2)
      chaos[i * 3 + 2] = Math.sin(theta) * rad * Math.cos(elev)

      seed[i] = Math.random()
      mixArr[i] = mixV
      size[i] = mixV > 0.95 ? rand(1.05, 1.6) : rand(0.65, 1.35)
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(target, 3))
    geo.setAttribute('aChaos', new THREE.BufferAttribute(chaos, 3))
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    geo.setAttribute('aMix', new THREE.BufferAttribute(mixArr, 1))
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1))

    this.foliageUniforms = {
      uTime: { value: 0 },
      uMorph: { value: 0 },
      uSpread: { value: 1 },
      uPixelRatio: { value: this.renderer.getPixelRatio() },
      uColorA: { value: new THREE.Color() },
      uColorB: { value: new THREE.Color() },
      uColorC: { value: new THREE.Color() },
    }

    const mat = new THREE.ShaderMaterial({
      vertexShader: FOLIAGE_VERT,
      fragmentShader: FOLIAGE_FRAG,
      uniforms: this.foliageUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })

    this.foliage = new THREE.Points(geo, mat)
    this.foliage.frustumCulled = false
    this.world.add(this.foliage)
  }

  _initStar() {
    this.starGroup = new THREE.Group()
    const shape = new THREE.Shape()
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 0.85 : 0.35
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2
      const x = Math.cos(a) * r
      const y = Math.sin(a) * r
      if (i === 0) shape.moveTo(x, y)
      else shape.lineTo(x, y)
    }
    shape.closePath()
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.2,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.06,
      bevelSegments: 2,
    })
    geo.center()
    this.starMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.35, 1.15, 1.3) })
    const starMesh = new THREE.Mesh(geo, this.starMat)
    const starMesh2 = new THREE.Mesh(geo, this.starMat)
    starMesh2.rotation.y = Math.PI / 2
    this.starGroup.add(starMesh, starMesh2)

    const glowTex = makeGlowTexture()
    this.starHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xffb8ec,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        opacity: 0.95,
      }),
    )
    this.starHalo.scale.set(2.3, 2.3, 1)
    this.starGroup.add(this.starHalo)

    this.starGroup.position.set(0, TREE_BASE_Y + TREE_HEIGHT + 1.15, 0)
    this.world.add(this.starGroup)
  }

  _initOrnaments() {
    this.dummy = new THREE.Object3D()
    const tmpColor = new THREE.Color()

    // 彩球
    this.baubleCount = 200
    const bGeo = new THREE.SphereGeometry(1, 20, 16)
    const bMat = new THREE.MeshStandardMaterial({ metalness: 0.65, roughness: 0.2 })
    this.baubles = new THREE.InstancedMesh(bGeo, bMat, this.baubleCount)
    this.baubleData = []
    for (let i = 0; i < this.baubleCount; i++) {
      const t = Math.pow(Math.random(), 0.85) * 0.94 + 0.02
      const angle = Math.random() * Math.PI * 2
      const r = (1 - t) * TREE_RADIUS * 1.03
      const tx = Math.cos(angle) * r
      const ty = TREE_BASE_Y + t * TREE_HEIGHT
      const tz = Math.sin(angle) * r

      const cr = rand(5.5, 11.5)
      const ct = rand(0, Math.PI * 2)
      const cp = rand(-0.9, 0.9)
      const cx = Math.cos(ct) * cr * Math.cos(cp)
      const cy = Math.sin(cp) * cr * 0.8
      const cz = Math.sin(ct) * cr * Math.cos(cp)

      this.baubleData.push({
        target: new THREE.Vector3(tx, ty, tz),
        chaos: new THREE.Vector3(cx, cy, cz),
        scale: rand(0.1, 0.19),
        seed: Math.random(),
        colorIdx: i % 5,
      })
      this.baubles.setColorAt(i, tmpColor.set('#8fe4ff'))
    }
    this.baubles.instanceColor.needsUpdate = true
    this.world.add(this.baubles)

    // 环绕灯珠
    this.beadCount = 320
    const lGeo = new THREE.SphereGeometry(0.045, 8, 6)
    this.beadMat = new THREE.MeshBasicMaterial({ color: 0xffe6fa })
    this.beads = new THREE.InstancedMesh(lGeo, this.beadMat, this.beadCount)
    this.beadData = []
    for (let i = 0; i < this.beadCount; i++) {
      const t = i / this.beadCount
      const angle = t * Math.PI * 2 * 7
      const r = (1 - t) * (TREE_RADIUS + 0.25)
      this.beadData.push({
        target: new THREE.Vector3(
          Math.cos(angle) * r,
          TREE_BASE_Y + t * TREE_HEIGHT,
          Math.sin(angle) * r,
        ),
        chaos: new THREE.Vector3(rand(-11, 11), rand(-8, 9), rand(-11, 11)),
        seed: Math.random(),
      })
    }
    this.world.add(this.beads)
  }

  _initGround() {
    this.groundGroup = new THREE.Group()
    const ringGeo = new THREE.TorusGeometry(5.4, 0.03, 12, 160)
    this.ringMat = new THREE.MeshBasicMaterial({
      color: 0x7fe3ff,
      transparent: true,
      opacity: 0.85,
    })
    const ring = new THREE.Mesh(ringGeo, this.ringMat)
    ring.rotation.x = Math.PI / 2
    this.groundGroup.add(ring)

    const ring2 = new THREE.Mesh(
      new THREE.TorusGeometry(6.1, 0.015, 8, 160),
      new THREE.MeshBasicMaterial({ color: 0xff9fe5, transparent: true, opacity: 0.4 }),
    )
    ring2.rotation.x = Math.PI / 2
    this.groundGroup.add(ring2)
    this.ring2 = ring2

    const glowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 18),
      new THREE.MeshBasicMaterial({
        map: makeGlowTexture(),
        color: 0x2a6ea8,
        transparent: true,
        opacity: 0.14,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    )
    glowPlane.rotation.x = -Math.PI / 2
    glowPlane.position.y = -0.06
    this.groundGroup.add(glowPlane)
    this.groundGlow = glowPlane

    this.groundGroup.position.y = TREE_BASE_Y - 0.25
    this.world.add(this.groundGroup)
  }

  _initSnow() {
    const count = 4200
    const pos = new Float32Array(count * 3)
    const seed = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      pos[i * 3] = rand(-26, 26)
      pos[i * 3 + 1] = rand(-12, 16)
      pos[i * 3 + 2] = rand(-26, 26)
      seed[i] = Math.random()
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    this.snowUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: this.renderer.getPixelRatio() },
      uColor: { value: new THREE.Color('#d8f4ff') },
      uOpacity: { value: 0.55 },
    }
    const mat = new THREE.ShaderMaterial({
      vertexShader: SNOW_VERT,
      fragmentShader: SNOW_FRAG,
      uniforms: this.snowUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    })
    this.snow = new THREE.Points(geo, mat)
    this.snow.frustumCulled = false
    this.scene.add(this.snow)
  }

  _initHearts() {
    this.heartMax = 800
    const pos = new Float32Array(this.heartMax * 3)
    const alpha = new Float32Array(this.heartMax)
    const size = new Float32Array(this.heartMax)
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1))
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1))
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTex: { value: makeHeartTexture() },
        uPixelRatio: { value: this.renderer.getPixelRatio() },
      },
      vertexShader: /* glsl */ `
        attribute float aAlpha;
        attribute float aSize;
        uniform float uPixelRatio;
        varying float vAlpha;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aSize * uPixelRatio * (200.0 / max(-mv.z, 1.0));
          vAlpha = aAlpha;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex;
        varying float vAlpha;
        void main() {
          vec4 c = texture2D(uTex, vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y));
          if (c.a < 0.02) discard;
          gl_FragColor = vec4(c.rgb * 1.05, c.a * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    })
    this.heartPoints = new THREE.Points(geo, mat)
    this.heartPoints.frustumCulled = false
    this.scene.add(this.heartPoints)
  }

  _initPost() {
    this.composer = new EffectComposer(this.renderer)
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.65,
      0.45,
      1.0,
    )
    this.composer.addPass(this.bloomPass)
    this.composer.addPass(new OutputPass())
  }

  // ---------- 照片挂饰 ----------
  _drawPolaroid(item, source, caption) {
    const { ctx, canvas } = item
    const W = canvas.width
    const H = canvas.height
    ctx.clearRect(0, 0, W, H)
    // 白色拍立得边框
    ctx.fillStyle = '#fbfcff'
    ctx.beginPath()
    ctx.roundRect(0, 0, W, H, 22)
    ctx.fill()

    // 相纸内图区域 (x=32, y=32, size=W-64, h=H-170)
    const ix = 32
    const iy = 32
    const iw = W - 64
    const ih = H - 170

    ctx.save()
    ctx.beginPath()
    ctx.roundRect(ix, iy, iw, ih, 10)
    ctx.clip()

    if (source && source.tagName === 'IMG') {
      const scale = Math.max(iw / source.width, ih / source.height)
      const dw = source.width * scale
      const dh = source.height * scale
      ctx.drawImage(source, ix + (iw - dw) / 2, iy + (ih - dh) / 2, dw, dh)
    } else {
      // 精美占位贺卡插画
      const palettes = [
        ['#173a6e', '#6cc8ff', '#ffb8ec'],
        ['#3a1658', '#b58cff', '#ffd1ef'],
        ['#0c3550', '#4ef0d0', '#c9f6ff'],
        ['#4a183c', '#ff8fcf', '#ffe3a3'],
      ]
      const pal = palettes[item.placeholderIdx % palettes.length]
      const g = ctx.createLinearGradient(ix, iy, ix + iw, iy + ih)
      g.addColorStop(0, pal[0])
      g.addColorStop(0.6, pal[1])
      g.addColorStop(1, pal[2])
      ctx.fillStyle = g
      ctx.fillRect(ix, iy, iw, ih)

      // 雪花与光斑
      for (let i = 0; i < 40; i++) {
        const sx = ix + ((item.placeholderIdx * 97 + i * 53) % iw)
        const sy = iy + ((item.placeholderIdx * 61 + i * 89) % ih)
        const sr = 2 + ((i * 7) % 6)
        ctx.fillStyle = `rgba(255,255,255,${0.25 + (i % 5) * 0.12})`
        ctx.beginPath()
        ctx.arc(sx, sy, sr, 0, Math.PI * 2)
        ctx.fill()
      }

      // 小圣诞树或爱心图案
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = '150px serif'
      const icons = ['🎄', '❄️', '🦌', '🔔', '🎁', '🌟', '💖', '⛄']
      ctx.fillText(icons[item.placeholderIdx % icons.length], ix + iw / 2, iy + ih * 0.46)

      ctx.font = '600 30px Georgia, serif'
      ctx.fillStyle = 'rgba(255,255,255,0.92)'
      ctx.fillText('Merry Christmas', ix + iw / 2, iy + ih * 0.82)
    }
    ctx.restore()

    // 底部文字
    ctx.fillStyle = '#3a4660'
    ctx.font = '500 34px "PingFang SC", "Microsoft YaHei", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const text = (caption || 'Merry Christmas ♥').slice(0, 20)
    ctx.fillText(text, W / 2, H - 66, W - 80)

    item.frontTex.needsUpdate = true
  }

  async initPhotos(manifestUrls = []) {
    const placeholderCount = 8
    for (let i = 0; i < placeholderCount; i++) {
      const canvas = document.createElement('canvas')
      canvas.width = 512
      canvas.height = 600
      const ctx = canvas.getContext('2d')
      const tex = new THREE.CanvasTexture(canvas)
      tex.colorSpace = THREE.SRGBColorSpace
      tex.anisotropy = 4

      const group = new THREE.Group()
      const geo = new THREE.PlaneGeometry(1.28, 1.5)
      const frontMat = new THREE.MeshBasicMaterial({ map: tex, color: 0xffffff })
      const front = new THREE.Mesh(geo, frontMat)
      const back = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({ color: 0xd8dee9, side: THREE.BackSide }),
      )
      group.add(front, back)
      group.userData.photoIndex = i
      this.scene.add(group)

      const item = {
        index: i,
        canvas,
        ctx,
        frontTex: tex,
        group,
        meshes: [front, back],
        caption: 'Merry Christmas ♥',
        placeholderIdx: i,
        angle: (i / placeholderCount) * Math.PI * 2,
        radius: rand(7.4, 8.8),
        baseY: rand(-1.0, 3.8),
        speed: rand(0.08, 0.14) * (i % 2 === 0 ? 1 : -1),
        pos: new THREE.Vector3(
          Math.cos((i / placeholderCount) * Math.PI * 2) * 7,
          0,
          Math.sin((i / placeholderCount) * Math.PI * 2) * 7,
        ),
        scale: 1,
      }
      this._drawPolaroid(item, null, item.caption)
      this.photos.push(item)
    }

    // 内置照片（public/photos/ 下由 manifest 指定）
    for (let i = 0; i < manifestUrls.length; i++) {
      await this.addPhotoFromUrl(manifestUrls[i], i)
    }
  }

  addPhotoFromUrl(url, slotIndex = null) {
    return new Promise((resolve) => {
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.onload = () => {
        let item = slotIndex !== null ? this.photos[slotIndex] : null
        if (!item) {
          // 优先替换占位贺卡
          item = this.photos.find((p) => !p.isRealPhoto) || null
        }
        if (!item) {
          // 新建卡片
          const canvas = document.createElement('canvas')
          canvas.width = 512
          canvas.height = 600
          const ctx = canvas.getContext('2d')
          const tex = new THREE.CanvasTexture(canvas)
          tex.colorSpace = THREE.SRGBColorSpace
          const group = new THREE.Group()
          const geo = new THREE.PlaneGeometry(1.28, 1.5)
          const front = new THREE.Mesh(
            geo,
            new THREE.MeshBasicMaterial({ map: tex, color: 0xffffff }),
          )
          const back = new THREE.Mesh(
            geo,
            new THREE.MeshBasicMaterial({ color: 0xd8dee9, side: THREE.BackSide }),
          )
          group.add(front, back)
          const idx = this.photos.length
          group.userData.photoIndex = idx
          this.scene.add(group)
          item = {
            index: idx,
            canvas,
            ctx,
            frontTex: tex,
            group,
            meshes: [front, back],
            angle: (idx / 10) * Math.PI * 2,
            radius: rand(7.6, 8.8),
            baseY: rand(-1.0, 3.8),
            speed: rand(0.08, 0.13) * (idx % 2 === 0 ? 1 : -1),
            pos: new THREE.Vector3(0, 2, 8),
            scale: 1,
          }
          this.photos.push(item)
        }
        item.isRealPhoto = true
        item.placeholderIdx = slotIndex ?? item.placeholderIdx
        this._drawPolaroid(item, img, item.caption)
        resolve(item)
      }
      img.onerror = () => resolve(null)
      img.src = url
    })
  }

  _drawNextPhoto() {
    const n = this.photos.length
    if (!n) return null
    if (n === 1) return this.photos[0]
    // 避开当前正抓着的，以及上一张刚放下的照片，确保连续两次 OK 必不相同
    const avoid = this.grabbedPhoto || this.lastGrabbedPhoto
    this.photoQueue = this.photoQueue.filter((p) => this.photos.includes(p) && p !== avoid)
    if (!this.photoQueue.length) {
      const pool = this.photos.filter((p) => p !== avoid)
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[pool[i], pool[j]] = [pool[j], pool[i]]
      }
      this.photoQueue = pool
    }
    return this.photoQueue.shift()
  }

  grabPhoto() {
    if (!this.photos.length) return
    const next = this._drawNextPhoto()
    if (!next || next === this.grabbedPhoto) return
    this.lastGrabbedPhoto = next
    this.grabbedPhoto = next
    if (this.callbacks.onPhotoGrab) this.callbacks.onPhotoGrab(true)
  }

  releasePhoto() {
    if (!this.grabbedPhoto) return
    this.lastGrabbedPhoto = this.grabbedPhoto
    this.grabbedPhoto = null
    if (this.callbacks.onPhotoGrab) this.callbacks.onPhotoGrab(false)
  }

  pickPhotoAt(clientX, clientY) {
    const rect = this.renderer.domElement.getBoundingClientRect()
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    )
    const ray = new THREE.Raycaster()
    ray.setFromCamera(ndc, this.camera)
    const meshes = this.photos.flatMap((p) => p.meshes)
    const hits = ray.intersectObjects(meshes, false)
    if (hits.length) {
      const group = hits[0].object.parent
      const photo = this.photos.find((p) => p.group === group)
      if (photo) {
        if (this.grabbedPhoto === photo) {
          this.releasePhoto()
        } else {
          this.lastGrabbedPhoto = photo
          this.grabbedPhoto = photo
          if (this.callbacks.onPhotoGrab) this.callbacks.onPhotoGrab(true)
        }
        return true
      }
    }
    if (this.grabbedPhoto) {
      this.releasePhoto()
      return true
    }
    return false
  }

  triggerHeartRain() {
    this.heartRainUntil = this.elapsed + 3.2
    // 立即从树中心迸发一波爱心
    for (let i = 0; i < 120; i++) {
      if (this.hearts.length >= this.heartMax) break
      const a = Math.random() * Math.PI * 2
      const sp = rand(3, 11)
      this.hearts.push({
        x: rand(-1, 1),
        y: rand(-1, 4),
        z: rand(-1, 1),
        vx: Math.cos(a) * sp,
        vy: rand(3, 9),
        vz: Math.sin(a) * sp,
        life: 0,
        maxLife: rand(2.6, 4.5),
        size: rand(1.0, 2.1),
        burst: true,
      })
    }
    if (this.callbacks.onHeart) this.callbacks.onHeart()
  }

  toggleSnowHeavy() {
    this.snowHeavy = !this.snowHeavy
    return this.snowHeavy
  }

  setTheme(index) {
    this.themeIndex = ((index % THEMES.length) + THEMES.length) % THEMES.length
    const t = THEMES[this.themeIndex]
    this.theme = t

    this.skyUniforms.uTop.value.set(t.bgTop)
    this.skyUniforms.uMid.value.set(t.bgMid)
    this.skyUniforms.uBottom.value.set(t.bgBottom)
    this.skyUniforms.uAuroraA.value.set(t.auroraA)
    this.skyUniforms.uAuroraB.value.set(t.auroraB)

    this.foliageUniforms.uColorA.value.set(t.foliageA)
    this.foliageUniforms.uColorB.value.set(t.foliageB)
    this.foliageUniforms.uColorC.value.set(t.foliageC)

    const c = new THREE.Color()
    this.baubleData.forEach((b, i) => {
      this.baubles.setColorAt(i, c.set(t.ornament[b.colorIdx % t.ornament.length]))
    })
    this.baubles.instanceColor.needsUpdate = true

    this.beadMat.color.set(t.light).multiplyScalar(1.7)
    this.starMat.color.set(t.foliageC).lerp(new THREE.Color('#ffffff'), 0.5).multiplyScalar(1.35)
    this.starHalo.material.color.set(t.foliageB)
    this.ringMat.color.set(t.ring)
    this.groundGlow.material.color.set(t.ring)
    this.snowUniforms.uColor.value.set(t.snow)
    this.pinkLight.color.set(t.foliageB)
    this.blueLight.color.set(t.foliageA)
    this.bloomPass.strength = t.bloomStrength * 0.72

    if (this.callbacks.onThemeChange) this.callbacks.onThemeChange(t.name, this.themeIndex)
  }

  nextTheme() {
    this.setTheme(this.themeIndex + 1)
  }

  rotateBy(dx, dy) {
    this.targetTheta -= dx * 0.006
    this.targetPhi = THREE.MathUtils.clamp(this.targetPhi - dy * 0.005, 0.55, 1.85)
  }

  zoomBy(delta) {
    this.targetRadius = THREE.MathUtils.clamp(this.targetRadius + delta, 10.5, 40)
  }

  resize() {
    const w = window.innerWidth
    const h = window.innerHeight
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(w, h)
    this.composer.setSize(w, h)
    const pr = Math.min(window.devicePixelRatio, this.isMobile ? 1.25 : 2)
    this.renderer.setPixelRatio(pr)
    this.foliageUniforms.uPixelRatio.value = pr
    this.snowUniforms.uPixelRatio.value = pr
    const baseR = Math.min(34, 18.5 * Math.max(1, 0.88 / this.camera.aspect))
    const ratio = baseR / (this.baseRadius || baseR)
    this.targetRadius = THREE.MathUtils.clamp(this.targetRadius * ratio, 10.5, 40)
    this.orbitRadius *= ratio
    this.baseRadius = baseR
  }

  update() {
    const dt = Math.min(this.clock.getDelta(), 0.05)
    this.elapsed += dt
    const time = this.elapsed

    // 平滑插值状态
    const ease = 1 - Math.exp(-dt * 3.2)
    this.morph += (this.morphTarget - this.morph) * ease
    this.spread += (this.spreadTarget - this.spread) * (1 - Math.exp(-dt * 4))

    if (this.autoRotate) this.targetTheta += dt * 0.08 * (1 + this.morph * 1.2)
    this.orbitTheta += (this.targetTheta - this.orbitTheta) * (1 - Math.exp(-dt * 7))
    this.orbitPhi += (this.targetPhi - this.orbitPhi) * (1 - Math.exp(-dt * 7))
    this.orbitRadius += (this.targetRadius - this.orbitRadius) * (1 - Math.exp(-dt * 5))

    // 相机位置（球坐标）
    const sinPhi = Math.sin(this.orbitPhi)
    this.camera.position.set(
      this.orbitRadius * sinPhi * Math.sin(this.orbitTheta),
      this.orbitRadius * Math.cos(this.orbitPhi) + this.lookTarget.y,
      this.orbitRadius * sinPhi * Math.cos(this.orbitTheta),
    )
    this.camera.lookAt(this.lookTarget)

    // 树冠 shader
    this.foliageUniforms.uTime.value = time
    this.foliageUniforms.uMorph.value = this.morph
    this.foliageUniforms.uSpread.value = this.spread
    this.skyUniforms.uTime.value = time
    this.snowUniforms.uTime.value = time

    // 雪强度平滑
    this.snowOpacityTarget = this.snowHeavy ? 0.95 : 0.42
    this.snowOpacity += (this.snowOpacityTarget - this.snowOpacity) * dt * 3
    this.snowUniforms.uOpacity.value = this.snowOpacity

    // 星星顶饰
    const starBaseY = TREE_BASE_Y + TREE_HEIGHT + 1.15
    this.starGroup.position.y = starBaseY + this.morph * 2.2 + Math.sin(time * 2) * 0.12
    this.starGroup.rotation.y = time * (0.9 + this.morph * 1.8)
    const starPulse = 1 + Math.sin(time * 4.2) * 0.08 + this.morph * 0.25
    this.starGroup.scale.setScalar(starPulse)
    this.starHalo.material.opacity = 0.26 + Math.sin(time * 3.5) * 0.06

    // 底部光环
    this.groundGroup.rotation.y = -time * 0.15
    const groundVis = 1 - this.morph * 0.85
    this.ringMat.opacity = 0.85 * groundVis
    this.ring2.material.opacity = 0.4 * groundVis
    this.groundGlow.material.opacity = 0.12 * groundVis

    // 彩球与灯珠（带各自延迟插值）
    const m = this.morph
    for (let i = 0; i < this.baubleCount; i++) {
      const b = this.baubleData[i]
      const localM = THREE.MathUtils.smoothstep(m, b.seed * 0.28, 0.72 + b.seed * 0.28)
      const x = THREE.MathUtils.lerp(b.target.x, b.chaos.x * this.spread, localM)
      const y =
        THREE.MathUtils.lerp(b.target.y, b.chaos.y * this.spread, localM) +
        Math.sin(time * 1.6 + b.seed * 30) * 0.12 * localM
      const z = THREE.MathUtils.lerp(b.target.z, b.chaos.z * this.spread, localM)
      this.dummy.position.set(x, y, z)
      this.dummy.scale.setScalar(b.scale)
      this.dummy.rotation.set(0, 0, 0)
      this.dummy.updateMatrix()
      this.baubles.setMatrixAt(i, this.dummy.matrix)
    }
    this.baubles.instanceMatrix.needsUpdate = true

    for (let i = 0; i < this.beadCount; i++) {
      const b = this.beadData[i]
      const x = THREE.MathUtils.lerp(b.target.x, b.chaos.x * this.spread, m)
      const y = THREE.MathUtils.lerp(b.target.y, b.chaos.y * this.spread, m)
      const z = THREE.MathUtils.lerp(b.target.z, b.chaos.z * this.spread, m)
      const tw = 0.75 + 0.45 * Math.sin(time * 5 + b.seed * 50)
      this.dummy.position.set(x, y, z)
      this.dummy.scale.setScalar(tw)
      this.dummy.rotation.set(0, 0, 0)
      this.dummy.updateMatrix()
      this.beads.setMatrixAt(i, this.dummy.matrix)
    }
    this.beads.instanceMatrix.needsUpdate = true

    // 照片挂饰
    const camQuat = this.camera.quaternion.clone()
    const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(camQuat)
    const camUp = new THREE.Vector3(0, 1, 0).applyQuaternion(camQuat)
    const camForward = new THREE.Vector3(0, 0, -1).applyQuaternion(camQuat)

    for (const p of this.photos) {
      let targetPos, targetQuat, targetScale
      if (p === this.grabbedPhoto) {
        targetPos = this.camera.position
          .clone()
          .add(camForward.clone().multiplyScalar(6.0))
          .add(camUp.clone().multiplyScalar(0.15))
        targetQuat = camQuat.clone()
        targetScale = 2.15
      } else {
        p.angle += p.speed * dt * (1 + this.morph * 0.8)
        const r = p.radius * (1 + this.morph * 0.55)
        targetPos = new THREE.Vector3(
          Math.cos(p.angle) * r,
          p.baseY + Math.sin(time * 0.9 + p.index) * 0.35 + this.morph * 1.4,
          Math.sin(p.angle) * r,
        )
        // 朝向外部略偏镜头
        const lookFrom = targetPos.clone().multiplyScalar(2)
        lookFrom.y = targetPos.y + 0.8
        this.dummy.position.copy(targetPos)
        this.dummy.lookAt(this.camera.position)
        targetQuat = this.dummy.quaternion.clone()
        void lookFrom
        targetScale = 1 + this.morph * 0.22
      }
      const posRate = p === this.grabbedPhoto ? 5 : 7.5
      p.pos.lerp(targetPos, 1 - Math.exp(-dt * posRate))
      p.group.position.copy(p.pos)
      p.group.quaternion.slerp(targetQuat, 1 - Math.exp(-dt * 7))
      const scaleRate = p === this.grabbedPhoto ? 6 : 8
      p.scale += (targetScale - p.scale) * (1 - Math.exp(-dt * scaleRate))
      p.group.scale.setScalar(p.scale)
      const isGrabbed = p === this.grabbedPhoto
      if (p._wasGrabbed !== isGrabbed) {
        p._wasGrabbed = isGrabbed
        p.group.renderOrder = isGrabbed ? 999 : 0
        for (const m of p.meshes) {
          m.material.transparent = isGrabbed
          m.material.depthTest = !isGrabbed
          m.renderOrder = isGrabbed ? 999 : 0
          m.material.needsUpdate = true
        }
      }
    }

    // 爱心雨粒子
    if (time < this.heartRainUntil) {
      const spawn = Math.ceil(dt * 150)
      for (let i = 0; i < spawn; i++) {
        if (this.hearts.length >= this.heartMax) break
        this.hearts.push({
          x: rand(-14, 14),
          y: rand(13, 19),
          z: rand(-8, 8),
          vx: rand(-0.6, 0.6),
          vy: rand(-3.6, -2.2),
          vz: rand(-0.4, 0.4),
          life: 0,
          maxLife: rand(5, 7),
          size: rand(1.0, 2.2),
          burst: false,
        })
      }
    }
    const hPos = this.heartPoints.geometry.attributes.position.array
    const hAlpha = this.heartPoints.geometry.attributes.aAlpha.array
    const hSize = this.heartPoints.geometry.attributes.aSize.array
    for (let i = this.hearts.length - 1; i >= 0; i--) {
      const h = this.hearts[i]
      h.life += dt
      if (h.life >= h.maxLife || h.y < -12) {
        this.hearts.splice(i, 1)
        continue
      }
      if (h.burst) {
        h.vx *= 1 - dt * 1.4
        h.vz *= 1 - dt * 1.4
        h.vy = h.vy * (1 - dt * 1.2) - dt * 2.2
      }
      h.x += h.vx * dt + Math.sin(time * 2.5 + i) * dt * (h.burst ? 0.4 : 1.4)
      h.y += h.vy * dt
      h.z += h.vz * dt
    }
    for (let i = 0; i < this.heartMax; i++) {
      const h = this.hearts[i]
      if (h) {
        hPos[i * 3] = h.x
        hPos[i * 3 + 1] = h.y
        hPos[i * 3 + 2] = h.z
        const fade = Math.min(1, h.life * 3) * Math.min(1, (h.maxLife - h.life) * 0.8)
        hAlpha[i] = fade
        hSize[i] = h.size
      } else {
        hPos[i * 3 + 1] = -9999
        hAlpha[i] = 0
        hSize[i] = 0
      }
    }
    this.heartPoints.geometry.attributes.position.needsUpdate = true
    this.heartPoints.geometry.attributes.aAlpha.needsUpdate = true
    this.heartPoints.geometry.attributes.aSize.needsUpdate = true

    this.starfield.rotation.y = time * 0.01
    this.composer.render()
  }
}
