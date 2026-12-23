import './style.css';
import { ChristmasTreeScene } from './tree.js';
import { GestureController } from './gestures.js';
import { MusicBox } from './music.js';

const $ = (id) => document.getElementById(id);
const music = new MusicBox();

let blessingTimer = null;
let lastBlessingTime = 0;
function showBlessing() {
  const now = performance.now();
  if (now - lastBlessingTime < 4000) return;
  lastBlessingTime = now;
  const el = $('blessing');
  el.classList.add('show');
  clearTimeout(blessingTimer);
  blessingTimer = setTimeout(() => el.classList.remove('show'), 3800);
}

let bloomMode = false;
function updateBloomUI() {
  const btn = $('btn-bloom');
  if (bloomMode) {
    btn.textContent = '🎄 收拢';
    btn.classList.add('active');
  } else {
    btn.textContent = '🌸 绽放';
    btn.classList.remove('active');
  }
}

const scene = new ChristmasTreeScene($('app'), {
  onThemeChange(name) {
    $('theme-label').textContent = name;
  },
  onHeart() {
    showBlessing();
    music.sparkle();
  },
  onPhotoGrab(grabbed) {
    $('photo-caption').classList.toggle('hidden', !grabbed);
    if (grabbed) music.chime();
  },
});

// 加载内置照片清单（把照片放入 public/photos 并写入 manifest.json 即可预置）
fetch('./photos/manifest.json')
  .then((r) => (r.ok ? r.json() : []))
  .then((list) => {
    const urls = Array.isArray(list) ? list.map((f) => `./photos/${encodeURIComponent(f)}`) : [];
    return scene.initPhotos(urls);
  })
  .catch(() => scene.initPhotos([]));

function setBloom(on) {
  bloomMode = on;
  scene.morphTarget = on ? 0.96 : 0.0;
  scene.spreadTarget = on ? 1.05 : 1.0;
  updateBloomUI();
}

// ---------- 手势控制 ----------
const gesture = new GestureController({
  video: $('cam-video'),
  canvas: $('cam-overlay'),
  onStatus(type, text) {
    $('gesture-status').textContent = text;
    const dot = $('cam-dot');
    dot.className = 'dot ' + (type === 'live' ? 'live' : type === 'error' ? 'err' : 'idle');
  },
  onStableGesture(prev, next) {
    if (prev === 'pinch' && next !== 'pinch') {
      scene.releasePhoto();
    }
    if (next === 'open') {
      lastPalm = null;
      setBloom(true);
      music.chime();
    } else if (next === 'fist') {
      setBloom(false);
      music.chime();
    } else if (next === 'pinch') {
      scene.grabPhoto();
    } else if (next === 'heart') {
      scene.triggerHeartRain();
    } else if (next === 'point') {
      scene.nextTheme();
      music.chime();
    } else if (next === 'peace') {
      const heavy = scene.toggleSnowHeavy();
      $('btn-snow').classList.toggle('active', heavy);
    }
  },
  onFrame(info) {
    if (!info) {
      lastPalm = null;
      return;
    }
    if (gesture.stable === 'open') {
      if (lastPalm) {
        const dx = info.palmX - lastPalm.x;
        const dy = info.palmY - lastPalm.y;
        if (Math.abs(dx) < 0.25 && Math.abs(dy) < 0.25) {
          scene.targetTheta += dx * 3.6;
          scene.targetPhi = Math.min(1.8, Math.max(0.6, scene.targetPhi + dy * 2.6));
        }
      }
      lastPalm = { x: info.palmX, y: info.palmY };
      scene.spreadTarget = 0.78 + info.openness * 0.68;
    } else if (lastPalm && gesture.stable !== 'open') {
      lastPalm = null;
    }
  },
});
let lastPalm = null;

async function enableGestureMode() {
  $('pip').classList.remove('hidden');
  try {
    await gesture.initModel();
    $('welcome-status').textContent = '正在请求摄像头权限…';
    await gesture.startCamera();
    $('btn-cam').textContent = '📷 手势已开';
    $('btn-cam').classList.add('active');
    $('btn-cam-retry').classList.add('hidden');
    gesture.onStatus('idle', '请把手放到镜头前');
    return true;
  } catch (err) {
    console.error(err);
    const msg =
      err && err.name === 'NotAllowedError'
        ? '摄像头权限被拒绝，请在浏览器地址栏允许摄像头权限后重试'
        : err && err.name === 'NotFoundError'
          ? '没有找到摄像头设备，可先使用鼠标/触屏体验'
          : `摄像头开启失败：${err.message || err}`;
    $('welcome-status').textContent = msg;
    gesture.onStatus('error', '摄像头不可用');
    $('btn-cam-retry').classList.remove('hidden');
    return false;
  }
}

function dismissWelcome() {
  const w = $('welcome');
  w.classList.add('fade-out');
  setTimeout(() => w.classList.add('hidden'), 650);
}

$('btn-start-cam').addEventListener('click', async () => {
  const btn = $('btn-start-cam');
  btn.disabled = true;
  btn.textContent = '⏳ 正在准备手势模型…';
  const ok = await enableGestureMode();
  btn.disabled = false;
  btn.textContent = '✨ 开启摄像头 · 手势唤醒';
  if (ok) {
    dismissWelcome();
  } else {
    btn.textContent = '🔄 重试开启摄像头';
  }
});

$('btn-start-mouse').addEventListener('click', () => {
  dismissWelcome();
  // 后台静默预加载手势模型，稍后开启摄像头秒开
  gesture.initModel().catch(() => {});
});

$('btn-cam').addEventListener('click', async () => {
  if (gesture.cameraOn) {
    gesture.stop();
    $('cam-video').srcObject = null;
    $('cam-off').classList.remove('hidden');
    $('btn-cam').textContent = '📷 开启手势';
    $('btn-cam').classList.remove('active');
    gesture.onStatus('idle', '手势已暂停');
  } else {
    await enableGestureMode();
  }
});

$('btn-cam-retry').addEventListener('click', () => enableGestureMode());

// ---------- 鼠标 / 触屏交互 ----------
const dom = scene.renderer.domElement;
let dragging = false;
let downX = 0;
let downY = 0;
let lastX = 0;
let lastY = 0;
let downTime = 0;
let movedDist = 0;
let idleTimer = null;

dom.addEventListener('pointerdown', (e) => {
  dragging = true;
  downX = lastX = e.clientX;
  downY = lastY = e.clientY;
  downTime = performance.now();
  movedDist = 0;
  dom.setPointerCapture(e.pointerId);
  scene.autoRotate = false;
});

dom.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  movedDist += Math.abs(dx) + Math.abs(dy);
  lastX = e.clientX;
  lastY = e.clientY;
  scene.rotateBy(dx, dy);
});

dom.addEventListener('pointerup', (e) => {
  if (!dragging) return;
  dragging = false;
  const dt = performance.now() - downTime;
  if (movedDist < 10 && dt < 400) {
    scene.pickPhotoAt(e.clientX, e.clientY);
  }
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (!dragging) scene.autoRotate = true;
  }, 5000);
});

dom.addEventListener('wheel', (e) => {
  e.preventDefault();
  scene.zoomBy(e.deltaY * 0.012);
}, { passive: false });

// ---------- 键盘快捷键 ----------
function toggleFullscreen() {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
  else document.exitFullscreen?.();
}

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    setBloom(!bloomMode);
  } else if (e.key === 'h' || e.key === 'H') {
    document.body.classList.toggle('ui-hidden');
  } else if (e.key === 'f' || e.key === 'F') {
    toggleFullscreen();
  } else if (e.key === 't' || e.key === 'T') {
    scene.nextTheme();
  }
});

// ---------- 底部工具栏 ----------
$('btn-bloom').addEventListener('click', () => setBloom(!bloomMode));
$('btn-snow').addEventListener('click', () => {
  const heavy = scene.toggleSnowHeavy();
  $('btn-snow').classList.toggle('active', heavy);
});
$('btn-theme').addEventListener('click', () => scene.nextTheme());
$('btn-heart').addEventListener('click', () => scene.triggerHeartRain());
$('btn-hide').addEventListener('click', () => document.body.classList.toggle('ui-hidden'));
$('btn-fullscreen').addEventListener('click', toggleFullscreen);

$('btn-upload').addEventListener('click', () => $('file-input').click());
let uploadSlot = 0;
$('file-input').addEventListener('change', async (e) => {
  const files = Array.from(e.target.files || []);
  for (const file of files) {
    const url = await new Promise((res) => {
      const reader = new FileReader();
      reader.onload = () => res(reader.result);
      reader.readAsDataURL(file);
    });
    const slot = uploadSlot < scene.photos.length ? uploadSlot : null;
    const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 10);
    await scene.addPhotoFromUrl(url, slot);
    // 更新刚替换卡片的文字
    const targetItem = slot !== null ? scene.photos[slot] : scene.photos[scene.photos.length - 1];
    if (targetItem) {
      targetItem.caption = cleanName || 'Merry Christmas ♥';
      const img = new Image();
      img.onload = () => {
        // 触发重绘以更新标题
        scene._drawPolaroid(targetItem, img, targetItem.caption);
      };
      img.src = url;
    }
    uploadSlot++;
  }
  e.target.value = '';
  music.chime();
});

$('btn-music').addEventListener('click', () => {
  const on = music.toggle();
  $('btn-music').classList.toggle('active', on);
  $('btn-music').textContent = on ? '🎵 音乐中' : '🎵 音乐';
});

// 调试/控制台入口（方便自定义扩展）
window.__app = { scene, gesture, music, setBloom };

// ---------- 主循环 ----------
function loop(nowMs) {
  scene.update();
  gesture.update(nowMs);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
