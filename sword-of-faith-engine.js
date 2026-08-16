/* ============================================================
   SWORD OF FAITH — Story JavaScript (Engine + Builder)
   Paste this whole file into Twine's "Story JavaScript" editor.

   DIALOGUE NOW WORKS LIKE A VISUAL NOVEL
   ------------------------------------------------------------
   Instead of one long scrolling block of text, a scene's dialogue
   is a list of LINES. One line shows at a time — name tag, text,
   a bounce-arrow prompt — and clicking (or tapping, or pressing
   Space/Enter) advances to the next. Only once every line has
   been shown do the passage's actual links/choices appear.

   PER-PASSAGE SYNTAX
   ------------------------------------------------------------
   <div class="scene"
        data-scene='{
          "bg": ["castle"],
          "sprites": [
            {"id":"knight","src":"knight","pos":"left","name":"The Soldier"},
            {"id":"guardian","src":"guardian","pos":"right","name":"The Guardian"}
          ],
          "label": "Start",
          "music": "theme"
        }'
        data-lines='[
          {"speaker":"narrator","text":"The threshold is not a door."},
          {"speaker":"guardian","text":"Another comes bearing the old dream."},
          {"speaker":["knight","guardian"],"text":"Neither of you moves."},
          {"speaker":"knight","text":"I will not fall here.",
           "sprites":[{"id":"knight","src":"knight_determined"}],
           "audio":"vow.mp3"}
        ]'>
   <div class="dialogue-box">
     <div class="choices">
       Your [[Links->Target]] and any (if:)/(set:) macros go here,
       exactly like before. They stay hidden until the lines above
       finish playing out.
     </div>
   </div>
   </div>

   - Every sprite in "sprites" needs an "id" (used for speaker
     matching) and can have a "name" (shown on the tag when they
     talk — leave it out and the id is shown instead).
   - A line's "speaker" is a single id, an array of ids (for a
     shared moment — everyone listed lights up together), or
     "narrator" (or anything matching no sprite) to dim everyone
     and show no name tag.
   - A line can list "sprites" overrides to swap a character's
     picture for just that line — a cheap way to give different
     expressions per line without a new scene.
   - A line's "audio" (optional) is a filename/URL played once
     when that line appears — a voice blip, a sting, whatever you
     like. It is NOT drag-and-dropped through the builder (that
     would bloat the story the same way images used to) — just
     type a path to a file you host alongside the story.
   - "label" now shows as a brief fading title card at the top of
     the scene instead of sitting inside the dialogue box.

   Passages that skip data-lines entirely still work exactly like
   before — nothing is hidden, nothing steps, it's a normal Twine
   passage. Add data-lines only where you want the VN-style flow.
   ============================================================ */

(function () {
  'use strict';
  if (window.__sofEngineLoaded) return;
  window.__sofEngineLoaded = true;

  /* ---------- Speaker dimming (single id or several at once) ---------- */
  window.setSpeaker = function (ids) {
    var active = Array.isArray(ids) ? ids : [ids];
    document.querySelectorAll('.sprite[data-speaker]').forEach(function (el) {
      el.classList.toggle('active', active.indexOf(el.getAttribute('data-speaker')) !== -1);
    });
  };

  /* ---------- Asset registry, loaded from the SOF Assets passage ---------- */
  window.SOF_ASSETS = window.SOF_ASSETS || {};

  function loadAssetsFromPassage() {
    var el = document.querySelector('tw-passagedata[name="SOF Assets"]');
    if (!el) return;
    (el.textContent || '').split('\n').forEach(function (line) {
      var trimmed = line.trim();
      if (!trimmed || trimmed.indexOf('#') === 0 || trimmed.indexOf('//') === 0) return;
      var i = trimmed.indexOf(':');
      if (i === -1) return;
      var key = trimmed.slice(0, i).trim();
      var value = trimmed.slice(i + 1).trim();
      if (key && value) window.SOF_ASSETS[key] = value;
    });
  }

  function resolveAsset(value) {
    if (!value) return value;
    return Object.prototype.hasOwnProperty.call(window.SOF_ASSETS, value)
      ? window.SOF_ASSETS[value]
      : value;
  }

  /* ---------- Scene renderer: background + sprite roster + title card + music ---------- */
  function buildBg(bg) {
    if (!bg) return 'none';
    var layers = (Array.isArray(bg) ? bg : [bg]).filter(Boolean);
    if (!layers.length) return 'none';
    return layers.map(function (src) { return "url('" + resolveAsset(src) + "')"; }).join(', ');
  }

  function buildSpriteEl(s) {
    var img = document.createElement('img');
    img.className = 'sprite';
    img.alt = '';
    img.src = resolveAsset(s.src) || '';
    if (s.id) img.setAttribute('data-speaker', s.id);
    if (s.pos === 'left' || s.pos === 'center' || s.pos === 'right') {
      img.classList.add('pos-' + s.pos);
    } else if (typeof s.pos === 'string' && s.pos.trim() !== '') {
      img.style.left = s.pos;
      img.style.transform = 'translateX(-50%)';
    } else {
      img.classList.add('pos-center');
    }
    return img;
  }

  function playMusic(name) {
    if (!name) return;
    if (typeof window.A === 'undefined') return;
    if (window.__sofCurrentMusic === name) return;
    try {
      if (window.__sofCurrentMusic) window.A.track(window.__sofCurrentMusic).stop();
      window.A.track(name).loop(true).play();
      window.__sofCurrentMusic = name;
    } catch (e) {
      console.warn('Sword of Faith: could not play music track "' + name + '".', e);
    }
  }

  function showTitleCard(scene, text) {
    if (!text) return;
    var card = scene.querySelector(':scope > .scene-title-card');
    if (!card) {
      card = document.createElement('div');
      card.className = 'scene-title-card';
      scene.appendChild(card);
    }
    card.textContent = text;
    card.classList.remove('show');
    void card.offsetWidth; // restart the animation even if the same label repeats
    card.classList.add('show');
  }

  function applyScene(scene) {
    var raw = scene.getAttribute('data-scene');
    if (!raw) return null;
    var data;
    try { data = JSON.parse(raw); }
    catch (e) { console.warn('Sword of Faith: data-scene on this passage is not valid JSON.', e); return null; }

    try {
      var bgCss = buildBg(data.bg);
      if (bgCss && bgCss !== 'none') scene.style.setProperty('--scene-bg', bgCss);
      else scene.style.removeProperty('--scene-bg');

      var layer = scene.querySelector(':scope > .sprite-layer');
      if (!layer) {
        layer = document.createElement('div');
        layer.className = 'sprite-layer';
        scene.insertBefore(layer, scene.firstChild);
      }
      layer.innerHTML = '';
      (data.sprites || []).forEach(function (s) { layer.appendChild(buildSpriteEl(s)); });

      var box = scene.querySelector(':scope > .dialogue-box');
      if (box) {
        if (data.width)   box.style.setProperty('--dialogue-width', data.width);
        if (data.opacity != null) box.style.setProperty('--dialogue-opacity', data.opacity);
      }

      showTitleCard(scene, data.label);
      if (data.speaker) window.setSpeaker(data.speaker); // only for scenes with no data-lines
      playMusic(data.music);
      return data;
    } catch (e) {
      console.error('Sword of Faith: failed to render this scene.', e);
      return null;
    }
  }

  /* ---------- Dialogue stepper: one line at a time, click/tap/Space to continue ---------- */
  function initDialogue(scene, sceneData) {
    var raw = scene.getAttribute('data-lines');
    if (!raw) return;
    var lines;
    try { lines = JSON.parse(raw); }
    catch (e) { console.warn('Sword of Faith: data-lines on this passage is not valid JSON.', e); return; }
    if (!Array.isArray(lines) || !lines.length) return;

    var box = scene.querySelector(':scope > .dialogue-box');
    if (!box) return;
    var choices = box.querySelector(':scope > .choices');
    if (choices) choices.style.display = 'none';

    var rosterMap = {};
    ((sceneData && sceneData.sprites) || []).forEach(function (s) { rosterMap[s.id] = s; });

    var stepper = document.createElement('div');
    stepper.className = 'dialogue-stepper';
    stepper.innerHTML =
      '<div class="dialogue-nameplate"></div>' +
      '<div class="dialogue-text"></div>' +
      '<div class="dialogue-continue">\u25BC</div>';
    box.insertBefore(stepper, choices || box.firstChild);

    var nameplate = stepper.querySelector('.dialogue-nameplate');
    var textEl = stepper.querySelector('.dialogue-text');
    var continueEl = stepper.querySelector('.dialogue-continue');

    var index = -1;
    var typingTimer = null;
    var fullText = '';

    function displayName(speaker) {
      var ids = Array.isArray(speaker) ? speaker : [speaker];
      var names = ids.map(function (id) {
        var s = rosterMap[id];
        if (!s) return null; // "narrator" or any unmatched id shows no tag
        return s.name || s.id;
      }).filter(Boolean);
      return names.join(' & ');
    }

    function applyLineSpriteOverrides(line) {
      (line.sprites || []).forEach(function (ov) {
        var img = scene.querySelector('.sprite[data-speaker="' + ov.id + '"]');
        if (img && ov.src) img.src = resolveAsset(ov.src);
      });
    }

    function playLineAudio(line) {
      if (!line.audio) return;
      try {
        var a = new Audio(resolveAsset(line.audio));
        a.play().catch(function () {}); // ignore autoplay-blocked errors
      } catch (e) { /* not fatal — dialogue keeps working without sound */ }
    }

    function showLine(i) {
      var line = lines[i] || {};
      continueEl.classList.remove('show');
      applyLineSpriteOverrides(line);
      window.setSpeaker(line.speaker || 'narrator');
      var name = displayName(line.speaker);
      nameplate.textContent = name || '';
      nameplate.style.display = name ? '' : 'none';
      playLineAudio(line);

      fullText = line.text || '';
      textEl.textContent = '';
      clearInterval(typingTimer);
      var pos = 0;
      typingTimer = setInterval(function () {
        pos++;
        textEl.textContent = fullText.slice(0, pos);
        if (pos >= fullText.length) {
          clearInterval(typingTimer);
          typingTimer = null;
          continueEl.classList.add('show');
        }
      }, 18);
    }

    function advance() {
      if (typingTimer) {
        clearInterval(typingTimer);
        typingTimer = null;
        textEl.textContent = fullText;
        continueEl.classList.add('show');
        return;
      }
      index++;
      if (index >= lines.length) {
        stepper.remove();
        document.removeEventListener('keydown', onKey);
        if (choices) {
          choices.style.display = '';
          choices.classList.add('revealed');
        }
        return;
      }
      showLine(index);
    }

    function onKey(e) {
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); advance(); }
    }

    stepper.addEventListener('click', advance);
    document.addEventListener('keydown', onKey);
    advance();
  }

  function initScenes(root) {
    (root || document).querySelectorAll('.scene[data-scene]').forEach(function (scene) {
      var data = applyScene(scene);
      initDialogue(scene, data);
    });
  }

  function startWatching() {
    loadAssetsFromPassage();
    initScenes();
    var target = document.querySelector('tw-story') || document.body;
    if (!target) return;
    var observer = new MutationObserver(function (mutations) {
      mutations.forEach(function (m) {
        m.addedNodes && m.addedNodes.forEach(function (node) {
          if (node.nodeType !== 1) return;
          if (node.matches && node.matches('.scene[data-scene]')) {
            var data = applyScene(node);
            initDialogue(node, data);
          }
          if (node.querySelectorAll) {
            node.querySelectorAll('.scene[data-scene]').forEach(function (scene) {
              var data = applyScene(scene);
              initDialogue(scene, data);
            });
          }
        });
      });
    });
    observer.observe(target, { childList: true, subtree: true });
    try {
      if (window.jQuery) window.jQuery(document).on(':passagedisplay', function () { initScenes(); });
    } catch (e) { /* MutationObserver above already covers us */ }
  }

  function onReady(fn) {
    if (document.body) { fn(); return; }
    document.addEventListener('DOMContentLoaded', fn);
  }

  onReady(startWatching);

  /* ============================================================
     Scene Builder panel (author tool, not story content)
     ============================================================ */
  function fileToOptimizedDataUrl(file, maxDim, cb) {
    if (!file || file.type.indexOf('image/') !== 0) return;
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        var scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
        var w = Math.max(1, Math.round(img.naturalWidth * scale));
        var h = Math.max(1, Math.round(img.naturalHeight * scale));
        var canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        var ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        var out;
        try { out = canvas.toDataURL('image/webp', 0.85); }
        catch (e) { out = canvas.toDataURL('image/png'); }
        cb(out, file.name);
      };
      img.onerror = function () { cb(reader.result, file.name); };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function makeDropZone(maxDim, onLoaded) {
    var zone = document.createElement('div');
    zone.className = 'sof-drop';
    zone.innerHTML =
      '<input type="file" accept="image/*" hidden>' +
      '<span class="sof-drop-label">Drop image or click</span>';
    var input = zone.querySelector('input');

    zone.addEventListener('click', function () { input.click(); });
    input.addEventListener('change', function () {
      if (input.files[0]) handleFile(input.files[0]);
    });
    zone.addEventListener('dragover', function (e) { e.preventDefault(); zone.classList.add('drag-over'); });
    zone.addEventListener('dragleave', function () { zone.classList.remove('drag-over'); });
    zone.addEventListener('drop', function (e) {
      e.preventDefault();
      zone.classList.remove('drag-over');
      var file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) handleFile(file);
    });

    function handleFile(file) {
      zone.classList.add('loading');
      zone.querySelector('.sof-drop-label').textContent = 'Compressing…';
      fileToOptimizedDataUrl(file, maxDim, function (dataUrl, name) {
        zone.classList.remove('loading');
        zone.dataset.src = dataUrl;
        zone.style.backgroundImage = "url('" + dataUrl + "')";
        zone.classList.add('has-image');
        zone.querySelector('.sof-drop-label').textContent = name;
        if (onLoaded) onLoaded(dataUrl, name);
      });
    }
    return zone;
  }

  function slug(name) {
    return name.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9_-]/g, '-');
  }

  function buildPanel() {
    var toggle = document.createElement('button');
    toggle.id = 'sof-builder-toggle';
    toggle.type = 'button';
    toggle.title = 'Scene Builder';
    toggle.textContent = '🛠';
    document.body.appendChild(toggle);

    var panel = document.createElement('div');
    panel.id = 'sof-builder-panel';
    panel.hidden = true;
    panel.innerHTML =
      '<div class="sof-builder-header"><span>Scene Builder</span>' +
      '<button type="button" id="sof-builder-close">\u2715</button></div>' +
      '<div class="sof-builder-body">' +

      '<div class="sof-field"><label>Background layer(s)</label>' +
      '<div id="sof-bg-list"></div>' +
      '<button type="button" class="sof-add" id="sof-add-bg">+ Add background layer</button></div>' +

      '<div class="sof-field"><label>Sprites (the cast for this scene)</label>' +
      '<div id="sof-sprite-list"></div>' +
      '<button type="button" class="sof-add" id="sof-add-sprite">+ Add sprite</button></div>' +

      '<div class="sof-field"><label>Passage label (optional, shown as a fading title card)</label>' +
      '<input id="sof-label" type="text" placeholder="e.g. Quest 1"></div>' +

      '<div class="sof-field"><label>Scene music (optional, needs HAL)</label>' +
      '<input id="sof-music" type="text" placeholder="name from hal.tracks"></div>' +

      '<div class="sof-field"><label>Dialogue width <span id="sof-width-val">90%</span></label>' +
      '<input id="sof-width" type="range" min="50" max="100" value="90"></div>' +

      '<div class="sof-field"><label>Dialogue opacity <span id="sof-opacity-val">97%</span></label>' +
      '<input id="sof-opacity" type="range" min="30" max="100" value="97"></div>' +

      '<div class="sof-field"><label>Dialogue lines (shown one at a time, click to continue)</label>' +
      '<div id="sof-line-list"></div>' +
      '<button type="button" class="sof-add" id="sof-add-line">+ Add line</button></div>' +

      '<div class="sof-builder-actions">' +
      '<button type="button" id="sof-preview">Preview</button>' +
      '<button type="button" id="sof-copy">Generate snippets</button></div>' +

      '<div class="sof-field"><label class="sof-label-note">① New images — paste into a passage named exactly "SOF Assets"</label>' +
      '<textarea id="sof-assets-output" readonly rows="4" placeholder="Appears here after Generate snippets."></textarea></div>' +

      '<div class="sof-field"><label class="sof-label-note">② This scene — paste into the passage (fill in the [[Links]] inside .choices yourself)</label>' +
      '<textarea id="sof-scene-output" readonly rows="8" placeholder="Appears here after Generate snippets."></textarea></div>' +

      '</div>';
    document.body.appendChild(panel);

    var overlay = document.createElement('div');
    overlay.id = 'sof-preview-overlay';
    overlay.hidden = true;
    overlay.innerHTML =
      '<div class="scene" id="sof-preview-scene">' +
      '<div class="dialogue-box"><div class="choices"><p class="sof-preview-hint">End of preview — your real [[links]] go here.</p></div></div></div>' +
      '<button type="button" id="sof-preview-close">Close preview \u2715</button>';
    document.body.appendChild(overlay);

    var bgList = panel.querySelector('#sof-bg-list');
    var spriteList = panel.querySelector('#sof-sprite-list');
    var lineList = panel.querySelector('#sof-line-list');
    var sessionAssets = {};

    function spriteIds() {
      return Array.from(spriteList.querySelectorAll('.sof-sprite-id')).map(function (i) { return i.value.trim(); }).filter(Boolean);
    }

    // ---- refresh every line's speaker checkboxes + expression drop-zones
    // whenever the sprite roster changes (id added/removed/renamed) ----
    function refreshAllLineRosters() {
      lineList.querySelectorAll('.sof-line').forEach(refreshLineRoster);
    }

    function refreshLineRoster(lineEl) {
      var ids = spriteIds();
      var checksWrap = lineEl.querySelector('.sof-line-speakers');
      var checkedBefore = Array.from(checksWrap.querySelectorAll('input:checked')).map(function (i) { return i.value; });
      var narratorWasChecked = checksWrap.querySelector('input[value="narrator"]');
      narratorWasChecked = narratorWasChecked ? narratorWasChecked.checked : (checkedBefore.length === 0);

      var html = '<label class="sof-check"><input type="radio" name="narrator-' + lineEl.dataset.uid + '" class="sof-narrator-check" value="narrator"' + (narratorWasChecked ? ' checked' : '') + '> Narrator</label>';
      html += ids.map(function (id) {
        var checked = checkedBefore.indexOf(id) !== -1 && !narratorWasChecked ? ' checked' : '';
        return '<label class="sof-check"><input type="checkbox" class="sof-speaker-check" value="' + id + '"' + checked + '> ' + id + '</label>';
      }).join('');
      checksWrap.innerHTML = html;

      checksWrap.querySelector('.sof-narrator-check').addEventListener('change', function () {
        checksWrap.querySelectorAll('.sof-speaker-check').forEach(function (c) { c.checked = false; });
      });
      checksWrap.querySelectorAll('.sof-speaker-check').forEach(function (c) {
        c.addEventListener('change', function () {
          if (c.checked) checksWrap.querySelector('.sof-narrator-check').checked = false;
        });
      });

      // expression drop-zones, one per current roster sprite
      var exprWrap = lineEl.querySelector('.sof-line-expressions');
      exprWrap.innerHTML = '';
      ids.forEach(function (id) {
        var row = document.createElement('div');
        row.className = 'sof-expr-row';
        var label = document.createElement('span');
        label.className = 'sof-expr-label';
        label.textContent = id + ':';
        row.appendChild(label);
        var zone = makeDropZone(1100, function () { /* stored via dataset, read at collect time */ });
        zone.classList.add('sof-expr-drop');
        zone.dataset.forId = id;
        row.appendChild(zone);
        exprWrap.appendChild(row);
      });
    }

    var lineUid = 0;
    function addLine() {
      var el = document.createElement('div');
      el.className = 'sof-line sof-card';
      el.dataset.uid = String(lineUid++);
      el.innerHTML =
        '<div class="sof-card-top">' +
        '<span class="sof-line-number"></span>' +
        '<button type="button" class="sof-move-up" title="Move up">\u25B2</button>' +
        '<button type="button" class="sof-move-down" title="Move down">\u25BC</button>' +
        '<button type="button" class="sof-remove">\u2715</button>' +
        '</div>' +
        '<div class="sof-line-speakers sof-checks"></div>' +
        '<textarea class="sof-line-text" rows="2" placeholder="What this line says..."></textarea>' +
        '<input type="text" class="sof-line-audio" placeholder="audio file/URL (optional)">' +
        '<div class="sof-line-expressions"></div>';

      el.querySelector('.sof-remove').onclick = function () { el.remove(); renumberLines(); };
      el.querySelector('.sof-move-up').onclick = function () {
        var prev = el.previousElementSibling;
        if (prev) lineList.insertBefore(el, prev);
        renumberLines();
      };
      el.querySelector('.sof-move-down').onclick = function () {
        var next = el.nextElementSibling;
        if (next) lineList.insertBefore(next, el);
        renumberLines();
      };

      lineList.appendChild(el);
      refreshLineRoster(el);
      renumberLines();
    }

    function renumberLines() {
      Array.from(lineList.querySelectorAll('.sof-line')).forEach(function (el, i) {
        el.querySelector('.sof-line-number').textContent = 'Line ' + (i + 1);
      });
    }

    function addBgRow() {
      var row = document.createElement('div');
      row.className = 'sof-card';
      var top = document.createElement('div');
      top.className = 'sof-card-top';
      top.innerHTML =
        '<input type="text" class="sof-bg-key" placeholder="key (e.g. castle)">' +
        '<button type="button" class="sof-remove">\u2715</button>';
      top.querySelector('.sof-remove').onclick = function () { row.remove(); };
      var zone = makeDropZone(1600, function (dataUrl, name) {
        var key = row.querySelector('.sof-bg-key');
        if (!key.value.trim()) key.value = slug(name);
      });
      row.appendChild(top);
      row.appendChild(zone);
      bgList.appendChild(row);
    }

    function addSpriteRow() {
      var row = document.createElement('div');
      row.className = 'sof-sprite-row sof-card';
      var top = document.createElement('div');
      top.className = 'sof-card-top';
      top.innerHTML =
        '<input type="text" class="sof-sprite-id" placeholder="id (e.g. knight)">' +
        '<input type="text" class="sof-sprite-name" placeholder="display name (optional)">' +
        '<select class="sof-sprite-pos">' +
        '<option value="left">left</option><option value="center" selected>center</option>' +
        '<option value="right">right</option><option value="custom">custom %</option></select>' +
        '<input type="text" class="sof-sprite-custom" placeholder="35%" hidden>' +
        '<button type="button" class="sof-remove">\u2715</button>';

      var idInput = top.querySelector('.sof-sprite-id');
      var posSelect = top.querySelector('.sof-sprite-pos');
      var customInput = top.querySelector('.sof-sprite-custom');
      idInput.addEventListener('input', refreshAllLineRosters);
      posSelect.addEventListener('change', function () {
        customInput.hidden = posSelect.value !== 'custom';
      });
      top.querySelector('.sof-remove').onclick = function () { row.remove(); refreshAllLineRosters(); };

      var zone = makeDropZone(1100, function (dataUrl, name) {
        if (!idInput.value.trim()) idInput.value = slug(name);
        refreshAllLineRosters();
      });
      row.appendChild(top);
      row.appendChild(zone);
      spriteList.appendChild(row);
      refreshAllLineRosters();
    }

    panel.querySelector('#sof-add-bg').onclick = addBgRow;
    panel.querySelector('#sof-add-sprite').onclick = addSpriteRow;
    panel.querySelector('#sof-add-line').onclick = addLine;
    // starts empty on purpose — nothing to delete before you begin

    var widthInput = panel.querySelector('#sof-width');
    var opacityInput = panel.querySelector('#sof-opacity');
    widthInput.addEventListener('input', function () { panel.querySelector('#sof-width-val').textContent = widthInput.value + '%'; });
    opacityInput.addEventListener('input', function () { panel.querySelector('#sof-opacity-val').textContent = opacityInput.value + '%'; });

    function collectSprites() {
      var sprites = [];
      spriteList.querySelectorAll('.sof-sprite-row').forEach(function (row) {
        var id = row.querySelector('.sof-sprite-id').value.trim();
        var src = row.querySelector('.sof-drop').dataset.src;
        if (!id || !src) return;
        sessionAssets[id] = src;
        var pos = row.querySelector('.sof-sprite-pos').value;
        if (pos === 'custom') pos = row.querySelector('.sof-sprite-custom').value.trim() || '50%';
        var name = row.querySelector('.sof-sprite-name').value.trim();
        var sprite = { id: id, src: id, pos: pos };
        if (name) sprite.name = name;
        sprites.push(sprite);
      });
      return sprites;
    }

    function collectLines() {
      return Array.from(lineList.querySelectorAll('.sof-line')).map(function (el) {
        var narrator = el.querySelector('.sof-narrator-check');
        var checked = Array.from(el.querySelectorAll('.sof-speaker-check:checked')).map(function (c) { return c.value; });
        var speaker = (narrator && narrator.checked) || !checked.length ? 'narrator' : (checked.length === 1 ? checked[0] : checked);

        var line = { speaker: speaker, text: el.querySelector('.sof-line-text').value.trim() };

        var audio = el.querySelector('.sof-line-audio').value.trim();
        if (audio) line.audio = audio;

        var overrides = [];
        el.querySelectorAll('.sof-expr-drop').forEach(function (zone) {
          if (zone.dataset.src) {
            var key = zone.dataset.forId + '-expr-' + Math.random().toString(36).slice(2, 7);
            sessionAssets[key] = zone.dataset.src;
            overrides.push({ id: zone.dataset.forId, src: key });
          }
        });
        if (overrides.length) line.sprites = overrides;

        return line;
      }).filter(function (l) { return l.text; });
    }

    function collectData() {
      var bg = [];
      bgList.querySelectorAll('.sof-card').forEach(function (row) {
        var key = row.querySelector('.sof-bg-key').value.trim();
        var src = row.querySelector('.sof-drop').dataset.src;
        if (key && src) { sessionAssets[key] = src; bg.push(key); }
      });

      var data = {
        bg: bg,
        sprites: collectSprites(),
        label: panel.querySelector('#sof-label').value.trim(),
        width: widthInput.value + '%',
        opacity: (Number(opacityInput.value) / 100).toFixed(2)
      };
      var music = panel.querySelector('#sof-music').value.trim();
      if (music) data.music = music;
      return { scene: data, lines: collectLines() };
    }

    function collectPreviewData() {
      var out = collectData();
      var preview = JSON.parse(JSON.stringify(out));
      preview.scene.bg = preview.scene.bg.map(function (k) { return sessionAssets[k] || k; });
      preview.scene.sprites = preview.scene.sprites.map(function (s) {
        return Object.assign({}, s, { src: sessionAssets[s.id] || s.src });
      });
      preview.lines = preview.lines.map(function (line) {
        var l = Object.assign({}, line);
        if (l.sprites) l.sprites = l.sprites.map(function (ov) {
          return Object.assign({}, ov, { src: sessionAssets[ov.src] || ov.src });
        });
        return l;
      });
      return preview;
    }

    function renderPreview() {
      var out = collectPreviewData();
      var scene = overlay.querySelector('#sof-preview-scene');
      scene.querySelectorAll('.dialogue-stepper').forEach(function (s) { s.remove(); });
      var choices = scene.querySelector('.choices');
      if (choices) choices.style.display = 'none';
      scene.setAttribute('data-scene', JSON.stringify(out.scene));
      scene.setAttribute('data-lines', JSON.stringify(out.lines));
      var data = applyScene(scene);
      initDialogue(scene, data);
    }

    panel.addEventListener('input', function () { if (!overlay.hidden) renderPreview(); });
    panel.addEventListener('click', function () { if (!overlay.hidden) setTimeout(renderPreview, 0); });

    panel.querySelector('#sof-preview').onclick = function () { overlay.hidden = false; renderPreview(); };
    overlay.querySelector('#sof-preview-close').onclick = function () { overlay.hidden = true; };

    panel.querySelector('#sof-copy').onclick = function () {
      var out = collectData();

      var assetLines = Object.keys(sessionAssets).map(function (key) {
        return key + ': ' + sessionAssets[key];
      });
      panel.querySelector('#sof-assets-output').value = assetLines.length
        ? assetLines.join('\n')
        : '(no new dropped images in this scene — nothing to add)';

      var sceneSnippet =
        '<div class="scene" data-scene=\'' + JSON.stringify(out.scene) + '\' data-lines=\'' + JSON.stringify(out.lines) + '\'>\n' +
        '<div class="dialogue-box">\n' +
        '<div class="choices">\n' +
        'Your [[Links->Target]] and any (if:)/(set:) macros go here.\n' +
        '</div>\n' +
        '</div>\n' +
        '</div>';
      panel.querySelector('#sof-scene-output').value = sceneSnippet;

      try { navigator.clipboard.writeText(sceneSnippet); } catch (e) { /* textareas are there as a manual fallback */ }
    };

    toggle.onclick = function () { panel.hidden = !panel.hidden; };
    panel.querySelector('#sof-builder-close').onclick = function () { panel.hidden = true; };
  }

  onReady(function () {
    try { buildPanel(); } catch (e) { console.error('Sword of Faith: Scene Builder failed to load.', e); }
  });
})();
