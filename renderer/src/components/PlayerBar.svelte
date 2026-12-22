<script>
  import Icon from './Icon.svelte';
  import {
    player, toggle, next, previous, seek, setVolume, toggleShuffle, cycleRepeat,
  } from '../player/musickit.js';
  import { artwork, clock } from '../lib/format.js';
  import { openArtist, openAlbum } from '../actions.js';
  import { t } from '../i18n/index.js';

  let { queueOpen = false, ontogglequeue } = $props();

  const REPEAT_LABEL = ['Répétition désactivée', 'Répéter le morceau', 'Répéter tout'];
  let a = $derived($player.item?.attributes);
  let lastVolume = 1;
  let volumeIcon = $derived($player.volume === 0 ? 'volumeOff' : $player.volume < 0.5 ? 'volumeLow' : 'volume');

  // While the slider is held, the player's own updates must not move it.
  let held = $state(null);
  let seeking = 0;
  function release(e) {
    const n = ++seeking;
    Promise.resolve(seek(+e.currentTarget.value))
      .catch((err) => console.warn('[lecture] saut impossible :', err?.message || err))
      .finally(() => { if (n === seeking) { seeking = 0; held = null; } });
  }
  const letGo = () => setTimeout(() => { if (!seeking) held = null; }); // released where it started: no change event

  function toggleMute() {
    if ($player.volume > 0) { lastVolume = $player.volume; setVolume(0); } else setVolume(lastVolume || 1);
  }
</script>

<footer class="playerbar">
  <div class="now">
    {#if a}
      <img src={artwork(a, 52)} alt="" width="52" height="52" />
      <div>
        <button class="link now-title" onclick={() => openAlbum($player.item)} title={$t('Aller à l’album')}>{a.name}</button>
        <span class="muted">
          <button class="link" onclick={(e) => openArtist($player.item, e)} title={$t('Aller à l’artiste')}>{a.artistName}</button>{#if a.albumName} — <button class="link" onclick={() => openAlbum($player.item)} title={$t('Aller à l’album')}>{a.albumName}</button>{/if}
        </span>
      </div>
    {:else}
      <span class="muted">{$t('Rien en lecture')}</span>
    {/if}
  </div>

  <div class="controls">
    <div class="buttons">
      <button class="ctl" class:on={$player.shuffle} onclick={toggleShuffle} title={$t('Aléatoire')} aria-label={$t('Aléatoire')} aria-pressed={$player.shuffle}><Icon name="shuffle" /></button>
      <button class="ctl" onclick={previous} title={$t('Précédent')} aria-label={$t('Précédent')}><Icon name="previous" size={24} /></button>
      <button class="ctl play" onclick={toggle} title={$t($player.playing ? 'Pause' : 'Lire')} aria-label={$t($player.playing ? 'Pause' : 'Lire')}><Icon name={$player.playing ? 'pause' : 'play'} size={24} /></button>
      <button class="ctl" onclick={next} title={$t('Suivant')} aria-label={$t('Suivant')}><Icon name="next" size={24} /></button>
      <button class="ctl" class:on={$player.repeat > 0} onclick={cycleRepeat} title={$t(REPEAT_LABEL[$player.repeat])} aria-label={$t(REPEAT_LABEL[$player.repeat])}><Icon name={$player.repeat === 1 ? 'repeatOne' : 'repeat'} /></button>
    </div>
    <div class="seek">
      <span>{clock($player.time)}</span>
      <input type="range" min="0" max={$player.duration || 0} step="1" value={held ?? $player.time} oninput={(e) => (held = +e.currentTarget.value)} onchange={release} onpointerup={letGo} onpointercancel={letGo} aria-label={$t('Position')} />
      <span>{clock($player.duration)}</span>
    </div>
    {#if $player.error}<p class="error small">{$player.error}</p>{/if}
  </div>

  <div class="volume">
    <button class="ctl" class:on={queueOpen} onclick={ontogglequeue} title={$t('File d’attente')} aria-label={$t('File d’attente')} aria-pressed={queueOpen}><Icon name="queue" /></button>
    <button class="ctl" onclick={toggleMute} title={$t($player.volume === 0 ? 'Rétablir le son' : 'Couper le son')} aria-label={$t($player.volume === 0 ? 'Rétablir le son' : 'Couper le son')}><Icon name={volumeIcon} /></button>
    <input type="range" min="0" max="1" step="0.01" value={$player.volume} oninput={(e) => setVolume(+e.currentTarget.value)} aria-label={$t('Volume')} />
  </div>
</footer>
