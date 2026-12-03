export interface CameraPreset {
  id: string;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'overview',
    label: 'Globe',
    position: [1.95, 1.48, 2.75],
    target: [0, 0.22, 0],
  },
  {
    id: 'skyline',
    label: 'Skyline',
    position: [0.55, 0.62, 1.05],
    target: [-0.18, 0.24, -0.14],
  },
  {
    id: 'park',
    label: 'Grant Park',
    position: [0.68, 0.46, 0.95],
    target: [0.06, 0.08, 0.16],
  },
  {
    id: 'pier',
    label: 'Navy Pier',
    position: [1.02, 0.42, 0.38],
    target: [0.42, 0.11, -0.28],
  },
];

export interface UIHooks {
  onShake: () => void;
  onFireworks: () => void;
  onToggleSound: () => boolean;
  onSelectPreset: (preset: CameraPreset) => void;
  onTimeScrub: (hour: number) => void;
  onToggleCycle: (playing: boolean) => void;
}

export interface UIController {
  syncHour: (hour: number) => void;
  setActivePreset: (id: string | null) => void;
}

function formatHour(h: number): string {
  const norm = ((h % 24) + 24) % 24;
  const hrs = Math.floor(norm);
  const mins = Math.floor((norm - hrs) * 60);
  const period = hrs >= 12 ? 'PM' : 'AM';
  const h12 = hrs % 12 === 0 ? 12 : hrs % 12;
  return `${h12}:${mins.toString().padStart(2, '0')} ${period}`;
}

export function createUI(container: HTMLElement, initialHour: number, hooks: UIHooks): UIController {
  const style = document.createElement('style');
  style.textContent = `
    .sg-dock {
      position: fixed;
      left: 50%;
      bottom: 12px;
      transform: translateX(-50%);
      display: flex;
      align-items: center;
      gap: 7px;
      padding: 6px 12px;
      border-radius: 999px;
      background: rgba(10, 18, 34, 0.72);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      border: 1px solid rgba(255, 255, 255, 0.14);
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.38);
      color: #edf4ff;
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 12px;
      z-index: 20;
      user-select: none;
      max-width: calc(100vw - 24px);
      flex-wrap: nowrap;
      justify-content: center;
    }
    .sg-btn {
      appearance: none;
      border: 1px solid rgba(255, 255, 255, 0.16);
      background: rgba(255, 255, 255, 0.08);
      color: #f0f6ff;
      padding: 5px 10px;
      border-radius: 999px;
      font-size: 11.5px;
      font-weight: 500;
      cursor: pointer;
      transition: background 0.16s, border-color 0.16s, transform 0.1s;
      white-space: nowrap;
    }
    .sg-btn:hover {
      background: rgba(255, 255, 255, 0.18);
      border-color: rgba(255, 255, 255, 0.3);
    }
    .sg-btn:active {
      transform: scale(0.96);
    }
    .sg-btn.active {
      background: rgba(130, 192, 255, 0.28);
      border-color: rgba(160, 212, 255, 0.65);
      color: #ffffff;
    }
    .sg-btn.primary {
      background: rgba(255, 255, 255, 0.16);
      border-color: rgba(255, 255, 255, 0.28);
    }
    .sg-sep {
      width: 1px;
      height: 18px;
      background: rgba(255, 255, 255, 0.16);
    }
    .sg-time-wrap {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .sg-slider {
      width: 78px;
      accent-color: #9ecbff;
      cursor: pointer;
    }
    .sg-clock {
      min-width: 58px;
      text-align: right;
      font-variant-numeric: tabular-nums;
      opacity: 0.9;
      font-size: 11.5px;
    }
    .sg-hint {
      position: fixed;
      left: 50%;
      bottom: 72px;
      transform: translateX(-50%);
      color: rgba(235, 244, 255, 0.72);
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 12px;
      letter-spacing: 0.02em;
      pointer-events: none;
      text-shadow: 0 1px 6px rgba(0, 0, 0, 0.6);
      transition: opacity 0.8s ease;
      z-index: 15;
    }
    @media (max-width: 760px) {
      .sg-sep { display: none; }
      .sg-dock { flex-wrap: wrap; border-radius: 18px; padding: 8px 10px; gap: 6px; }
    }
  `;
  document.head.appendChild(style);

  const dock = document.createElement('div');
  dock.className = 'sg-dock';

  // Shake button
  const shakeBtn = document.createElement('button');
  shakeBtn.className = 'sg-btn primary';
  shakeBtn.textContent = '❄ Shake';
  shakeBtn.title = 'Shake the snow globe (or press Space)';
  shakeBtn.addEventListener('click', () => hooks.onShake());
  dock.appendChild(shakeBtn);

  // Fireworks button
  const fwBtn = document.createElement('button');
  fwBtn.className = 'sg-btn';
  fwBtn.textContent = '🎆 Fireworks';
  fwBtn.title = 'Launch Navy Pier fireworks';
  fwBtn.addEventListener('click', () => hooks.onFireworks());
  dock.appendChild(fwBtn);

  // Sound toggle button
  const soundBtn = document.createElement('button');
  soundBtn.className = 'sg-btn';
  soundBtn.textContent = '🔇';
  soundBtn.title = 'Toggle ambient winter sound & chimes';
  soundBtn.addEventListener('click', () => {
    const on = hooks.onToggleSound();
    soundBtn.textContent = on ? '🔊' : '🔇';
    soundBtn.classList.toggle('active', on);
  });
  dock.appendChild(soundBtn);

  const sep1 = document.createElement('div');
  sep1.className = 'sg-sep';
  dock.appendChild(sep1);

  // Day/Night play/pause + slider + clock
  let playing = true;
  const timeWrap = document.createElement('div');
  timeWrap.className = 'sg-time-wrap';

  const playBtn = document.createElement('button');
  playBtn.className = 'sg-btn';
  playBtn.textContent = '⏸';
  playBtn.title = 'Pause / Resume day-night cycle';
  playBtn.addEventListener('click', () => {
    playing = !playing;
    playBtn.textContent = playing ? '⏸' : '▶';
    hooks.onToggleCycle(playing);
  });
  timeWrap.appendChild(playBtn);

  const slider = document.createElement('input');
  slider.type = 'range';
  slider.className = 'sg-slider';
  slider.min = '0';
  slider.max = '24';
  slider.step = '0.05';
  slider.value = initialHour.toFixed(2);
  slider.title = 'Time of day';
  slider.addEventListener('input', () => {
    const val = parseFloat(slider.value);
    clockEl.textContent = formatHour(val);
    hooks.onTimeScrub(val);
  });
  timeWrap.appendChild(slider);

  const clockEl = document.createElement('span');
  clockEl.className = 'sg-clock';
  clockEl.textContent = formatHour(initialHour);
  timeWrap.appendChild(clockEl);
  dock.appendChild(timeWrap);

  const sep2 = document.createElement('div');
  sep2.className = 'sg-sep';
  dock.appendChild(sep2);

  // Camera zoom presets
  const presetButtons = new Map<string, HTMLButtonElement>();
  for (const preset of CAMERA_PRESETS) {
    const btn = document.createElement('button');
    btn.className = 'sg-btn' + (preset.id === 'overview' ? ' active' : '');
    btn.textContent = preset.label;
    btn.addEventListener('click', () => {
      hooks.onSelectPreset(preset);
    });
    dock.appendChild(btn);
    presetButtons.set(preset.id, btn);
  }

  container.appendChild(dock);

  // Subtle fade-out hint
  const hint = document.createElement('div');
  hint.className = 'sg-hint';
  hint.textContent = 'Drag to orbit · Scroll to zoom in · Click globe to shake';
  container.appendChild(hint);
  window.setTimeout(() => {
    hint.style.opacity = '0';
  }, 6000);

  return {
    syncHour(hour: number) {
      if (document.activeElement !== slider) {
        slider.value = (((hour % 24) + 24) % 24).toFixed(2);
      }
      clockEl.textContent = formatHour(hour);
    },
    setActivePreset(id: string | null) {
      for (const [key, btn] of presetButtons) {
        btn.classList.toggle('active', key === id);
      }
    },
  };
}
