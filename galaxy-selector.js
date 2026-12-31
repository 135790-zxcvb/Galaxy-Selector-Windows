// Self-contained Galaxy Model Selector component designed for drop-in Codex Desktop integration.
// Follows Codex's nativeProps contract: { models, model, reasoningEffort, selectedServiceTier,
// onSelectModel(modelId, effort), onSelectServiceTier(tier) }.

import { CelestialRenderer } from './celestial-renderer.js';
import { CelestialAudio } from './audio-synth.js';

export const EFFORT_ORDER = ['low', 'medium', 'high', 'xhigh', 'max', 'ultra'];
export const FAMILY_ORDER = ['luna', 'terra', 'sol', 'astra'];

const EFFORT_LABELS = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  xhigh: 'Extra High',
  max: 'Max',
  ultra: 'Ultra',
  persistent: 'Persistent',
};

const TIER_CYCLE = ['default', 'fast', 'ultrafast'];
const TIER_LABELS = {
  default: 'Standard Speed',
  fast: 'Fast Mode',
  ultrafast: 'Ultrafast Mode',
};

// Infer celestial family from model id (compatible with Codex model slugs).
export function inferFamily(modelId = '') {
  const id = String(modelId).toLowerCase();
  if (id.includes('astra')) return 'astra';
  if (id.includes('sol')) return 'sol';
  if (id.includes('terra')) return 'terra';
  if (id.includes('luna')) return 'luna';
  return 'astra';
}

let svgMaskSeq = 0;
// Tailored SVG micro-icons matching the video for each celestial family.
function levelIconSVG(family, levelIndex, totalLevels = 6) {
  const denom = Math.max(1, totalLevels - 1);
  const t = levelIndex / denom; // 0..1
  const scaled6 = Math.round(t * 5);
  if (family === 'astra') {
    // 6 increasing spiral galaxy complexities (pinpoint dot -> full 2-arm spiral)
    if (scaled6 === 0) {
      return `<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="2.2" fill="currentColor"/></svg>`;
    }
    if (scaled6 === 1) {
      return `<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M12 10c1.8-.3 3.2.5 3.6 1.8M12 14c-1.8.3-3.2-.5-3.6-1.8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`;
    }
    if (scaled6 === 2) {
      return `<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="2.1" fill="currentColor"/><path d="M12 9.5c2.6-.7 5.1.8 5.2 3.1M12 14.5c-2.6.7-5.1-.8-5.2-3.1" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`;
    }
    if (scaled6 === 3) {
      return `<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="2.3" fill="currentColor"/><path d="M11 9.2c3.2-1.4 6.8.5 6.8 3.6 0 1.4-.7 2.6-1.8 3.3M13 14.8c-3.2 1.4-6.8-.5-6.8-3.6 0-1.4.7-2.6 1.8-3.3" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`;
    }
    if (scaled6 === 4) {
      return `<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="2.5" fill="currentColor"/><path d="M10.5 8.8c3.6-2 8.2.2 8.2 4.1 0 2.3-1.6 4.2-3.9 4.8M13.5 15.2c-3.6 2-8.2-.2-8.2-4.1 0-2.3 1.6-4.2 3.9-4.8" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/></svg>`;
    }
    return `<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="2.6" fill="currentColor"/><path d="M10.2 8.2c4.1-2.5 9.3.1 9.3 4.6 0 3.1-2.4 5.5-5.6 5.9M13.8 15.8c-4.1 2.5-9.3-.1-9.3-4.6 0-3.1 2.4-5.5 5.6-5.9" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M14.5 9.5c2 .6 3.1 2.3 2.7 4.2M9.5 14.5c-2-.6-3.1-2.3-2.7-4.2" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" opacity="0.8"/></svg>`;
  }

  if (family === 'sol') {
    // Eclipse / solar illumination phases (dark planet slides right as effort increases)
    const id = `gms-sol-${++svgMaskSeq}`;
    const eclipseDx = 2.6 + t * 14.5;
    return `<svg viewBox="0 0 24 24" fill="none">
      <defs><mask id="${id}"><rect width="24" height="24" fill="white"/>${t < 0.99 ? `<circle cx="${(12 + eclipseDx).toFixed(1)}" cy="12" r="7.5" fill="black"/>` : ''}</mask></defs>
      <circle cx="12" cy="12" r="7.2" fill="currentColor" mask="url(#${id})"/>
      <circle cx="12" cy="12" r="7.2" stroke="currentColor" stroke-width="1.2" opacity="0.45"/>
    </svg>`;
  }

  if (family === 'terra') {
    // Globe illumination / city-light density icons
    const dots = [
      [[12, 12]],
      [[10, 10], [14, 13]],
      [[9.5, 9.5], [13.5, 10.5], [11.5, 14.5]],
      [[9, 9.5], [13, 9], [14.5, 12.5], [10.5, 14.5], [12, 11.5]],
      [[8.8, 9.2], [11.8, 8.6], [14.8, 10.2], [9.8, 12.8], [13.2, 13.8], [15.2, 13], [11.5, 11.4]],
      [[8.5, 9.5], [11.2, 8.2], [14.2, 9.2], [15.8, 11.8], [9.2, 12.5], [12, 11.5], [14.5, 14], [11, 15.2], [13.2, 15.4]],
    ][scaled6];
    const dotMarkup = dots.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${scaled6 >= 4 ? 1.15 : 1.05}" fill="currentColor"/>`).join('');
    return `<svg viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="7.4" stroke="currentColor" stroke-width="1.25" opacity="${(0.45 + t * 0.5).toFixed(2)}"/>
      ${scaled6 >= 2 ? `<ellipse cx="12" cy="12" rx="3.4" ry="7.4" stroke="currentColor" stroke-width="0.9" opacity="0.32"/>` : ''}
      ${scaled6 >= 3 ? `<path d="M4.8 12h14.4" stroke="currentColor" stroke-width="0.9" opacity="0.32"/>` : ''}
      ${dotMarkup}
    </svg>`;
  }

  // Luna: exact lunar phases across N levels (0 -> thin left crescent, 0.5 -> exact half moon, 1 -> full moon)
  const illum = 0.16 + t * 0.84;
  const r = 7.2;
  let path = '';
  if (illum >= 0.99) {
    path = `<circle cx="12" cy="12" r="${r}" fill="currentColor"/>`;
  } else if (Math.abs(illum - 0.5) < 0.03) {
    path = `<path d="M12 ${12 - r} A ${r} ${r} 0 0 0 12 ${12 + r} Z" fill="currentColor"/>`;
  } else {
    const rx = Math.max(0.2, Math.abs(1 - 2 * illum) * r);
    const sweep = illum < 0.5 ? 1 : 0;
    path = `<path d="M12 ${12 - r} A ${r} ${r} 0 0 0 12 ${12 + r} A ${rx.toFixed(2)} ${r} 0 0 ${sweep} 12 ${12 - r} Z" fill="currentColor"/>`;
  }
  return `<svg viewBox="0 0 24 24" fill="none">
    <circle cx="12" cy="12" r="${r}" stroke="currentColor" stroke-width="1.2" opacity="0.4"/>
    ${path}
  </svg>`;
}

const BOLT_SVG = `<svg viewBox="0 0 16 16" fill="currentColor"><path d="M9.3 1.5L3.4 9.1h4.1l-.8 5.4 5.9-7.6H8.5l.8-5.4z"/></svg>`;
const RESET_SVG = `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 10a5.5 5.5 0 1 0 1.4-3.7L4 8"/><path d="M4 4.5V8h3.5"/></svg>`;
const INFINITY_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M18.178 8c5.096 0 5.096 8 0 8-5.095 0-7.133-8-12.739-8-4.585 0-4.585 8 0 8 5.606 0 7.644-8 12.74-8z"/></svg>`;

export function createGalaxySelector(container, initialOptions = {}) {
  const audio = new CelestialAudio();
  const state = {
    models: [],
    model: '',
    reasoningEffort: 'max',
    selectedServiceTier: 'default',
    onSelectModel: () => {},
    onSelectServiceTier: () => {},
    open: false,
    submodelsOpen: false,
    lastNonPersistentEffort: 'max',
    families: [...FAMILY_ORDER],
    familyMap: new Map(),
  };

  // Build DOM
  const root = document.createElement('div');
  root.className = 'gms-root';
  root.innerHTML = `
    <div class="gms-popover" role="dialog" aria-label="Model and reasoning selector" data-open="false" data-codex-escape-boundary="">
      <canvas class="gms-canvas"></canvas>
      <canvas class="gms-overlay"></canvas>
      <div class="gms-header">
        <button type="button" class="gms-icon-btn gms-speed-btn" title="Speed mode" aria-label="Toggle speed mode">${BOLT_SVG}</button>
        <div class="gms-title-wrap">
          <div class="gms-effort-title">Max</div>
          <button type="button" class="gms-model-trigger" aria-expanded="false">
            <span class="gms-model-name">GPT-6.3 Astra</span>
            <span aria-hidden="true">›</span>
          </button>
        </div>
        <button type="button" class="gms-icon-btn gms-reset-btn" title="Reset reasoning effort" aria-label="Reset reasoning effort">${RESET_SVG}</button>
      </div>
      <div class="gms-submodels" data-open="false" role="menu"></div>
      <div class="gms-footer" data-persistent="false">
        <div class="gms-levels-group" role="radiogroup" aria-label="Reasoning effort"></div>
        <div class="gms-divider" aria-hidden="true"></div>
        <button type="button" class="gms-infinity-btn" aria-pressed="false" title="Persistent mode">${INFINITY_SVG}</button>
      </div>
    </div>
    <button type="button" class="gms-pill" aria-haspopup="dialog" aria-expanded="false">
      <span class="gms-pill-bolt" data-tier="default">${BOLT_SVG}</span>
      <span class="gms-pill-label">GPT-6.3 Astra</span>
      <span class="gms-pill-glyph"></span>
    </button>
  `;
  container.appendChild(root);

  const popover = root.querySelector('.gms-popover');
  popover.inert = true;
  const canvas = root.querySelector('.gms-canvas');
  const overlay = root.querySelector('.gms-overlay');
  const speedBtn = root.querySelector('.gms-speed-btn');
  const resetBtn = root.querySelector('.gms-reset-btn');
  const effortTitle = root.querySelector('.gms-effort-title');
  const modelTrigger = root.querySelector('.gms-model-trigger');
  const modelNameEl = root.querySelector('.gms-model-name');
  const submodelsEl = root.querySelector('.gms-submodels');
  const footer = root.querySelector('.gms-footer');
  const levelsGroup = root.querySelector('.gms-levels-group');
  const infinityBtn = root.querySelector('.gms-infinity-btn');
  const pill = root.querySelector('.gms-pill');
  const pillBolt = root.querySelector('.gms-pill-bolt');
  const pillLabel = root.querySelector('.gms-pill-label');
  const pillGlyph = root.querySelector('.gms-pill-glyph');

  const renderer = new CelestialRenderer(canvas, overlay);
  const resizeObserver = new ResizeObserver(() => renderer.resize());
  resizeObserver.observe(popover);

  function getModelObj(id = state.model) {
    return state.models.find((m) => m.model === id) || state.models[0] || null;
  }

  function getModelEfforts(modelObj) {
    if (!modelObj) return EFFORT_ORDER;
    const raw = modelObj.supportedReasoningEfforts || [];
    const list = raw.map((e) => (typeof e === 'string' ? e : e?.reasoningEffort)).filter(Boolean);
    return list.length ? list : EFFORT_ORDER;
  }

  function supportsPersistent(modelObj) {
    return getModelEfforts(modelObj).includes('persistent');
  }

  function standardEfforts(modelObj) {
    const all = getModelEfforts(modelObj).filter((e) => e !== 'persistent');
    return all.length ? all : EFFORT_ORDER;
  }

  function closestEffort(modelObj, wanted) {
    const all = getModelEfforts(modelObj);
    if (all.includes(wanted)) return wanted;
    if (wanted === 'persistent') {
      const std = standardEfforts(modelObj);
      return std[std.length - 1] || modelObj?.defaultReasoningEffort || 'high';
    }
    const rank = EFFORT_ORDER.indexOf(wanted);
    if (rank >= 0) {
      for (let d = 1; d < EFFORT_ORDER.length; d++) {
        if (all.includes(EFFORT_ORDER[rank - d])) return EFFORT_ORDER[rank - d];
        if (all.includes(EFFORT_ORDER[rank + d])) return EFFORT_ORDER[rank + d];
      }
    }
    return modelObj?.defaultReasoningEffort || all[0] || 'high';
  }

  function indexFamilies() {
    state.familyMap.clear();
    for (const fam of FAMILY_ORDER) state.familyMap.set(fam, []);
    for (const m of state.models) {
      const fam = m.family || inferFamily(m.model);
      if (!state.familyMap.has(fam)) state.familyMap.set(fam, []);
      state.familyMap.get(fam).push(m);
    }
    state.families = FAMILY_ORDER.filter((f) => (state.familyMap.get(f) || []).length > 0);
    if (!state.families.length) state.families = [...FAMILY_ORDER];
  }

  function currentFamilyIndex() {
    const m = getModelObj();
    const fam = m?.family || inferFamily(m?.model);
    const idx = state.families.indexOf(fam);
    return idx >= 0 ? idx : state.families.length - 1;
  }

  function currentEffortNorm(effort = state.reasoningEffort, modelObj = getModelObj()) {
    const std = standardEfforts(modelObj);
    const eff = effort === 'persistent' ? state.lastNonPersistentEffort : effort;
    const idx = std.indexOf(eff);
    const clampedIdx = idx >= 0 ? idx : Math.max(0, std.length - 2);
    return std.length > 1 ? clampedIdx / (std.length - 1) : 1;
  }

  function syncUI(immediateRenderer = false) {
    const m = getModelObj();
    if (!m) return;
    const fam = m.family || inferFamily(m.model);
    const famIdx = currentFamilyIndex();
    const isPersistent = state.reasoningEffort === 'persistent' && supportsPersistent(m);
    const std = standardEfforts(m);
    const effIdx = Math.max(0, std.indexOf(isPersistent ? state.lastNonPersistentEffort : state.reasoningEffort));
    const displayName = m.displayName || m.model;

    // Header
    effortTitle.textContent = EFFORT_LABELS[isPersistent ? 'persistent' : state.reasoningEffort] || state.reasoningEffort;
    modelNameEl.textContent = displayName;
    speedBtn.dataset.tier = state.selectedServiceTier || 'default';
    speedBtn.title = TIER_LABELS[state.selectedServiceTier] || 'Speed mode';

    // Pill button
    pillBolt.dataset.tier = state.selectedServiceTier || 'default';
    pillLabel.textContent = displayName;
    pillGlyph.innerHTML = isPersistent
      ? INFINITY_SVG
      : levelIconSVG(fam, effIdx, std.length);

    // Bottom 6 level buttons
    footer.dataset.persistent = String(isPersistent);
    levelsGroup.innerHTML = '';
    std.forEach((level, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gms-level-btn';
      btn.dataset.effort = level;
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-pressed', String(!isPersistent && state.reasoningEffort === level));
      btn.setAttribute('aria-label', EFFORT_LABELS[level] || level);
      btn.title = EFFORT_LABELS[level] || level;
      const iconIdx = std.length > 1 ? Math.round((idx / (std.length - 1)) * 5) : 5;
      btn.innerHTML = levelIconSVG(fam, idx, std.length);
      btn.addEventListener('click', () => commitSelection(m.model, level, true));
      levelsGroup.appendChild(btn);
    });

    // Infinity button (only enabled for models supporting persistent, e.g. GPT-6.3 Astra)
    const canPersist = supportsPersistent(m);
    infinityBtn.disabled = !canPersist;
    infinityBtn.style.display = root.querySelector('.gms-divider').style.display = canPersist ? '' : 'none';
    speedBtn.disabled = (state.tiers || TIER_CYCLE).length < 2;
    infinityBtn.setAttribute('aria-pressed', String(isPersistent));
    infinityBtn.title = canPersist ? 'Persistent mode (∞)' : `${displayName} 不支持持续模式`;

    // Submodel menu
    const siblings = state.familyMap.get(fam) || [];
    submodelsEl.innerHTML = '';
    siblings.forEach((sib) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'gms-submodel-item';
      item.disabled = Boolean(sib.disabled);
      item.setAttribute('aria-pressed', String(sib.model === m.model));
      const ctxLabel = sib.contextWindow ? `${Math.round(sib.contextWindow / 1000)}k` : '';
      item.innerHTML = '<span></span><span class="gms-submodel-meta"></span>';
      item.firstChild.textContent = sib.displayName || sib.model;
      item.lastChild.textContent = ctxLabel;
      item.addEventListener('click', () => {
        setSubmodelsOpen(false);
        const nextEffort = closestEffort(sib, state.reasoningEffort);
        commitSelection(sib.model, nextEffort, true);
      });
      submodelsEl.appendChild(item);
    });

    // Renderer target
    renderer.setTarget({
      families: state.families,
      familyIndex: famIdx,
      effortNorm: currentEffortNorm(state.reasoningEffort, m),
      persistent: isPersistent,
      dragCarouselOffset: 0,
      immediate: immediateRenderer,
    });
  }

  function commitSelection(modelId, effort, playAudio = false) {
    const prevModel = state.model;
    const prevEffort = state.reasoningEffort;
    const targetModel = getModelObj(modelId);
    if (!targetModel) return;

    const resolvedEffort = closestEffort(targetModel, effort);
    if (resolvedEffort !== 'persistent') {
      state.lastNonPersistentEffort = resolvedEffort;
    }

    state.model = targetModel.model;
    state.reasoningEffort = resolvedEffort;
    syncUI(false);

    if (playAudio) {
      if (prevModel !== state.model) {
        audio.playSwitch();
      } else if (prevEffort !== resolvedEffort) {
        if (resolvedEffort === 'persistent' || prevEffort === 'persistent') {
          audio.playPersistent(resolvedEffort === 'persistent');
        } else {
          const std = standardEfforts(targetModel);
          audio.playStep(Math.max(0, std.indexOf(resolvedEffort)));
        }
      }
    }

    if (prevModel !== state.model || prevEffort !== state.reasoningEffort) {
      state.onSelectModel(state.model, state.reasoningEffort);
    }
  }

  function switchFamilyByDelta(delta) {
    const curIdx = currentFamilyIndex();
    const nextIdx = Math.max(0, Math.min(state.families.length - 1, curIdx + delta));
    if (nextIdx === curIdx) return false;
    const nextFam = state.families[nextIdx];
    const candidates = (state.familyMap.get(nextFam) || []).filter((m) => !m.disabled);
    const nextModel = candidates[0];
    if (!nextModel) return false;
    const nextEffort = closestEffort(nextModel, state.reasoningEffort);
    commitSelection(nextModel.model, nextEffort, true);
    return true;
  }

  function setSubmodelsOpen(flag) {
    state.submodelsOpen = Boolean(flag);
    submodelsEl.inert = !state.submodelsOpen;
    submodelsEl.dataset.open = String(state.submodelsOpen);
    modelTrigger.setAttribute('aria-expanded', String(state.submodelsOpen));
  }

  function setOpen(flag) {
    const next = Boolean(flag);
    if (state.open === next) return;
    state.open = next;
    if (!next && drag) {
      const { pointerId, startEffort, dragStartLast } = drag;
      drag = null;
      if (canvas.hasPointerCapture?.(pointerId)) canvas.releasePointerCapture(pointerId);
      state.reasoningEffort = startEffort;
      state.lastNonPersistentEffort = dragStartLast;
    }
    popover.inert = !next;
    popover.dataset.open = String(next);
    pill.setAttribute('aria-expanded', String(next));
    if (next) {
      setSubmodelsOpen(false);
      renderer.resize();
      syncUI(true);
      renderer.start();
    } else {
      setSubmodelsOpen(false);
      renderer.stop();
    }
  }

  // Interactive pointer gestures on the celestial canvas:
  // - Edge zones (left/right 23%) OR Persistent mode: carousel drag/click to switch celestial model
  // - Center zone (normal mode): smooth horizontal scrubbing across reasoning efforts
  let drag = null;

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    setSubmodelsOpen(false);
    canvas.setPointerCapture(e.pointerId);
    const rect = canvas.getBoundingClientRect();
    const localX = (e.clientX - rect.left) / rect.width;
    const m = getModelObj();
    const isPersistent = state.reasoningEffort === 'persistent' && supportsPersistent(m);
    const edgeZone = localX < 0.23 ? -1 : localX > 0.77 ? 1 : 0;

    drag = {
      dragStartLast: state.lastNonPersistentEffort,
      startModel: state.model, startEffort: state.reasoningEffort,
      pointerId: e.pointerId,
      startX: e.clientX,
      lastX: e.clientX,
      moved: false,
      edgeZone,
      mode: isPersistent || edgeZone !== 0 ? 'carousel' : 'effort',
      startNorm: currentEffortNorm(state.reasoningEffort, m),
      lastStepIndex: standardEfforts(m).indexOf(state.reasoningEffort),
    };
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const dx = e.clientX - drag.startX;
    if (Math.abs(dx) > 4) drag.moved = true;
    const rect = canvas.getBoundingClientRect();
    const m = getModelObj();

    if (drag.mode === 'carousel') {
      const offset = -dx / (rect.width * 0.55);
      const curIdx = currentFamilyIndex();
      // Rubber-band clamp at edges
      const minOff = -curIdx - 0.18;
      const maxOff = state.families.length - 1 - curIdx + 0.18;
      const clamped = Math.max(minOff, Math.min(maxOff, offset));
      renderer.setTarget({
        familyIndex: curIdx,
        dragCarouselOffset: clamped,
      });
    } else {
      const std = standardEfforts(m);
      const span = rect.width * 0.58;
      const norm = Math.max(0, Math.min(1, drag.startNorm + dx / span));
      const stepIndex = Math.round(norm * (std.length - 1));

      renderer.setTarget({ effortNorm: norm });

      if (stepIndex !== drag.lastStepIndex && std[stepIndex]) {
        drag.lastStepIndex = stepIndex;
        const level = std[stepIndex];
        state.reasoningEffort = level;
        state.lastNonPersistentEffort = level;
        effortTitle.textContent = EFFORT_LABELS[level] || level;
        const fam = m.family || inferFamily(m.model);
        pillGlyph.innerHTML = levelIconSVG(fam, stepIndex, std.length);
        levelsGroup.querySelectorAll('.gms-level-btn').forEach((b) => {
          b.setAttribute('aria-pressed', String(b.dataset.effort === level));
        });
        audio.playStep(stepIndex);
        // Preview only until release.
      }
    }
  });

  function endDrag(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const finished = drag;
    drag = null;
    try { canvas.releasePointerCapture(e.pointerId); } catch {}

    const rect = canvas.getBoundingClientRect();
    const dx = e.clientX - finished.startX;
    if (finished.startModel !== state.model) return;
    if (e.type === 'pointercancel') {
      state.reasoningEffort = finished.startEffort;
      state.lastNonPersistentEffort = finished.dragStartLast;
      syncUI(false);
      return;
    }

    if (finished.mode === 'carousel') {
      if (!finished.moved && finished.edgeZone !== 0) {
        switchFamilyByDelta(finished.edgeZone);
      } else if (Math.abs(dx) > rect.width * 0.16) {
        switchFamilyByDelta(dx < 0 ? 1 : -1);
      } else {
        // Snap back
        syncUI(false);
      }
    } else {
      if (finished.startEffort !== state.reasoningEffort) state.onSelectModel(state.model, state.reasoningEffort);
      syncUI(false);
    }
  }

  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  // Controls event wiring
  pill.addEventListener('click', (e) => {
    e.stopPropagation();
    setOpen(!state.open);
  });

  speedBtn.addEventListener('click', () => {
    const cycle = state.tiers || TIER_CYCLE;
    const idx = cycle.indexOf(state.selectedServiceTier || 'default');
    const next = cycle[(idx + 1) % cycle.length];
    state.selectedServiceTier = next;
    syncUI(false);
    audio.playStep(next === 'ultrafast' ? 5 : next === 'fast' ? 3 : 1);
    state.onSelectServiceTier(next);
  });

  resetBtn.addEventListener('click', () => {
    const m = getModelObj();
    if (!m) return;
    const def = m.defaultReasoningEffort || 'high';
    commitSelection(m.model, def, true);
  });

  modelTrigger.addEventListener('click', (e) => {
    e.stopPropagation();
    setSubmodelsOpen(!state.submodelsOpen);
  });

  infinityBtn.addEventListener('click', () => {
    const m = getModelObj();
    if (!m || !supportsPersistent(m)) return;
    const next = state.reasoningEffort === 'persistent'
      ? closestEffort(m, state.lastNonPersistentEffort || m.defaultReasoningEffort || 'max')
      : 'persistent';
    commitSelection(m.model, next, true);
  });

  // Close on outside click or Escape
  const onDocPointerDown = (e) => {
    if (!state.open) return;
    if (!e.composedPath().includes(root)) setOpen(false);
  };
  const onDocKeyDown = (e) => {
    if (!state.open) return;
    if (e.key === 'Escape') {
      if (state.submodelsOpen) {
        setSubmodelsOpen(false);
      } else {
        setOpen(false);
        pill.focus({ preventScroll: true });
      }
      e.preventDefault();
      return;
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const dir = e.key === 'ArrowRight' ? 1 : -1;
      const m = getModelObj();
      if (e.shiftKey || state.reasoningEffort === 'persistent') {
        switchFamilyByDelta(dir);
      } else if (m) {
        const std = standardEfforts(m);
        const cur = std.indexOf(state.reasoningEffort);
        const nextIdx = Math.max(0, Math.min(std.length - 1, (cur < 0 ? 0 : cur) + dir));
        if (std[nextIdx]) commitSelection(m.model, std[nextIdx], true);
      }
      e.preventDefault();
    }
  };
  document.addEventListener('pointerdown', onDocPointerDown);
  document.addEventListener('keydown', onDocKeyDown);

  function update(next = {}) {
    if (Array.isArray(next.tiers)) state.tiers = next.tiers;
    if (Array.isArray(next.models)) {
      state.models = next.models;
      indexFamilies();
    }
    if (typeof next.model === 'string') state.model = next.model;
    if (typeof next.reasoningEffort === 'string') {
      state.reasoningEffort = next.reasoningEffort;
      if (next.reasoningEffort !== 'persistent') {
        state.lastNonPersistentEffort = next.reasoningEffort;
      }
    }
    if (typeof next.selectedServiceTier === 'string') {
      state.selectedServiceTier = next.selectedServiceTier;
    }
    if (typeof next.onSelectModel === 'function') state.onSelectModel = next.onSelectModel;
    if (typeof next.onSelectServiceTier === 'function') state.onSelectServiceTier = next.onSelectServiceTier;
    if (typeof next.soundEnabled === 'boolean') audio.setEnabled(next.soundEnabled);
    syncUI(!state.open);
  }

  update(initialOptions);

  return {
    root,
    update,
    open: () => setOpen(true),
    close: () => setOpen(false),
    setSoundEnabled: (flag) => audio.setEnabled(flag),
    destroy() {
      renderer.stop();
      audio.ctx?.close().catch(()=>{});
      renderer.gl?.getExtension('WEBGL_lose_context')?.loseContext();
      resizeObserver.disconnect();
      document.removeEventListener('pointerdown', onDocPointerDown);
      document.removeEventListener('keydown', onDocKeyDown);
      root.remove();
    },
  };
}
