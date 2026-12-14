<script>
  import { t, tr, confirmT } from '../../i18n/index.js';
  import { onMount, onDestroy } from 'svelte';
  import { prefs, patchUserFile, ask, toast } from '../../stores/app.js';
  import { EFFECTS, EQ_PRESETS, normalizeChain, defaultEffect, anyEnabled } from '../../lib/effects.js';
  import { level, effectsStatus } from '../../player/effects.js';
  import { safe } from '../../actions.js';

  // Local copy for smooth sliders; saved (debounced) to user/config.json → hot reload rebuilds the graph.
  let chain = $state.raw(normalizeChain($prefs.config.audioEffects));
  let presets = $state([]);
  let meterDb = $state(-Infinity);
  let timer;
  let raf;

  function commit(next) {
    chain = next;
    clearTimeout(timer);
    timer = setTimeout(() => patchUserFile('config', { audioEffects: chain }), 250);
  }
  const update = (i, patch) => commit(chain.map((e, n) => (n === i ? { ...e, ...patch } : e)));
  const setParam = (i, key, value) => update(i, { params: { ...chain[i].params, [key]: value } });

  async function loadPresetList() { presets = (await window.app.userList()).presets; }
  const savePreset = safe(async () => {
    const name = await ask('Enregistrer le préréglage', { placeholder: 'Nom (lettres, chiffres, espaces)', confirm: 'Enregistrer' });
    if (!name) return;
    await window.app.userWrite(`audio-presets/${name}`, { chain });
    await loadPresetList();
    toast(tr('Préréglage « {name} » enregistré', { name }));
  });
  const loadPreset = safe(async (name) => {
    const data = JSON.parse((await window.app.userRead(`audio-presets/${name}`)) || '{}');
    commit(normalizeChain(data.chain));
    toast(tr('Préréglage « {name} » chargé', { name }));
  });
  const deletePreset = safe(async (name) => {
    if (!confirmT('Supprimer le préréglage « {name} » ?', { name })) return;
    await window.app.userDelete(`audio-presets/${name}`);
    await loadPresetList();
  });

  function fmt(p, v) {
    if (p.kind === 'bool') return '';
    const n = Math.abs(v) < 10 && p.step < 1 ? Number(v).toFixed(p.step < 0.01 ? 3 : 2) : v;
    return `${n}${p.unit ? ` ${p.unit}` : ''}`;
  }

  onMount(() => {
    loadPresetList();
    const tick = () => { meterDb = level(); raf = requestAnimationFrame(tick); };
    tick();
  });
  onDestroy(() => {
    cancelAnimationFrame(raf);
    if (timer) { clearTimeout(timer); patchUserFile('config', { audioEffects: chain }); }
  });

  const meterPct = $derived(Number.isFinite(meterDb) ? Math.max(0, Math.min(100, ((meterDb + 60) / 60) * 100)) : 0);
</script>

<div class="admin-box">
  <p class="muted">
    {$t('Chaîne d’effets appliquée au son, de haut en bas, comme dans EasyEffects (ordre fixe).')}
    {$t('Les effets sont désactivés par défaut : la musique ne passe par cette chaîne que si au moins un effet est actif.')}
  </p>
  {#if $effectsStatus.blocked}
    <p class="error">{$t("Le son était coupé avec les effets actifs (protection DRM) : ils ont été désactivés. Recharge l’application (Ctrl+R) pour retrouver le son.")}</p>
  {/if}
  <div class="row-ctl">
    <span>{$t("Sortie")}</span>
    <div class="meter" aria-label={$t("Niveau de sortie")}><div style="width: {meterPct}%"></div></div>
    <span class="muted">{anyEnabled(chain) ? (Number.isFinite(meterDb) ? `${meterDb.toFixed(1)} dB` : $t('silence')) : $t('effets inactifs')}</span>
  </div>
  <div class="row-ctl">
    <button onclick={savePreset}>{$t("Enregistrer comme préréglage…")}</button>
    {#each presets as p}
      <span class="chip-group"><button class="chip" onclick={() => loadPreset(p)}>{p}</button><button class="icon small" onclick={() => deletePreset(p)} aria-label={$t('Supprimer {name}', { name: p })}>✕</button></span>
    {/each}
    <button class="small" onclick={() => commit(normalizeChain(null))}>{$t("Tout réinitialiser")}</button>
  </div>
</div>

<div class="fx-chain">
  {#each chain as fx, i (fx.type)}
    {@const def = EFFECTS[fx.type]}
    <section class="fx-card" class:off={!fx.enabled} aria-label={$t(def.label)}>
      <header>
        <strong>{i + 1}. {$t(def.label)}</strong>
        <button class="small" onclick={() => update(i, { params: defaultEffect(fx.type).params })}>{$t("Réinitialiser")}</button>
        <label class="row-ctl"><input type="checkbox" checked={fx.enabled} onchange={(e) => update(i, { enabled: e.currentTarget.checked })} /> {$t("Actif")}</label>
      </header>

      {#if fx.type === 'equalizer'}
        <div class="row-ctl" style="margin-top: 8px">
          <span class="muted">{$t("Préréglages :")}</span>
          {#each Object.keys(EQ_PRESETS) as name}
            <button class="small" onclick={() => update(i, { params: { ...fx.params, ...EQ_PRESETS[name] } })}>{$t(name)}</button>
          {/each}
        </div>
        <div class="fx-params">
          <label class="fx-param">{$t('Préampli')} : {fmt(def.params.preamp, fx.params.preamp)}
            <input type="range" min={def.params.preamp.min} max={def.params.preamp.max} step={def.params.preamp.step} value={fx.params.preamp} oninput={(e) => setParam(i, 'preamp', +e.currentTarget.value)} />
          </label>
        </div>
        <div class="eq-bands">
          {#each Array(10) as _, b}
            {@const p = def.params[`b${b}`]}
            <label>
              <span>{fx.params[`b${b}`] > 0 ? '+' : ''}{fx.params[`b${b}`]}</span>
              <input type="range" min={p.min} max={p.max} step={p.step} value={fx.params[`b${b}`]} oninput={(e) => setParam(i, `b${b}`, +e.currentTarget.value)} aria-label="{p.label}" />
              <span>{p.label}</span>
            </label>
          {/each}
        </div>
      {:else}
        <div class="fx-params">
          {#each Object.entries(def.params) as [key, p]}
            {#if p.kind === 'bool'}
              <label class="fx-param row-ctl"><input type="checkbox" checked={fx.params[key]} onchange={(e) => setParam(i, key, e.currentTarget.checked)} /> {$t(p.label)}</label>
            {:else}
              <label class="fx-param">{$t(p.label)} : {fmt(p, fx.params[key])}
                <input type="range" min={p.min} max={p.max} step={p.step} value={fx.params[key]} oninput={(e) => setParam(i, key, +e.currentTarget.value)} />
              </label>
            {/if}
          {/each}
        </div>
      {/if}
    </section>
  {/each}
</div>
