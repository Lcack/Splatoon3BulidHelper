/* 待完成与已完成装备汇总。通用技能与筛选栏共用 SUB_POOL。 */
(function () {
  var SLOTS = ['头', '身', '脚'];
  var SLOT_EN = { '头': 'Head', '身': 'Body', '脚': 'Shoes' };

  function en() { return window.I18N && I18N.lang !== 'zh'; }
  function slotLabel(s) { return en() ? (SLOT_EN[s] || s) : s; }

  function orderIndex(id) {
    var i = ALL_POOL.indexOf(id);
    return i < 0 ? 999 : i;
  }
  function skillIcon(id, size) {
    if (!id) return '';
    var key = (window.GAME_DATA && GAME_DATA.skills[id]) ? id : 'Unknown';
    var name = (window.I18N && I18N.skill(id)) ||
      (window.GAME_DATA && GAME_DATA.skills[id] && GAME_DATA.skills[id].name) || id;
    return '<img class="sum-skill" src="' + assetUrl('skill', key + '.png') + '" title="' + esc(name) +
      '" style="width:' + (size || 20) + 'px;height:' + (size || 20) + 'px">';
  }
  function gearCell(g) {
    var nm = (window.I18N && I18N.lang !== 'zh' && window.I18N.nGear) ? I18N.nGear(g.name) : g.name;
    var cls = g._state === 'todo' ? ' sum-gear-todo' : ' sum-gear-done';
    var file = (window.gearFileOf ? window.gearFileOf(g) : g.file);
    return '<span class="sum-gear' + cls + '">' +
      (file ? '<img src="' + img(file) + '">' : '') +
      '<span>' + esc(nm) + '</span></span>';
  }

  /* 分类：1.3 / 1.2 / 0.3 / 0.2 / other */
  function mainOf(g) {
    if (g._state === 'todo' && g.plan) return g.plan.main || '';
    return g.main || (g.plan && g.plan.main) || '';
  }
  function subsOf(g) {
    var raw = g._state === 'todo' && g.plan ? g.plan.subs : g.subs || (g.plan && g.plan.subs);
    return (raw || []).filter(function (id) { return id && id !== 'Unknown'; });
  }
  function classify(g) {
    var main = mainOf(g);
    var subs = subsOf(g);
    var counts = {};
    subs.forEach(function (x) { counts[x] = (counts[x] || 0) + 1; });
    var top = '', n = 0;
    Object.keys(counts).forEach(function (k) { if (counts[k] > n) { n = counts[k]; top = k; } });
    var sameMain = top === main;
    if (subs.length === 3 && n === 3 && sameMain) return '1.3';
    if (subs.length === 3 && n === 2 && sameMain) return '1.2';
    if (subs.length === 3 && n === 3 && !sameMain) return '0.3';
    if (subs.length === 3 && n === 2 && !sameMain) return '0.2';
    if (subs.length === 2 && n === 2 && !sameMain) return '0.2';
    return 'other';
  }

  /* 1.2 / 0.2：主技能（或重复技能）+ 剩余杂项技能 */
  function pairOf(g, kind) {
    var main = mainOf(g);
    var subs = subsOf(g);
    var counts = {};
    subs.forEach(function (x) { counts[x] = (counts[x] || 0) + 1; });
    var top = '', n = 0;
    Object.keys(counts).forEach(function (k) { if (counts[k] > n) { n = counts[k]; top = k; } });
    if (kind === '1.2') {
      var rest = subs.slice();
      var ai = rest.indexOf(top);
      if (ai >= 0) rest.splice(ai, 1);
      ai = rest.indexOf(top);
      if (ai >= 0) rest.splice(ai, 1);
      return { primary: main, secondary: rest };
    }
    if (kind === '0.3') return { primary: top, secondary: [main] };
    if (kind === '0.2') {
      var r2 = subs.filter(function (x) { return x !== top; });
      return { primary: top, secondary: r2 };
    }
    /* other：主技能之外，把所有副技能都留出来，重复的也保留 */
    return { primary: main, secondary: subs.slice() };
  }

  function foldBlock(title, inner, openByDefault) {
    return '<details class="sum-fold"' + (openByDefault ? ' open' : '') + '>' +
      '<summary>' + title + '</summary>' +
      '<div class="sum-body">' + inner + '</div></details>';
  }

  function render13(list) {
    if (!list.length) return '<div class="emptyhint">—</div>';
    /* 行 = 全部 14 个副技能（按筛选顺序），没装备的行也保留，列 = 头/身/脚 */
    var rows = {};
    SUB_POOL.forEach(function (k) { rows[k] = {}; });
    list.forEach(function (g) {
      var k = mainOf(g);
      if (!k) return;
      if (!rows[k]) rows[k] = {};
      /* 同部位可能有多件，合并成数组而不是互相覆盖 */
      (rows[k][g.slot] = rows[k][g.slot] || []).push(g);
    });
    var keys = Object.keys(rows);
    var html = '<table class="sum-table sum-matrix"><colgroup><col class="col-skill">' +
      '<col><col><col></colgroup><thead><tr><th></th>' +
      SLOTS.map(function (s) { return '<th>' + slotLabel(s) + '</th>'; }).join('') + '</tr></thead><tbody>';
    keys.forEach(function (k) {
      html += '<tr><td class="sum-skillcell">' + skillIcon(k, 22) + '</td>';
      SLOTS.forEach(function (s) {
        var arr = rows[k][s] || [];
        html += '<td>' + arr.map(gearCell).join('') + '</td>';
      });
      html += '</tr>';
    });
    return html + '</tbody></table>';
  }

  function comboCell(row, kind) {
    var p = row.primary, rest = row.secondary;
    if (kind === '1.2') return comboHtml(p, [p, p, rest[0]]);
    if (kind === '0.3') return comboHtml(rest[0], [p, p, p]);
    if (kind === '0.2') return comboHtml(row.main, [p, p, rest[0]]);
    return comboHtml(p, rest);
  }

  function renderPairs(list, kind) {
    var hasCustom = window.SUMMARY_CUSTOM && SUMMARY_CUSTOM.customRows(kind).length;
    if (!list.length && !hasCustom) return '<div class="emptyhint">—</div>';
    var groups = {};
    var ov = (window.SUMMARY_CUSTOM ? SUMMARY_CUSTOM.overrides(kind) : {});
    list.forEach(function (g) {
      var p = pairOf(g, kind);
      var key = p.primary + '|' + p.secondary.slice().sort().join(',');
      var row = ov[key] || { primary: p.primary, secondary: p.secondary };
      var k2 = row.primary + '|' + (row.secondary || []).slice().sort().join(',');
      // 0.2 旧的行编辑配置只描述小技能，显示时还要按实际主技能分行。
      var main = kind === '0.2' ? mainOf(g) : '';
      (groups[k2+'|'+main] ||= { primary: row.primary, secondary: row.secondary || [], main: main, items: [] }).items.push(g);
    });
    /* 纯自定义行（没有装备，只是占位标题） */
    if (window.SUMMARY_CUSTOM) {
      SUMMARY_CUSTOM.customRows(kind).forEach(function (r, i) {
        var k3 = r.primary + '|' + (r.secondary || []).slice().sort().join(',') + '|custom' + i;
        groups[k3] = groups[k3] || { primary: r.primary, secondary: r.secondary || [], items: [], custom: true };
      });
    }
    if (!Object.keys(groups).length && !list.length) return '<div class="emptyhint">—</div>';
    var keys = Object.keys(groups).sort(function (a, b) {
      var A = groups[a], B = groups[b];
      var d = orderIndex(A.primary) - orderIndex(B.primary);
      if (d) return d;
      var sa = A.secondary.slice().sort(function (x, y) { return orderIndex(x) - orderIndex(y); });
      var sb = B.secondary.slice().sort(function (x, y) { return orderIndex(x) - orderIndex(y); });
      for (var i = 0; i < Math.max(sa.length, sb.length); i++) {
        var d2 = orderIndex(sa[i]) - orderIndex(sb[i]);
        if (d2) return d2;
      }
      return orderIndex(A.main) - orderIndex(B.main);
    });
    var html = '<table class="sum-table sum-pairs"><colgroup><col class="col-skill">' +
      '<col><col><col></colgroup><thead><tr><th>' +
      (en() ? 'Abilities' : '技能组合') + '</th>' +
      SLOTS.map(function (s0) { return '<th>' + slotLabel(s0) + '</th>'; }).join('') +
      '</tr></thead><tbody>';
    keys.forEach(function (k) {
      var G2 = groups[k];
      var head = comboCell(G2, kind);
      var bySlot = { '头': [], '身': [], '脚': [] };
      G2.items.forEach(function (g) { (bySlot[g.slot] = bySlot[g.slot] || []).push(g); });
      html += '<tr><td class="sum-skillcell">' + head + '</td>' +
        SLOTS.map(function (s0) {
          return '<td>' + (bySlot[s0] || []).map(gearCell).join('') + '</td>';
        }).join('') + '</tr>';
    });
    return html + '</tbody></table>';
  }


  /* ---------- 行编辑面板 ---------- */
  function skillOptions(current, allowAll) {
    var ids = allowAll ? ALL_POOL : SUB_POOL;
    return '<option value="">?</option>' + ids.map(function (id) {
      var nm = (window.I18N && I18N.skill(id)) ||
        (window.GAME_DATA && GAME_DATA.skills[id] && GAME_DATA.skills[id].short) || id;
      return '<option value="' + id + '"' + (id === current ? ' selected' : '') + '>' + esc(nm) + '</option>';
    }).join('');
  }

  function openRowEditor(kind, list, rerender) {
    var old = document.getElementById('sumRowEditor');
    if (old) old.remove();
    var cardTag = kind === '0.3' ? '0.3' : kind === '0.2' ? '0.2' : kind === '1.2' ? '1.2' : '1.0';
    var restTag = kind === '0.3' ? '1.0' : '0.1';

    /* 现有行（含覆盖后的结果） */
    var ov = window.SUMMARY_CUSTOM ? SUMMARY_CUSTOM.overrides(kind) : {};
    var rows = [];
    var seen = {};
    list.forEach(function (g) {
      var p = pairOf(g, kind);
      var key = p.primary + '|' + p.secondary.slice().sort().join(',');
      if (seen[key]) return;
      seen[key] = 1;
      var cur = ov[key] || { primary: p.primary, secondary: p.secondary };
      rows.push({ key: key, primary: cur.primary, secondary: (cur.secondary || []).slice(), n: 1 });
    });
    var customs = window.SUMMARY_CUSTOM ? SUMMARY_CUSTOM.customRows(kind) : [];

    var html = '<div class="rawmodal" id="sumRowEditor"><div class="rawbox" style="width:min(680px,94vw)">' +
      '<div class="rawhead"><b>' + (en() ? 'Edit ' : '编辑 ') + kind + (en() ? ' rows' : ' 的行') + '</b>' +
      '<button class="ghost" id="sreClose" style="margin-left:auto">' + (en() ? 'Cancel' : '取消') + '</button></div>' +
      '<div class="sre-wrap" id="sreRows">';
    rows.forEach(function (r, i) {
      html += '<div class="sre-row" data-key="' + esc(r.key) + '" data-idx="' + i + '">' +
        '<span class="sum-tag">' + cardTag + '</span>' +
        '<select class="sre-sel" data-f="primary">' + skillOptions(r.primary, true) + '</select>' +
        '<span class="sum-plus">+</span><span class="sum-tag">' + restTag + '</span>' +
        '<select class="sre-sel" data-f="secondary">' + skillOptions(r.secondary[0], true) + '</select>' +
        '<button class="ghost sre-reset" data-key="' + esc(r.key) + '">' + (en() ? 'Reset' : '还原') + '</button>' +
        '</div>';
    });
    customs.forEach(function (r, i) {
      html += '<div class="sre-row sre-custom" data-cidx="' + i + '">' +
        '<span class="sum-tag">' + cardTag + '</span>' +
        '<select class="sre-sel" data-f="primary">' + skillOptions(r.primary, true) + '</select>' +
        '<span class="sum-plus">+</span><span class="sum-tag">' + restTag + '</span>' +
        '<select class="sre-sel" data-f="secondary">' + skillOptions((r.secondary || [])[0], true) + '</select>' +
        '<button class="ghost sre-del" data-ci="' + i + '">' + (en() ? 'Remove' : '删除') + '</button>' +
        '</div>';
    });
    html += '</div>' +
      '<div class="sre-foot">' +
      '<button class="ghost" id="sreAdd">+ ' + (en() ? 'Add row' : '新增一行') + '</button>' +
      '<button class="primary" id="sreSave" style="margin-left:auto">' + (en() ? 'Save' : '保存') + '</button>' +
      '</div></div></div>';
    document.body.insertAdjacentHTML('beforeend', html);

    var panel = document.getElementById('sumRowEditor');
    panel.addEventListener('click', function (e) {
      if (e.target === panel || e.target.id === 'sreClose') { panel.remove(); return; }
      if (e.target.id === 'sreAdd') {
        var div = document.createElement('div');
        div.className = 'sre-row sre-custom sre-new';
        div.innerHTML = '<span class="sum-tag">' + cardTag + '</span>' +
          '<select class="sre-sel" data-f="primary">' + skillOptions('', true) + '</select>' +
          '<span class="sum-plus">+</span><span class="sum-tag">' + restTag + '</span>' +
          '<select class="sre-sel" data-f="secondary">' + skillOptions('', true) + '</select>' +
          '<button class="ghost sre-del">' + (en() ? 'Remove' : '删除') + '</button>';
        document.getElementById('sreRows').appendChild(div);
        return;
      }
      if (e.target.classList.contains('sre-del')) {
        var row = e.target.closest('.sre-row');
        if (row) row.remove();
        return;
      }
      if (e.target.classList.contains('sre-reset')) {
        var k = e.target.dataset.key;
        if (window.SUMMARY_CUSTOM) SUMMARY_CUSTOM.removeOverride(kind, k);
        e.target.closest('.sre-row').querySelectorAll('select').forEach(function (s) {
          s.value = '';
        });
        return;
      }
      if (e.target.id === 'sreSave') {
        /* 覆盖：已有行按原 key 存 */
        panel.querySelectorAll('.sre-row[data-key]').forEach(function (r) {
          var key = r.dataset.key;
          var p = r.querySelector('[data-f="primary"]').value;
          var s2 = r.querySelector('[data-f="secondary"]').value;
          var original = rows[r.dataset.idx];
          if (!p || (p === original.primary && s2 === (original.secondary[0] || ''))) return;
          // 编辑器只编辑第一格，不能在保存时丢掉 other 组合的其余小技能。
          var rest = original.secondary.slice(1);
          if (s2) rest.unshift(s2);
          if (window.SUMMARY_CUSTOM) SUMMARY_CUSTOM.setOverride(kind, key, { primary: p, secondary: rest });
        });
        /* 自定义行：整体重写 */
        var customs2 = [];
        panel.querySelectorAll('.sre-row.sre-custom').forEach(function (r) {
          var p = r.querySelector('[data-f="primary"]').value;
          var s2 = r.querySelector('[data-f="secondary"]').value;
          if (p) customs2.push({ primary: p, secondary: s2 ? [s2] : [] });
        });
        if (window.SUMMARY_CUSTOM) {
          var d = SUMMARY_CUSTOM.load();
          d.custom[kind] = customs2;
          SUMMARY_CUSTOM.save(d);
        }
        panel.remove();
        rerender();
      }
    });
  }
  window.openSummaryRowEditor = openRowEditor;

  window.openGearSummary = function () {
    var old = document.getElementById('sumOverlay');
    if (old) old.remove();
    var done = getDoneList().map(g => ({...g, _state:'done'}));
    var pending = getGearList().map(g => ({...g, _state:'todo'}));
    var all = done.concat(pending);
    var buckets = { '1.3': [], '1.2': [], '0.3': [], '0.2': [], other: [] };
    all.forEach(function (g) { buckets[classify(g)].push(g); });

    var label = function (k, desc) {
      return '<b>' + k + '</b> <span class="cnt">' + buckets[k].length + '</span>' +
        ' <span class="hint" style="font-weight:400">' + desc + '</span>';
    };
    var editBtn = function (kind) {
      return '<div class="sum-editbar"><button class="ghost sum-edit" data-kind="' + kind + '">' +
        (en() ? 'Edit rows' : '编辑') + '</button></div>';
    };
    var body =
      foldBlock(label('1.3', en() ? 'main + 3 same subs' : '主技能 + 三个相同副技能'), render13(buckets['1.3']), true) +
      foldBlock(label('1.2', en() ? 'main + 2 same subs + 1 other' : '主技能 + 两个相同副技能 + 一个其他'), renderPairs(buckets['1.2'], '1.2') + editBtn('1.2'), false) +
      foldBlock(label('0.3', en() ? 'any main + 3 same subs' : '任意主技能 + 三个相同副技能'), renderPairs(buckets['0.3'], '0.3') + editBtn('0.3'), false) +
      foldBlock(label('0.2', en() ? 'any main + 2 same subs' : '任意主技能 + 两个相同副技能'), renderPairs(buckets['0.2'], '0.2') + editBtn('0.2'), false) +
      foldBlock(label('other', en() ? 'everything else' : '其他组合'), renderPairs(buckets.other, 'other') + editBtn('other'), false);

    var overlay = document.createElement('div');
    overlay.className = 'rawmodal';
    overlay.id = 'sumOverlay';
    overlay.innerHTML = '<div class="rawbox" style="width:min(1100px,96vw);max-height:88vh">' +
      '<div class="rawhead"><b>' + (en() ? 'Gear Summary' : '装备汇总') + '</b>' +
      '<span class="hint" style="margin-left:8px">' +
        (en() ? (pending.length + ' pending · ' + done.length + ' done')
              : ('待完成 ' + pending.length + ' · 已完成 ' + done.length)) + '</span>' +
      '<button class="ghost" id="sumClose" style="margin-left:auto">' + (en() ? 'Close' : '关闭') + '</button></div>' +
      '<div class="sum-wrap">' + body +
      '<div class="sum-legend"><span class="sum-gear sum-gear-done"><span>' +
      (en() ? 'Done' : '已完成') + '</span></span><span class="sum-gear sum-gear-todo"><span>' +
      (en() ? 'Pending' : '待完成') + '</span></span>' +
      '<span class="hint">' + (en() ? 'border colour marks the state' : '边框颜色表示装备状态') + '</span></div>' +
      '</div></div>';
    document.body.appendChild(overlay);
    var rerender = function () {
      overlay.remove();
      window.openGearSummary();
    };
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay || e.target.id === 'sumClose') { overlay.remove(); return; }
      var eb = e.target.closest && e.target.closest('.sum-edit');
      if (eb) {
        var kind = eb.dataset.kind;
        var list = kind === 'other' ? buckets.other : buckets[kind];
        openRowEditor(kind, list, rerender);
      }
    });
  };
})();
