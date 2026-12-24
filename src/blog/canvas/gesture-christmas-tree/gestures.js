import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

const CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const GESTURE_LABELS = {
  fist: '✊ 握拳 · 聚合成树',
  open: '🖐️ 张开 · 粒子绽放',
  pinch: '👌 OK捏合 · 抓取照片',
  heart: '🫰 比心 · 爱心雨',
  point: '☝️ 食指 · 切换配色',
  peace: '✌️ 剪刀 · 大雪开关',
  none: '👀 已追踪 · 换个手势试试',
};

function d3(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));
}

// PIP 关节夹角余弦（越接近 -1 越伸直，与手部朝向无关）
function jointCos(lm, mcp, pip, tip) {
  const ax = lm[mcp].x - lm[pip].x;
  const ay = lm[mcp].y - lm[pip].y;
  const az = (lm[mcp].z || 0) - (lm[pip].z || 0);
  const bx = lm[tip].x - lm[pip].x;
  const by = lm[tip].y - lm[pip].y;
  const bz = (lm[tip].z || 0) - (lm[pip].z || 0);
  const la = Math.hypot(ax, ay, az);
  const lb = Math.hypot(bx, by, bz);
  return (ax * bx + ay * by + az * bz) / (la * lb + 1e-6);
}

export function classifyHand(lm) {
  const palm = d3(lm[0], lm[9]) + 1e-6;
  const cosIndex = jointCos(lm, 5, 6, 8);
  const cosMiddle = jointCos(lm, 9, 10, 12);
  const cosRing = jointCos(lm, 13, 14, 16);
  const cosPinky = jointCos(lm, 17, 18, 20);

  // 弯曲指数越短阈值可略放宽，五指指尖远离手腕作为辅助
  const tipsDist = [8, 12, 16, 20].map((t) => d3(lm[t], lm[0]) / palm);
  const cosList = [cosIndex, cosMiddle, cosRing, cosPinky];
  const ext = cosList.map((c, i) => c < -0.35 && tipsDist[i] > 1.25);
  const extCount = ext.filter(Boolean).length;

  const pinchRatio = d3(lm[4], lm[8]) / palm;
  const openRaw = tipsDist.reduce((a, b) => a + b, 0) / 4;
  const openness = Math.min(1, Math.max(0, (openRaw - 1.28) / 0.62));

  let gesture = 'none';
  // 比心需指尖在食指根关节前方伸出，避免与「握拳拇指搭在食指上」混淆
  const indexTipOut = d3(lm[8], lm[5]) / palm;
  const thumbTipOut = d3(lm[4], lm[5]) / palm;
  if (pinchRatio < 0.46 && !ext[1] && !ext[2] && indexTipOut > 0.55 && thumbTipOut > 0.55) {
    gesture = 'heart';
  } else if (pinchRatio < 0.5 && ext[1]) {
    gesture = 'pinch';
  } else if (extCount === 0) {
    gesture = 'fist';
  } else if (ext[0] && !ext[1] && !ext[2] && !ext[3]) {
    gesture = 'point';
  } else if (ext[0] && ext[1] && !ext[2] && !ext[3]) {
    gesture = 'peace';
  } else if (extCount >= 4) {
    gesture = 'open';
  }

  // 镜像后的屏幕坐标（与画中画一致）
  const palmX = 1 - lm[9].x;
  const palmY = lm[9].y;
  return { gesture, openness, palmX, palmY, pinchRatio, landmarks: lm };
}

export class GestureController {
  constructor({ video, canvas, onFrame, onStableGesture, onStatus }) {
    this.video = video;
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.canvas.width = 432;
    this.canvas.height = 324;
    this.onFrame = onFrame;
    this.onStableGesture = onStableGesture;
    this.onStatus = onStatus || (() => {});

    this.landmarker = null;
    this.stream = null;
    this.enabled = false;
    this.cameraOn = false;
    this.lastVideoTime = -1;
    this.lastDetectTime = 0;

    // 防抖状态
    this.candidate = 'none';
    this.candidateCount = 0;
    this.stable = 'none';
    this.absentFrames = 0;
  }

  async initModel(onProgress) {
    if (this.landmarker) {
      onProgress?.(1, 'done');
      return;
    }
    if (!this._progressCbs) this._progressCbs = new Set();
    if (onProgress) this._progressCbs.add(onProgress);
    const notify = (ratio, stage) => {
      if (!this._progressCbs) return;
      this._progressCbs.forEach((cb) => {
        try { cb(ratio, stage); } catch (e) { /* ignore */ }
      });
    };
    if (!this._modelPromise) {
      this._modelPromise = this._createModel(notify).catch((err) => {
        this._modelPromise = null;
        throw err;
      });
    }
    try {
      await this._modelPromise;
    } finally {
      if (onProgress) this._progressCbs.delete(onProgress);
    }
  }

  async _fetchModelBuffer(url) {
    // 固定模型未压缩体积约 7.46 MiB；即使服务器返回 gzip 压缩流，解压后的字节数也按它估算进度
    const EXPECTED_BYTES = 7819105;
    const res = await fetch(url, { cache: 'force-cache' });
    if (!res.ok) throw new Error(`手势模型下载失败（HTTP ${res.status}）`);
    if (!res.body) {
      const buf = await res.arrayBuffer();
      return new Uint8Array(buf);
    }
    const reader = res.body.getReader();
    const chunks = [];
    let loaded = 0;
    let lastNotify = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.byteLength;
      const now = performance.now();
      if (now - lastNotify > 120 || loaded >= EXPECTED_BYTES) {
        lastNotify = now;
        this._emitProgress(loaded / EXPECTED_BYTES);
      }
    }
    const out = new Uint8Array(loaded);
    let offset = 0;
    for (const c of chunks) {
      out.set(c, offset);
      offset += c.byteLength;
    }
    return out;
  }

  _emitProgress(ratio) {
    if (this._onModelProgress) this._onModelProgress(Math.min(1, Math.max(0, ratio)));
  }

  async _createModel(notify) {
    this._onModelProgress = (r) => notify(r, 'download');
    this.onStatus('loading', '正在下载手势模型…');
    notify(0, 'download');
    const wasmUrl = new URL('./wasm', document.baseURI).href;
    const modelUrl = new URL('./models/hand_landmarker.task', document.baseURI).href;

    // 并行下载 Wasm 运行库和模型文件，避免原来串行等待两份大文件
    const visionPromise = FilesetResolver.forVisionTasks(wasmUrl);
    const modelBufferPromise = this._fetchModelBuffer(modelUrl);
    const [vision, modelBuffer] = await Promise.all([visionPromise, modelBufferPromise]);

    notify(1, 'init');
    this._onModelProgress = null;
    this.onStatus('loading', '正在初始化手势识别引擎…');

    const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || window.innerWidth < 768;
    const baseOpts = {
      runningMode: 'VIDEO',
      numHands: 1,
      minHandDetectionConfidence: 0.5,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    };

    // 手机端优先 CPU：避免 iOS / 微信 WebView 的 WebGL2 delegate 卡死或与 Three.js 抢占 WebGL 上下文
    const delegates = isMobile ? ['CPU', 'GPU'] : ['GPU', 'CPU'];
    let lastErr = null;
    for (const delegate of delegates) {
      try {
        this.landmarker = await HandLandmarker.createFromOptions(vision, {
          ...baseOpts,
          baseOptions: { modelAssetBuffer: modelBuffer, delegate },
        });
        this.delegate = delegate;
        return;
      } catch (err) {
        lastErr = err;
        console.warn(`${delegate} 初始化失败，尝试下一种方式：`, err);
      }
    }
    throw lastErr || new Error('手势引擎初始化失败');
  }

  async startCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('当前环境不支持摄像头（需 localhost 或 HTTPS）');
    }
    this.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false,
    });
    this.video.srcObject = this.stream;
    await this.video.play();
    this.cameraOn = true;
    this.enabled = true;
    const camOff = document.getElementById('cam-off');
    if (camOff) camOff.classList.add('hidden');
  }

  stop() {
    this.enabled = false;
    this.cameraOn = false;
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
  }

  update(nowMs) {
    if (!this.enabled || !this.landmarker || !this.cameraOn) return;
    if (this.video.readyState < 2 || this.video.currentTime === this.lastVideoTime) return;
    // 限制在约 30fps 检测
    if (nowMs - this.lastDetectTime < (this.delegate === 'CPU' ? 40 : 30)) return;
    this.lastDetectTime = nowMs;
    this.lastVideoTime = this.video.currentTime;

    let result;
    try {
      result = this.landmarker.detectForVideo(this.video, nowMs);
    } catch (e) {
      return;
    }

    this._drawSkeleton(result.landmarks);

    if (result.landmarks && result.landmarks.length > 0) {
      this.absentFrames = 0;
      const info = classifyHand(result.landmarks[0]);
      this._applyDebounce(info);
      this.onFrame(info);
    } else {
      this.absentFrames++;
      if (this.absentFrames > 6) {
        const prev = this.stable;
        this.stable = 'none';
        this.candidate = 'none';
        this.candidateCount = 0;
        this.onStatus('idle', '请把手放到镜头前');
        if (prev !== 'none') this.onStableGesture(prev, 'none', null);
        this.onFrame(null);
      }
    }
  }

  _applyDebounce(info) {
    const g = info.gesture;
    const needFrames = g === 'point' || g === 'peace' || g === 'heart' ? 5 : g === 'none' ? 6 : 4;
    if (g === this.candidate) {
      this.candidateCount++;
    } else {
      this.candidate = g;
      this.candidateCount = 1;
    }

    if (this.candidateCount >= needFrames && this.stable !== g) {
      const prev = this.stable;
      this.stable = g;
      this.onStableGesture(prev, g, info);
    }

    if (this.stable === 'none' && this.candidateCount < needFrames) {
      this.onStatus('live', `识别中… (${g === 'none' ? '保持姿势' : GESTURE_LABELS[g]?.slice(0, 4) || ''})`);
    } else {
      this.onStatus('live', GESTURE_LABELS[this.stable] || '👀 追踪中');
    }
  }

  _drawSkeleton(landmarksList) {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    ctx.clearRect(0, 0, W, H);
    if (!landmarksList || !landmarksList.length) return;
    for (const lm of landmarksList) {
      ctx.strokeStyle = 'rgba(142, 227, 255, 0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (const [a, b] of CONNECTIONS) {
        ctx.moveTo(lm[a].x * W, lm[a].y * H);
        ctx.lineTo(lm[b].x * W, lm[b].y * H);
      }
      ctx.stroke();

      for (let i = 0; i < lm.length; i++) {
        ctx.fillStyle = i === 4 || i === 8 ? '#ff8fe0' : '#d8f6ff';
        ctx.beginPath();
        ctx.arc(lm[i].x * W, lm[i].y * H, i === 4 || i === 8 ? 5 : 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}
