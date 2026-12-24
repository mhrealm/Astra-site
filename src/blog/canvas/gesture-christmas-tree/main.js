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
    if (type === 'error') scene.releasePhoto();
    $('gesture-status').textContent = text;
    const dot = $('cam-dot');
    dot.className = 'dot ' + (type === 'live' ? 'live' : type === 'error' ? 'err' : 'idle');
  },
  onStableGesture(prev, next) {
    if (next !== 'pinch' && scene.grabbedPhoto) {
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

function setStartBtnProgress(ratio, text) {
  const bar = $('model-progress-bar');
  const label = $('btn-start-cam-label');
  if (bar) bar.style.width = `${Math.round(Math.max(0, Math.min(1, ratio)) * 100)}%`;
  if (label && text) label.textContent = text;
}

function resetStartBtn() {
  setStartBtnProgress(0, '');
  const label = $('btn-start-cam-label');
  if (label) label.textContent = '✨ 开启摄像头 · 手势唤醒';
}

let enablingPromise = null;
async function enableGestureMode(onProgress) {
  $('pip').classList.remove('hidden');
  if (!enablingPromise) {
    enablingPromise = (async () => {
      // 关键：在任何 await 之前同步调用 getUserMedia，保住 iOS / 微信要求的用户手势激活态
      const cameraPromise = gesture.startCamera().catch((err) => {
        err.stage = 'camera';
        throw err;
      });
      try {
        await gesture.initModel(onProgress);
      } catch (modelErr) {
        modelErr.stage = 'model';
        gesture.stop();
        throw modelErr;
      }
      await cameraPromise;
      return true;
    })().finally(() => {
      enablingPromise = null;
    });
  }
  return enablingPromise;
}

function formatEnableError(err) {
  if (err && err.stage === 'model') {
    return `手势模型加载失败：${err.message || '网络超时'}，可点下方鼠标模式进入或重试`;
  }
  if (err && err.name === 'NotAllowedError') {
    return '摄像头权限被拒绝：可在浏览器设置中允许摄像头，或先用鼠标/触屏体验';
  }
  if (err && err.name === 'NotFoundError') {
    return '没有找到摄像头设备，可先使用鼠标/触屏体验';
  }
  return `摄像头开启失败：${(err && err.message) || err}，可先用鼠标/触屏体验`;
}

function dismissWelcome() {
  const w = $('welcome');
  w.classList.add('fade-out');
  setTimeout(() => w.classList.add('hidden'), 650);
}

$('btn-start-cam').addEventListener('click', async () => {
  const btn = $('btn-start-cam');
  if (enablingPromise) return;
  btn.disabled = true;
  setStartBtnProgress(0, '⏳ 正在准备手势模型…');
  $('welcome-status').textContent = '模型正在下载中；也可以点下方「先用鼠标 / 触屏体验」直接进入画面';
  try {
    const ok = await enableGestureMode((ratio, stage) => {
      if (stage === 'download') {
        const pct = Math.min(99, Math.round(ratio * 100));
        setStartBtnProgress(ratio * 0.9, `⏳ 正在加载模型 ${pct}%`);
        $('welcome-status').textContent = `正在下载手势模型 ${pct}%（完成后自动开启摄像头）`;
      } else {
        setStartBtnProgress(1, '✨ 正在初始化识别引擎…');
        $('welcome-status').textContent = '模型已就绪，正在初始化引擎并开启摄像头…';
      }
    });
    btn.disabled = false;
    resetStartBtn();
    if (ok) {
      $('btn-cam').textContent = '📷 手势已开';
      $('btn-cam').classList.add('active');
      $('btn-cam-retry').classList.add('hidden');
      gesture.onStatus('idle', '请把手放到镜头前');
      $('welcome-status').textContent = '';
      dismissWelcome();
    }
  } catch (err) {
    console.error(err);
    btn.disabled = false;
    resetStartBtn();
    $('welcome-status').textContent = formatEnableError(err);
  }
});

$('btn-start-mouse').addEventListener('click', () => {
  dismissWelcome();
  // 后台继续静默加载模型，之后点「开启手势」可以秒开
  gesture.initModel().catch(() => {});
});

async function safeEnableGestureMode() {
  try {
    const ok = await enableGestureMode();
    if (ok) {
      $('btn-cam').textContent = '📷 手势已开';
      $('btn-cam').classList.add('active');
      $('btn-cam-retry').classList.add('hidden');
      gesture.onStatus('idle', '请把手放到镜头前');
    }
  } catch (err) {
    console.error(err);
    $('welcome-status').textContent = formatEnableError(err);
    gesture.onStatus('error', formatEnableError(err));
    $('btn-cam-retry').classList.remove('hidden');
  }
}

$('btn-cam').addEventListener('click', () => {
  if (gesture.cameraOn) {
    scene.releasePhoto();
    gesture.stop();
    $('cam-video').srcObject = null;
    $('cam-off').classList.remove('hidden');
    $('btn-cam').textContent = '📷 开启手势';
    $('btn-cam').classList.remove('active');
    gesture.onStatus('idle', '手势已暂停');
  } else {
    safeEnableGestureMode();
  }
});

$('btn-cam-retry').addEventListener('click', () => safeEnableGestureMode());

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

// 页面加载后利用空闲时间后台预加载模型，减少点击按钮时的等待
window.addEventListener('load', () => {
  const conn = navigator.connection || {};
  if (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || '')) return;
  setTimeout(() => gesture.initModel().catch(() => {}), 4000);
});

// 微信内置浏览器提示
if (/MicroMessenger/i.test(navigator.userAgent)) {
  const tip = $('wechat-tip');
  if (tip) tip.classList.remove('hidden');
}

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
