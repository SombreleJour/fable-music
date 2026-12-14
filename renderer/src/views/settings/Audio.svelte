<script>
  import { t } from '../../i18n/index.js';
  import { prefs, patchUserFile } from '../../stores/app.js';
  import { safe } from '../../actions.js';

  const c = $derived($prefs.config);
  const setConfig = safe((patch) => patchUserFile('config', patch));
</script>

<div class="form">
  <h3>{$t("Lecture")}</h3>
  <label for="quality">{$t("Qualité du streaming")}</label>
  <select id="quality" value={c.audioQuality} onchange={(e) => setConfig({ audioQuality: e.currentTarget.value })}>
    <option value="HIGH">{$t("Maximale (256 kbit/s AAC)")}</option>
    <option value="STANDARD">{$t("Standard (64 kbit/s, économise les données)")}</option>
  </select>
  <span></span>
  <p class="muted small">{$t("256 kbit/s est le maximum du lecteur web d’Apple (MusicKit JS). Le lossless et Dolby Atmos sont réservés aux applications officielles d’Apple et ne sont pas disponibles ici.")}</p>

  <label for="autoplay">{$t("Lecture automatique")}</label>
  <label class="row-ctl"><input id="autoplay" type="checkbox" checked={c.autoplay} onchange={(e) => setConfig({ autoplay: e.currentTarget.checked })} /> {$t("Continuer avec des morceaux similaires quand la file est terminée")}</label>

  <h3>{$t("Volume")}</h3>
  <label for="remember">{$t("Au démarrage")}</label>
  <label class="row-ctl"><input id="remember" type="checkbox" checked={c.rememberVolume} onchange={(e) => setConfig({ rememberVolume: e.currentTarget.checked })} /> {$t("Reprendre le dernier volume utilisé")}</label>

  <label for="startvol">{$t("Volume de départ")}</label>
  <div class="row-ctl">
    <input id="startvol" type="range" min="0" max="1" step="0.05" value={c.startVolume} disabled={c.rememberVolume} onchange={(e) => setConfig({ startVolume: +e.currentTarget.value })} />
    <span>{Math.round(c.startVolume * 100)} %</span>
    {#if c.rememberVolume}<span class="muted">{$t("(utilisé seulement si « reprendre » est décoché)")}</span>{/if}
  </div>

</div>
