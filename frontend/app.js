/**
 * app.js — Slide transitions + recording flows + API calls
 */

const API = 'http://localhost:5000';
const MAX_RECORD_S = 7;

// ─── Slide navigation ────────────────────────────────────────────────────────
let currentSlide = 0;
const container  = document.getElementById('pageContainer');

function goToSlide(idx) {
  currentSlide = idx;
  container.style.transform = `translateX(-${idx * 100}vw)`;
}

document.getElementById('btnGoEnroll').addEventListener('click', () => goToSlide(1));
document.getElementById('btnGoBack').addEventListener('click',   () => goToSlide(1));

const btnGoVerify = document.getElementById('btnGoVerify');
btnGoVerify.addEventListener('click', () => {
  if (!btnGoVerify.disabled) goToSlide(2);
});

// ─── Waveform canvas helper ───────────────────────────────────────────────────
function attachWaveCanvas(containerId) {
  const wrap = document.getElementById(containerId);
  wrap.querySelector('.wave-idle')?.remove();
  const c   = document.createElement('canvas');
  wrap.appendChild(c);
  const cx  = c.getContext('2d');

  function draw(data) {
    const W = c.width  = wrap.clientWidth;
    const H = c.height = wrap.clientHeight;
    cx.clearRect(0, 0, W, H);
    cx.beginPath();
    const step = W / data.length;
    for (let i = 0; i < data.length; i++) {
      const x = i * step;
      const y = (0.5 + data[i] * 0.45) * H;
      i === 0 ? cx.moveTo(x, y) : cx.lineTo(x, y);
    }
    cx.strokeStyle = 'rgba(192,57,43,0.8)';
    cx.lineWidth   = 1.5;
    cx.stroke();
  }

  return draw;
}

function clearWave(containerId) {
  const wrap = document.getElementById(containerId);
  const old  = wrap.querySelector('canvas');
  if (old) old.remove();
  if (!wrap.querySelector('.wave-idle')) {
    const d = document.createElement('div');
    d.className = 'wave-idle';
    d.textContent = 'Waiting for audio…';
    wrap.appendChild(d);
  }
}

// ─── Enroll flow ─────────────────────────────────────────────────────────────
const enrollBtn    = document.getElementById('enrollRecord');
const enrollResult = document.getElementById('enrollResult');
const enrollTimer  = document.getElementById('enrollTimer');
const enrollBar    = document.getElementById('enrollBar');

let enrollRecorder = null;
let enrollActive   = false;

enrollBtn.addEventListener('click', async () => {
  if (enrollActive) {
    enrollRecorder?.stop();
    return;
  }
  enrollActive = true;
  enrollBtn.classList.add('recording');
  enrollBtn.querySelector('.rec-label').textContent = 'Recording… (click to stop)';
  enrollBar.style.width = '0%';
  enrollTimer.textContent = '0s';
  clearWave('enrollWave');

  const drawWave = attachWaveCanvas('enrollWave');

  enrollResult.className = 'result-box analyzing';
  enrollResult.innerHTML = `
    <div class="analyzing-ring"></div>
    <div class="analyzing-text">RECORDING</div>
  `;

  btnGoVerify.disabled = true;

  enrollRecorder = new VoiceRecorder({
    maxSeconds: MAX_RECORD_S,
    barSeconds: MAX_RECORD_S,
    onTick: (s, pct) => {
      enrollTimer.textContent = `${s}s`;
      enrollBar.style.width   = `${pct}%`;
    },
    onWaveform: drawWave,
  });

  const webmBlob = await enrollRecorder.start();

  enrollActive = false;
  enrollBtn.classList.remove('recording');
  enrollBtn.querySelector('.rec-label').textContent = 'Start Recording';
  enrollBar.style.width = '100%';

  enrollResult.className = 'result-box analyzing';
  enrollResult.innerHTML = `
    <div class="analyzing-ring"></div>
    <div class="analyzing-text">UPLOADING…</div>
  `;

  try {
    const wavBlob = await enrollRecorder.toWavBlob(webmBlob);
    const form    = new FormData();
    form.append('audio', wavBlob, 'enroll.wav');

    const res  = await fetch(`${API}/enroll`, { method: 'POST', body: form });
    const data = await res.json();

    if (data.result === 'enrolled') {
      enrollResult.className = 'result-box enrolled';
      enrollResult.innerHTML = `
        <div class="result-big">✔ VOICE ENROLLED</div>
        <div class="result-similarity">Voice profile saved successfully.</div>
        <div class="result-label">Ready to verify →</div>
      `;
      btnGoVerify.disabled = false;
    } else {
      showError(enrollResult, data.error || 'Enrollment failed.');
    }
  } catch (err) {
    showError(enrollResult, 'Cannot reach server. Is Flask running on port 5000?');
  }
});

// ─── Verify flow ──────────────────────────────────────────────────────────────
const verifyBtn    = document.getElementById('verifyRecord');
const verifyResult = document.getElementById('verifyResult');
const verifyTimer  = document.getElementById('verifyTimer');
const verifyBar    = document.getElementById('verifyBar');

let verifyRecorder = null;
let verifyActive   = false;

verifyBtn.addEventListener('click', async () => {
  if (verifyActive) {
    verifyRecorder?.stop();
    return;
  }
  verifyActive = true;
  verifyBtn.classList.add('recording');
  verifyBtn.querySelector('.rec-label').textContent = 'Recording… (click to stop)';
  verifyBar.style.width = '0%';
  verifyTimer.textContent = '0s';
  clearWave('verifyWave');

  const drawWave = attachWaveCanvas('verifyWave');

  verifyResult.className = 'result-box analyzing';
  verifyResult.innerHTML = `
    <div class="analyzing-ring"></div>
    <div class="analyzing-text">RECORDING</div>
  `;

  verifyRecorder = new VoiceRecorder({
    maxSeconds: MAX_RECORD_S,
    barSeconds: MAX_RECORD_S,
    onTick: (s, pct) => {
      verifyTimer.textContent = `${s}s`;
      verifyBar.style.width   = `${pct}%`;
    },
    onWaveform: drawWave,
  });

  const webmBlob = await verifyRecorder.start();

  verifyActive = false;
  verifyBtn.classList.remove('recording');
  verifyBtn.querySelector('.rec-label').textContent = 'Start Recording';
  verifyBar.style.width = '100%';

  verifyResult.className = 'result-box analyzing';
  verifyResult.innerHTML = `
    <div class="analyzing-ring"></div>
    <div class="analyzing-text">ANALYZING…</div>
  `;

  try {
    const wavBlob = await verifyRecorder.toWavBlob(webmBlob);
    const form    = new FormData();
    form.append('audio', wavBlob, 'verify.wav');

    const res  = await fetch(`${API}/verify`, { method: 'POST', body: form });
    const data = await res.json();

    if (data.result === 'Safe') {
      verifyResult.className = 'result-box safe';
      verifyResult.innerHTML = `
        <div class="result-verdict-safe">SAFE</div>
        <div class="result-similarity">Similarity: ${(data.similarity * 100).toFixed(1)}%</div>
        <div class="result-label">VOICE MATCH CONFIRMED</div>
      `;
    } else if (data.result === 'Unsafe') {
      verifyResult.className = 'result-box unsafe';
      verifyResult.innerHTML = `
        <div class="result-verdict-unsafe">UNSAFE</div>
        <div class="result-similarity">Similarity: ${data.similarity !== undefined ? (data.similarity * 100).toFixed(1) + '%' : 'N/A'}</div>
        <div class="result-label">VOICE MISMATCH — ACCESS DENIED</div>
      `;
    } else {
      showError(verifyResult, data.error || 'Verification failed.');
    }
  } catch (err) {
    showError(verifyResult, 'Cannot reach server. Is Flask running on port 5000?');
  }
});

// ─── Helpers ──────────────────────────────────────────────────────────────────
function showError(box, msg) {
  box.className = 'result-box';
  box.innerHTML = `
    <div style="color:#ff6b6b;font-size:0.9rem;font-weight:600;text-align:center;line-height:1.6;">
      ⚠ ${msg}
    </div>
  `;
}
