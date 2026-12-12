/* chatbot-PhanMemDang — giao diện web. Phiên bản 1.1.0 — 12/12/2026 */
(function () {
  'use strict';

  var VERSION = '1.1.0';
  var CFG = window.CHATBOT_CONFIG || {};
  var URL_API = String(CFG.SCRIPT_URL || '').trim();
  var LS_KHO = 'cbpmd_kho_v1', LS_TEN = 'cbpmd_ten', SS_TOKEN = 'cbpmd_token';
  var TT = { CHO: 'CHỜ DUYỆT', DA: 'ĐÃ DUYỆT', TU_CHOI: 'TỪ CHỐI', AN: 'ẨN' };

  var state = {
    apps: [], items: [], index: [], loadedAt: null, fromCache: false, loaded: false,
    admin: null, adItems: [], adApps: [], users: [], loRows: [], napClientId: uid()
  };

  // ---------- Tiện ích ----------
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function uid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return Date.now().toString(36) + Math.random().toString(36).slice(2);
  }
  function norm(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function fmtTime(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d)) return String(iso);
    function p(n) { return ('0' + n).slice(-2); }
    return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function safeLink(u) { return /^https?:\/\//i.test(String(u || '').trim()) ? String(u).trim() : ''; }
  function notice(el, type, html) { el.innerHTML = html ? '<div class="notice ' + type + '">' + html + '</div>' : ''; }
  function busy(btn, on, text) {
    if (!btn) return;
    if (on) { btn.dataset.label = btn.textContent; btn.textContent = text || 'Đang xử lý…'; btn.disabled = true; }
    else { btn.textContent = btn.dataset.label || btn.textContent; btn.disabled = false; }
  }
  function banner(type, html) {
    var b = document.createElement('div');
    b.className = 'banner ' + type;
    b.innerHTML = html;
    $('banners').appendChild(b);
    return b;
  }

  // ---------- Gọi Apps Script ----------
  // Không dùng fetch (bị chặn CORS khi gọi Apps Script từ GitHub Pages).
  //  - Đọc: thẻ <script> (JSONP).  - Ghi: form POST vào iframe ẩn, nhận kết quả qua postMessage.
  var DOC_GET = { 'public': 1, adminList: 1, appsList: 1, usersList: 1 };
  var cho = {};
  window.addEventListener('message', function (ev) {
    var d = ev.data;
    if (!d || d.cbpmd !== 1 || !d.id || !cho[d.id]) return;
    cho[d.id](d.res);
  });

  function ketQua(res) {
    if (!res || res.ok !== true) {
      var err = new Error((res && res.loi) || 'Có lỗi không xác định.');
      err.hetPhien = !!(res && res.het_phien);
      err.xungDot = !!(res && res.xung_dot);
      throw err;
    }
    return res;
  }

  function jsonp(body) {
    return new Promise(function (resolve, reject) {
      var name = 'cbpmd_' + uid().replace(/[^a-zA-Z0-9]/g, '');
      var q = 'action=' + encodeURIComponent(body.action) + (body.token ? '&token=' + encodeURIComponent(body.token) : '') + '&callback=' + name;
      var sc = document.createElement('script');
      var timer;
      function xong() { clearTimeout(timer); delete window[name]; if (sc.parentNode) sc.parentNode.removeChild(sc); }
      window[name] = function (res) { xong(); resolve(res); };
      sc.onerror = function () { xong(); reject(new Error('Không kết nối được. Kiểm tra mạng rồi thử lại.')); };
      timer = setTimeout(function () { xong(); reject(new Error('Quá thời gian chờ. Kiểm tra mạng rồi thử lại.')); }, 45000);
      sc.src = URL_API + (URL_API.indexOf('?') < 0 ? '?' : '&') + q;
      document.head.appendChild(sc);
    });
  }

  function iframePost(body) {
    return new Promise(function (resolve, reject) {
      if (navigator.onLine === false) { reject(new Error('Máy đang mất mạng. Kiểm tra mạng rồi thử lại.')); return; }
      var id = uid();
      var data = {};
      Object.keys(body).forEach(function (k) { data[k] = body[k]; });
      data._rid = id;
      var fr = document.createElement('iframe');
      fr.name = 'cbpmd_fr_' + id.replace(/[^a-zA-Z0-9]/g, '');
      fr.style.display = 'none';
      fr.setAttribute('aria-hidden', 'true');
      var form = document.createElement('form');
      form.method = 'POST';
      form.action = URL_API;
      form.target = fr.name;
      form.acceptCharset = 'UTF-8';
      form.style.display = 'none';
      var inp = document.createElement('input');
      inp.type = 'hidden'; inp.name = 'payload'; inp.value = JSON.stringify(data);
      form.appendChild(inp);
      var timer, sauTai;
      function xong() {
        clearTimeout(timer); clearTimeout(sauTai); delete cho[id];
        setTimeout(function () { if (fr.parentNode) fr.parentNode.removeChild(fr); if (form.parentNode) form.parentNode.removeChild(form); }, 0);
      }
      cho[id] = function (res) { xong(); resolve(res); };
      timer = setTimeout(function () {
        xong();
        reject(new Error('Quá thời gian chờ phản hồi. Hãy tải lại để kiểm tra trước khi gửi lại.'));
      }, 60000);
      var daTai = false;
      fr.addEventListener('load', function () {
        if (!daTai) { daTai = true; return; } // lần load đầu là trang trống
        clearTimeout(sauTai);
        sauTai = setTimeout(function () {
          if (!cho[id]) return;
          xong();
          reject(new Error('Máy chủ không trả kết quả. Hãy tải lại để kiểm tra trước khi gửi lại.'));
        }, 20000);
      });
      document.body.appendChild(fr);
      document.body.appendChild(form);
      form.submit();
    });
  }

  function api(body) {
    if (!URL_API) return Promise.reject(new Error('Chưa cấu hình kết nối (SCRIPT_URL trong config.js).'));
    return (DOC_GET[body.action] ? jsonp(body) : iframePost(body)).then(ketQua);
  }

  // ---------- Tải kho công khai ----------
  function loadPublic() {
    return api({ action: 'public' }).then(function (res) {
      setKho(res.apps || [], res.items || [], res.luc, false);
      try { localStorage.setItem(LS_KHO, JSON.stringify({ apps: state.apps, items: state.items, luc: res.luc })); } catch (e) { /* bộ nhớ đầy: bỏ qua */ }
    }).catch(function (e) {
      var cached = null;
      try { cached = JSON.parse(localStorage.getItem(LS_KHO) || 'null'); } catch (x) { cached = null; }
      if (cached && cached.items) {
        setKho(cached.apps || [], cached.items, cached.luc, true);
        banner('warn', 'Không tải được kho mới nhất (' + esc(e.message) + '). Đang dùng dữ liệu đã lưu lúc ' + esc(fmtTime(cached.luc)) + '.');
      } else {
        banner('err', 'Không tải được kho câu hỏi: ' + esc(e.message));
        state.loaded = false;
        renderAppSelects();
      }
    });
  }

  function setKho(apps, items, luc, fromCache) {
    state.apps = apps; state.items = items; state.loadedAt = luc; state.fromCache = fromCache; state.loaded = true;
    state.index = items.map(function (it) {
      var f = { loi: norm(it.loi), tukhoa: norm(String(it.tukhoa || '').replace(/[,;]/g, ' ')), hoi: norm(it.hoi), xuly: norm(it.xuly) };
      var words = {};
      Object.keys(f).forEach(function (k) { words[k] = f[k] ? f[k].split(' ') : []; });
      return { it: it, f: f, w: words };
    });
    renderAppSelects();
  }

  function renderAppSelects() {
    var opts = state.apps.map(function (a) { return '<option>' + esc(a) + '</option>'; }).join('');
    var cur = $('appFilter').value;
    $('appFilter').innerHTML = '<option value="">Tất cả phần mềm</option>' + opts;
    if (state.apps.indexOf(cur) >= 0) $('appFilter').value = cur;
    var cur2 = $('fUd').value;
    $('fUd').innerHTML = '<option value="">— Chọn —</option>' + opts;
    if (state.apps.indexOf(cur2) >= 0) $('fUd').value = cur2;
  }

  // ---------- Tìm kiếm ----------
  var STOP = { toi: 1, minh: 1, em: 1, a: 1, ah: 1, nhe: 1, oi: 1, voi: 1, cho: 1, la: 1, thi: 1, ma: 1, nhu: 1, the: 1, nao: 1, sao: 1, gi: 1, hoi: 1, giup: 1, xin: 1, vay: 1, nhi: 1, ha: 1 };
  var W = { loi: 4, tukhoa: 3, hoi: 3, xuly: 1 };

  function search(q, app) {
    var nq = norm(q);
    var toks = nq.split(' ').filter(function (t) { return t && !STOP[t]; });
    if (!toks.length) toks = nq.split(' ').filter(Boolean);
    if (!toks.length) return [];
    var res = [];
    state.index.forEach(function (x) {
      if (app && x.it.ud !== app) return;
      var score = 0, matched = 0;
      toks.forEach(function (t) {
        var best = 0;
        Object.keys(W).forEach(function (k) {
          var ws = x.w[k];
          if (!ws.length) return;
          if (ws.indexOf(t) >= 0) best = Math.max(best, W[k]);
          else if (t.length >= 3 && ws.some(function (w) { return w.indexOf(t) === 0; })) best = Math.max(best, W[k] * 0.6);
        });
        if (best > 0) { matched++; score += best; }
      });
      if (!matched) return;
      for (var i = 0; i < toks.length - 1; i++) {
        var pair = toks[i] + ' ' + toks[i + 1];
        if ((' ' + x.f.loi + ' ').indexOf(' ' + pair + ' ') >= 0 || (' ' + x.f.hoi + ' ').indexOf(' ' + pair + ' ') >= 0 || (' ' + x.f.tukhoa + ' ').indexOf(' ' + pair + ' ') >= 0) score += 1.5;
      }
      if (nq.length >= 8) {
        if (x.f.loi.indexOf(nq) >= 0) score += 6;
        else if (x.f.hoi.indexOf(nq) >= 0 || x.f.tukhoa.indexOf(nq) >= 0) score += 4;
      }
      var cov = matched / toks.length;
      var final = score * (0.5 + cov);
      if (cov >= 0.5 || score >= 6) res.push({ it: x.it, s: final });
    });
    res.sort(function (a, b) { return b.s - a.s; });
    return res;
  }

  // ---------- Khung chat ----------
  function addMsg(who, html) {
    var d = document.createElement('div');
    d.className = 'msg ' + who;
    d.innerHTML = '<div class="bubble">' + html + '</div>';
    $('chatInner').appendChild(d);
    $('chat').scrollTop = $('chat').scrollHeight;
    return d;
  }
  function answerHtml(it) {
    var link = safeLink(it.link);
    return '<div class="answer"><span class="tag">' + esc(it.ud) + '</span><h3>' + esc(it.hoi) + '</h3>' +
      (it.loi ? '<div class="err-text">Thông báo: “' + esc(it.loi) + '”</div>' : '') +
      '<div class="steps">' + esc(it.xuly) + '</div>' +
      (it.nguoixl ? '<div class="who">Người xử lý: <b>' + esc(it.nguoixl) + '</b></div>' : '') +
      (link ? '<div class="chips"><a class="btn secondary small" href="' + esc(link) + '" target="_blank" rel="noopener noreferrer">Mở file hướng dẫn</a></div>' : '') +
      '</div>';
  }
  function chipsHtml(list, label) {
    if (!list.length) return '';
    return '<div style="margin-top:10px;font-size:14px;color:var(--muted)">' + esc(label) + '</div><div class="chips">' +
      list.map(function (it) { return '<button type="button" class="chip" data-ma="' + esc(it.ma) + '">' + esc(it.hoi) + '</button>'; }).join('') + '</div>';
  }
  function findItem(ma) { for (var i = 0; i < state.items.length; i++) if (state.items[i].ma === ma) return state.items[i]; return null; }

  function welcome() {
    $('chatInner').innerHTML = '';
    var app = $('appFilter').value;
    var pool = state.items.filter(function (it) { return !app || it.ud === app; });
    var html = 'Xin chào! Hãy gõ câu hỏi, hoặc chép nguyên nội dung thông báo lỗi trên màn hình (ví dụ: <i>“giao dịch đang được xử lý”</i>).';
    if (!state.loaded) html += '<br><br>Chưa tải được kho câu hỏi nên chưa tra cứu được.';
    else if (!state.items.length) html += '<br><br>Kho chưa có câu hỏi nào được duyệt.';
    else html += chipsHtml(pool.slice(0, 6), app ? 'Câu hỏi thường gặp về ' + app + ':' : 'Một số câu hỏi thường gặp:');
    addMsg('bot', html);
  }

  function ask(q) {
    q = String(q || '').trim();
    if (!q) return;
    addMsg('user', esc(q));
    if (!state.loaded) { addMsg('bot', 'Chưa tải được kho câu hỏi. Vui lòng kiểm tra mạng rồi tải lại trang.'); return; }
    var app = $('appFilter').value;
    var r = search(q, app);
    if (!r.length && app) {
      var all = search(q, '');
      if (all.length) {
        addMsg('bot', 'Không thấy trong <b>' + esc(app) + '</b>, nhưng có câu gần giống ở phần mềm khác:' + chipsHtml(all.slice(0, 5).map(function (x) { return x.it; }), ''));
        return;
      }
    }
    if (!r.length) {
      var d = addMsg('bot', 'Xin lỗi, tôi chưa tìm thấy câu phù hợp. Bạn thử gõ từ khóa khác ngắn hơn, hoặc gửi câu hỏi này để người duyệt bổ sung vào kho.' +
        '<div class="chips"><button type="button" class="btn secondary small" data-gui="1">Gửi câu hỏi này</button></div>');
      d.querySelector('[data-gui]').addEventListener('click', function () { goSendQuestion(q, app); });
      return;
    }
    var top = r[0];
    var others = r.slice(1, 5).filter(function (x) { return x.s >= top.s * 0.4; }).map(function (x) { return x.it; });
    addMsg('bot', answerHtml(top.it) + chipsHtml(others, 'Có thể bạn muốn hỏi:'));
  }

  function goSendQuestion(q, app) {
    showPage('nap');
    showNap('mot');
    $('fHoi').value = q;
    if (app) $('fUd').value = app;
    $('fChuaBiet').checked = true;
    toggleXuLy();
    ($('napTen').value ? $('fUd') : $('napTen')).focus();
  }

  // ---------- Điều hướng ----------
  function showPage(p) {
    document.querySelectorAll('.tab').forEach(function (t) { t.setAttribute('aria-selected', String(t.dataset.page === p)); });
    ['chat', 'nap', 'admin'].forEach(function (k) { $('page-' + k).classList.toggle('hidden', k !== p); });
    if (p === 'admin' && state.admin && !state.adItems.length) adminLoad();
  }
  function showNap(k) {
    document.querySelectorAll('[data-nap]').forEach(function (t) { t.setAttribute('aria-selected', String(t.dataset.nap === k)); });
    $('napForm').classList.toggle('hidden', k !== 'mot');
    $('napLo').classList.toggle('hidden', k !== 'lo');
  }

  // ---------- Nạp từng câu ----------
  function toggleXuLy() { $('xulyBox').classList.toggle('hidden', $('fChuaBiet').checked); }

  function napTen() {
    var t = $('napTen').value.trim();
    if (t) { try { localStorage.setItem(LS_TEN, t); } catch (e) { /* bỏ qua */ } }
    return t;
  }

  function submitMot(ev) {
    ev.preventDefault();
    var msg = $('napMsg');
    var ten = napTen();
    var chuaBiet = $('fChuaBiet').checked;
    var item = {
      ud: $('fUd').value, hoi: $('fHoi').value.trim(), loi: $('fLoi').value.trim(), tukhoa: $('fTuKhoa').value.trim(),
      xuly: chuaBiet ? '' : $('fXuLy').value.trim(), nguoixl: chuaBiet ? '' : $('fNguoiXl').value.trim(), link: chuaBiet ? '' : $('fLink').value.trim()
    };
    var thieu = [];
    if (!ten) thieu.push('Họ tên người nạp');
    if (!item.ud) thieu.push('Phần mềm');
    if (!item.hoi) thieu.push('Câu hỏi');
    if (!chuaBiet && !item.xuly) thieu.push('Cách xử lý');
    if (!chuaBiet && !item.nguoixl) thieu.push('Người xử lý');
    if (thieu.length) { notice(msg, 'err', 'Còn thiếu: ' + esc(thieu.join(', ')) + '.'); return; }
    if (item.link && !safeLink(item.link)) { notice(msg, 'err', 'Link file hướng dẫn phải bắt đầu bằng http:// hoặc https://'); return; }
    var btn = $('napBtn');
    busy(btn, true, 'Đang gửi…');
    notice(msg, '', '');
    api({ action: 'submit', item: item, nguoi_nap: ten, chua_co_xu_ly: chuaBiet, client_id: state.napClientId }).then(function (res) {
      notice(msg, 'ok', 'Đã gửi thành công (mã <b>' + esc(res.ma) + '</b>). Câu hỏi đang <b>Chờ duyệt</b>.');
      ['fHoi', 'fLoi', 'fTuKhoa', 'fXuLy', 'fNguoiXl', 'fLink'].forEach(function (id) { $(id).value = ''; });
      $('fChuaBiet').checked = false; toggleXuLy();
      state.napClientId = uid();
    }).catch(function (e) {
      notice(msg, 'err', 'Chưa gửi được: ' + esc(e.message) + ' Nội dung vẫn còn trên form, bạn có thể bấm Gửi lại.');
    }).then(function () { busy(btn, false); });
  }

  // ---------- Nạp từ Excel ----------
  var COT_MAU = ['Ứng dụng', 'Câu hỏi', 'Nội dung thông báo lỗi', 'Từ khóa', 'Cách xử lý', 'Người xử lý', 'Link file hướng dẫn'];
  var MAP_COT = { 'ung dung': 'ud', 'phan mem': 'ud', 'phan mem ung dung': 'ud', 'cau hoi': 'hoi', 'noi dung thong bao loi': 'loi', 'thong bao loi': 'loi',
    'tu khoa': 'tukhoa', 'cach xu ly': 'xuly', 'nguoi xu ly': 'nguoixl', 'link file huong dan': 'link', 'link': 'link' };

  function taiMau() {
    if (!window.XLSX) { notice($('loMsg'), 'err', 'Không tải được thư viện Excel (xlsx.full.min.js).'); return; }
    var wb = XLSX.utils.book_new();
    var vd = state.apps[0] || 'Thu nộp Đảng phí (Hệ thống giải quyết TTHC)';
    var ws = XLSX.utils.aoa_to_sheet([COT_MAU, [vd, 'Nộp Đảng phí báo có giao dịch đang được xử lý',
      'Có 1 giao dịch liên quan đang được xử lý, đồng chí vui lòng vào lại sau ... để thực hiện thanh toán',
      'giao dịch đang xử lý, đảng phí', 'Bí thư chi bộ vào Danh sách chờ nộp → Từ chối hồ sơ', 'Bí thư chi bộ', '']]);
    ws['!cols'] = [{ wch: 34 }, { wch: 45 }, { wch: 50 }, { wch: 30 }, { wch: 55 }, { wch: 20 }, { wch: 30 }];
    XLSX.utils.book_append_sheet(wb, ws, 'CauHoi');
    var hd = [['HƯỚNG DẪN'], ['- Mỗi câu một dòng ở sheet CauHoi, không đổi tên cột. Xóa dòng ví dụ trước khi nạp nếu không cần.'],
      ['- Bắt buộc: Ứng dụng, Câu hỏi, Cách xử lý, Người xử lý.'], ['- Cột Ứng dụng phải ghi đúng một trong các tên dưới đây:'], ['']]
      .concat((state.apps.length ? state.apps : ['(chưa tải được danh mục)']).map(function (a) { return [a]; }));
    var ws2 = XLSX.utils.aoa_to_sheet(hd);
    ws2['!cols'] = [{ wch: 90 }];
    XLSX.utils.book_append_sheet(wb, ws2, 'HuongDan');
    XLSX.writeFile(wb, 'mau_nap_cau_hoi_chatbot.xlsx');
  }

  function docFile(ev) {
    var f = ev.target.files && ev.target.files[0];
    $('loPreview').classList.add('hidden');
    notice($('loMsg'), '', '');
    state.loRows = [];
    if (!f) return;
    $('fileName').textContent = f.name;
    if (!window.XLSX) { notice($('loMsg'), 'err', 'Không tải được thư viện Excel (xlsx.full.min.js).'); return; }
    if (f.size > 10 * 1024 * 1024) { notice($('loMsg'), 'err', 'File quá lớn (trên 10 MB).'); return; }
    var rd = new FileReader();
    rd.onerror = function () { notice($('loMsg'), 'err', 'Không đọc được file.'); };
    rd.onload = function () {
      try {
        var wb = XLSX.read(new Uint8Array(rd.result), { type: 'array' });
        var name = wb.SheetNames.indexOf('CauHoi') >= 0 ? 'CauHoi' : wb.SheetNames[0];
        var aoa = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '', raw: false });
        kiemTraLo(aoa);
      } catch (e) {
        notice($('loMsg'), 'err', 'File không đúng định dạng Excel hoặc bị hỏng: ' + esc(e.message));
      }
      ev.target.value = '';
    };
    rd.readAsArrayBuffer(f);
  }

  function kiemTraLo(aoa) {
    if (!aoa.length) { notice($('loMsg'), 'err', 'File không có dữ liệu.'); return; }
    var head = aoa[0].map(function (h) { return MAP_COT[norm(h)] || null; });
    var thieuCot = ['ud', 'hoi', 'xuly', 'nguoixl'].filter(function (k) { return head.indexOf(k) < 0; });
    if (thieuCot.length) {
      var ten = { ud: 'Ứng dụng', hoi: 'Câu hỏi', xuly: 'Cách xử lý', nguoixl: 'Người xử lý' };
      notice($('loMsg'), 'err', 'Dòng 1 thiếu cột: ' + esc(thieuCot.map(function (k) { return ten[k]; }).join(', ')) + '. Hãy dùng file mẫu.');
      return;
    }
    var appByNorm = {};
    state.apps.forEach(function (a) { appByNorm[norm(a)] = a; });
    var khoKey = {};
    state.items.forEach(function (it) { khoKey[norm(it.ud) + '|' + norm(it.hoi)] = it.ma; });
    var fileKey = {};
    var rows = [];
    for (var i = 1; i < aoa.length; i++) {
      var r = aoa[i];
      if (!r.some(function (v) { return String(v).trim(); })) continue;
      var it = { dong: i + 1 };
      head.forEach(function (k, j) { if (k) it[k] = String(r[j] == null ? '' : r[j]).trim(); });
      var loi = [];
      if (!it.ud) loi.push('thiếu Ứng dụng');
      else if (!appByNorm[norm(it.ud)]) loi.push('Ứng dụng không có trong danh mục');
      else it.ud = appByNorm[norm(it.ud)];
      if (!it.hoi) loi.push('thiếu Câu hỏi');
      if (!it.xuly) loi.push('thiếu Cách xử lý');
      if (!it.nguoixl) loi.push('thiếu Người xử lý');
      if (it.link && !safeLink(it.link)) loi.push('Link phải bắt đầu bằng http(s)://');
      var key = norm(it.ud) + '|' + norm(it.hoi);
      var kq = { it: it, loi: loi, trungFile: false, trungKho: '' };
      if (!loi.length) {
        if (fileKey[key]) kq.trungFile = fileKey[key];
        else fileKey[key] = it.dong;
        if (khoKey[key]) kq.trungKho = khoKey[key];
      }
      rows.push(kq);
    }
    if (!rows.length) { notice($('loMsg'), 'err', 'File không có dòng dữ liệu nào (từ dòng 2).'); return; }
    state.loRows = rows;
    renderLo();
  }

  function renderLo() {
    var rows = state.loRows;
    var boQua = $('boQuaTrung').checked;
    var nLoi = 0, nTrungFile = 0, nTrungKho = 0, nNap = 0;
    $('loBody').innerHTML = rows.map(function (k) {
      var st;
      if (k.loi.length) { nLoi++; st = '<span class="st err">Lỗi: ' + esc(k.loi.join(', ')) + '</span>'; }
      else if (k.trungFile) { nTrungFile++; st = '<span class="st warn">Trùng dòng ' + k.trungFile + ' trong file, bỏ qua</span>'; }
      else if (k.trungKho) { nTrungKho++; if (!boQua) nNap++; st = '<span class="st warn">Trùng câu ' + esc(k.trungKho) + ' trong kho' + (boQua ? ', bỏ qua' : ', vẫn nạp') + '</span>'; }
      else { nNap++; st = '<span class="st ok">Hợp lệ</span>'; }
      return '<tr><td>' + k.it.dong + '</td><td>' + esc(k.it.ud) + '</td><td>' + esc(k.it.hoi) + '</td><td>' + st + '</td></tr>';
    }).join('');
    $('loSummary').innerHTML = 'Đọc được <b>' + rows.length + '</b> dòng: <b>' + nNap + '</b> sẽ nạp, ' + nLoi + ' dòng lỗi, ' +
      nTrungFile + ' trùng trong file, ' + nTrungKho + ' trùng với kho đã duyệt.' + (nLoi ? ' Sửa dòng lỗi trong file rồi chọn lại nếu cần.' : '');
    $('btnNapLo').textContent = 'Nạp ' + nNap + ' dòng';
    $('btnNapLo').disabled = nNap === 0;
    $('loPreview').classList.remove('hidden');
  }

  function napLo() {
    var ten = napTen();
    if (!ten) { notice($('loMsg'), 'err', 'Nhập Họ tên người nạp ở đầu trang.'); $('napTen').focus(); return; }
    var boQua = $('boQuaTrung').checked;
    var send = state.loRows.filter(function (k) { return !k.loi.length && !k.trungFile && !(boQua && k.trungKho); }).map(function (k) { return k.it; });
    if (!send.length) return;
    var chunks = [];
    for (var i = 0; i < send.length; i += 500) chunks.push(send.slice(i, i + 500));
    var btn = $('btnNapLo');
    busy(btn, true, 'Đang nạp…');
    var tong = { da_nap: 0, loi: [], trung: [] };
    var baseId = uid();
    var p = Promise.resolve();
    chunks.forEach(function (c, idx) {
      p = p.then(function () {
        return api({ action: 'submitBatch', rows: c, nguoi_nap: ten, bo_qua_trung: boQua, client_id: baseId + '-' + idx }).then(function (res) {
          tong.da_nap += res.da_nap; tong.loi = tong.loi.concat(res.loi_dong || []); tong.trung = tong.trung.concat(res.trung || []);
        });
      });
    });
    p.then(function () {
      var html = 'Đã nạp <b>' + tong.da_nap + '</b> câu vào kho, trạng thái <b>Chờ duyệt</b>.';
      if (tong.trung.length) html += '<br>' + tong.trung.length + ' câu trùng với câu đã có (kể cả câu đang chờ duyệt)' + (boQua ? ' nên đã bỏ qua' : '') + ': dòng ' + tong.trung.map(function (t) { return t.dong; }).join(', ') + '.';
      if (tong.loi.length) html += '<br>Máy chủ từ chối ' + tong.loi.length + ' dòng: ' + tong.loi.map(function (l) { return 'dòng ' + l.dong + ' (' + esc(l.loi) + ')'; }).join('; ') + '.';
      notice($('loMsg'), tong.loi.length ? 'warn' : 'ok', html);
      $('loPreview').classList.add('hidden');
      state.loRows = [];
      $('fileName').textContent = '';
    }).catch(function (e) {
      notice($('loMsg'), 'err', 'Nạp chưa xong: ' + esc(e.message) + (tong.da_nap ? ' Đã nạp được ' + tong.da_nap + ' câu ở các phần trước.' : ' Chưa có câu nào được nạp.') + ' Bạn có thể bấm Nạp lại; các câu đã nạp sẽ được nhận diện trùng.');
    }).then(function () { busy(btn, false); });
  }

  // ---------- Quản trị ----------
  function setAdmin(a) {
    state.admin = a;
    if (a) { try { sessionStorage.setItem(SS_TOKEN, JSON.stringify(a)); } catch (e) { /* bỏ qua */ } }
    else { try { sessionStorage.removeItem(SS_TOKEN); } catch (e) { /* bỏ qua */ } state.adItems = []; }
    $('loginForm').classList.toggle('hidden', !!a);
    $('adminArea').classList.toggle('hidden', !a);
    $('pendingBadge').classList.add('hidden');
    if (a) {
      $('adName').textContent = a.ho_ten;
      $('adRole').textContent = a.vai_tro;
      $('tabNd').classList.toggle('hidden', a.vai_tro !== 'QUẢN TRỊ CHÍNH');
    }
  }

  function adApi(body) {
    body.token = state.admin && state.admin.token;
    return api(body).catch(function (e) {
      if (e.hetPhien) { setAdmin(null); notice($('lgMsg'), 'err', esc(e.message)); }
      throw e;
    });
  }

  function login(ev) {
    ev.preventDefault();
    var ten = $('lgTen').value.trim(), mk = $('lgMk').value;
    if (!ten || !mk) { notice($('lgMsg'), 'err', 'Nhập họ tên và mật khẩu.'); return; }
    var btn = $('lgBtn');
    busy(btn, true, 'Đang đăng nhập…');
    api({ action: 'login', ho_ten: ten, mat_khau: mk }).then(function (res) {
      $('lgMk').value = '';
      notice($('lgMsg'), '', '');
      setAdmin({ token: res.token, ho_ten: res.ho_ten, vai_tro: res.vai_tro });
      adminLoad();
    }).catch(function (e) { notice($('lgMsg'), 'err', esc(e.message)); }).then(function () { busy(btn, false); });
  }

  function logout() {
    var t = state.admin && state.admin.token;
    setAdmin(null);
    if (t) api({ action: 'logout', token: t }).catch(function () { /* phiên sẽ tự hết hạn */ });
  }

  function adminLoad() {
    var showLoading = !$('adMsg').innerHTML;
    if (showLoading) notice($('adMsg'), 'info', 'Đang tải…');
    return adApi({ action: 'adminList' }).then(function (res) {
      state.adItems = res.items || [];
      state.adApps = res.apps || [];
      if (showLoading) notice($('adMsg'), '', '');
      renderAdmin();
      if (state.admin && state.admin.vai_tro === 'QUẢN TRỊ CHÍNH') loadUsers();
    }).catch(function (e) { notice($('adMsg'), 'err', esc(e.message)); });
  }

  function showAd(k) {
    document.querySelectorAll('[data-ad]').forEach(function (t) { t.setAttribute('aria-selected', String(t.dataset.ad === k)); });
    ['cho', 'kho', 'ud', 'nd'].forEach(function (x) { $('ad-' + x).classList.toggle('hidden', x !== k); });
  }

  function stClass(tt) { return tt === TT.DA ? 'ok' : tt === TT.CHO ? 'warn' : tt === TT.TU_CHOI ? 'err' : 'muted'; }

  function itemRow(it) {
    return '<button type="button" class="list-item" data-ma="' + esc(it.ma) + '">' +
      '<span class="st ' + stClass(it.tt) + '">' + esc(it.tt) + '</span> <b>' + esc(it.hoi) + '</b>' +
      '<div class="meta">' + esc(it.ma) + ' · ' + esc(it.ud) + ' · Nạp bởi ' + esc(it.nguoinap) + ' lúc ' + esc(fmtTime(it.ngaynap)) +
      (it.nguon ? ' · ' + esc(it.nguon) : '') + (it.nguoiduyet ? ' · Duyệt/xử lý: ' + esc(it.nguoiduyet) : '') + '</div></button>';
  }

  function renderAdmin() {
    var cho = state.adItems.filter(function (it) { return it.tt === TT.CHO; });
    $('cntCho').textContent = '(' + cho.length + ')';
    var badge = $('pendingBadge');
    badge.textContent = cho.length; badge.classList.toggle('hidden', !cho.length);
    $('ad-cho').innerHTML = cho.length ? cho.map(itemRow).join('') : '<div class="empty">Không có câu nào đang chờ duyệt.</div>';

    var opts = state.adApps.map(function (u) { return '<option>' + esc(u.ten_ud) + '</option>'; }).join('');
    var cur = $('khoUd').value;
    $('khoUd').innerHTML = '<option value="">Tất cả phần mềm</option>' + opts;
    $('khoUd').value = cur;
    renderKho();
    renderUd();
  }

  function renderKho() {
    var tt = $('khoTT').value, ud = $('khoUd').value, q = norm($('khoTim').value);
    var list = state.adItems.filter(function (it) {
      if (tt && it.tt !== tt) return false;
      if (ud && it.ud !== ud) return false;
      if (q && norm([it.ma, it.hoi, it.loi, it.tukhoa, it.xuly, it.nguoixl].join(' ')).indexOf(q) < 0) return false;
      return true;
    });
    $('khoList').innerHTML = list.length ? '<div class="hint" style="margin-bottom:8px;color:var(--muted);font-size:14px">' + list.length + ' câu</div>' + list.map(itemRow).join('') : '<div class="empty">Không có câu phù hợp.</div>';
  }

  function renderUd() {
    $('udList').innerHTML = state.adApps.length ? state.adApps.map(function (u) {
      var n = state.adItems.filter(function (it) { return it.ud === u.ten_ud; }).length;
      return '<div class="card" data-ud="' + esc(u.ma_ud) + '"><div class="toolbar" style="margin:0">' +
        '<input type="text" value="' + esc(u.ten_ud) + '" maxlength="120" aria-label="Tên phần mềm">' +
        '<label class="check" style="margin:0"><input type="checkbox"' + (u.dang_dung ? ' checked' : '') + '> Đang dùng</label>' +
        '<button type="button" class="btn small">Lưu</button></div><div class="hint" style="font-size:13px;color:var(--muted);margin-top:4px">' + esc(u.ma_ud) + ' · ' + n + ' câu</div></div>';
    }).join('') : '<div class="empty">Chưa có phần mềm nào.</div>';
  }

  function saveUd(card) {
    var btn = card.querySelector('button');
    var ten = card.querySelector('input[type=text]').value.trim();
    var dung = card.querySelector('input[type=checkbox]').checked;
    busy(btn, true, 'Đang lưu…');
    adApi({ action: 'appSave', ma_ud: card.dataset.ud, ten_ud: ten, dang_dung: dung }).then(function () {
      notice($('adMsg'), 'ok', 'Đã lưu phần mềm. Người dùng thấy thay đổi khi tải lại trang.');
      return adminLoad().then(loadPublic);
    }).catch(function (e) { notice($('adMsg'), 'err', esc(e.message)); }).then(function () { busy(btn, false); });
  }

  function addUd(ev) {
    ev.preventDefault();
    var ten = $('udTen').value.trim();
    if (!ten) return;
    var btn = ev.target.querySelector('button');
    busy(btn, true, 'Đang thêm…');
    adApi({ action: 'appSave', ten_ud: ten }).then(function () {
      $('udTen').value = '';
      notice($('adMsg'), 'ok', 'Đã thêm phần mềm “' + esc(ten) + '”.');
      return adminLoad().then(loadPublic);
    }).catch(function (e) { notice($('adMsg'), 'err', esc(e.message)); }).then(function () { busy(btn, false); });
  }

  // Hộp thoại sửa/duyệt câu
  function openEditor(ma) {
    var it = null;
    state.adItems.forEach(function (x) { if (x.ma === ma) it = x; });
    if (!it) return;
    var appOpts = state.adApps.map(function (u) { return '<option' + (u.ten_ud === it.ud ? ' selected' : '') + '>' + esc(u.ten_ud) + '</option>'; }).join('');
    if (!state.adApps.some(function (u) { return u.ten_ud === it.ud; })) appOpts = '<option selected>' + esc(it.ud) + '</option>' + appOpts;
    var btns = '';
    if (it.tt === TT.CHO || it.tt === TT.TU_CHOI) btns += '<button class="btn success" data-hd="DUYET">Duyệt</button>';
    if (it.tt === TT.CHO) btns += '<button class="btn danger" data-hd="TU_CHOI">Từ chối</button>';
    if (it.tt === TT.DA) btns += '<button class="btn danger" data-hd="AN">Ẩn khỏi chatbot</button>';
    if (it.tt === TT.AN) btns += '<button class="btn success" data-hd="HIEN">Hiện lại</button>';
    btns += '<button class="btn secondary" data-hd="LUU">Lưu sửa</button><button class="btn ghost" data-hd="DONG">Đóng</button>';
    $('modalRoot').innerHTML = '<div class="modal-bg"><div class="modal" role="dialog" aria-modal="true" aria-label="Sửa câu hỏi">' +
      '<h2>' + esc(it.ma) + ' <span class="st ' + stClass(it.tt) + '">' + esc(it.tt) + '</span></h2>' +
      '<div class="hint" style="font-size:13px;color:var(--muted);margin-bottom:12px">Nạp bởi ' + esc(it.nguoinap) + ' lúc ' + esc(fmtTime(it.ngaynap)) + ' · ' + esc(it.nguon) +
      (it.nguoiduyet ? '<br>Duyệt/xử lý gần nhất: ' + esc(it.nguoiduyet) + ' lúc ' + esc(fmtTime(it.ngayduyet)) : '') + '</div>' +
      '<div class="field"><label>Phần mềm <span class="req">*</span></label><select id="eUd">' + appOpts + '</select></div>' +
      '<div class="field"><label>Câu hỏi <span class="req">*</span></label><textarea id="eHoi" rows="2" maxlength="500">' + esc(it.hoi) + '</textarea></div>' +
      '<div class="field"><label>Nội dung thông báo lỗi</label><textarea id="eLoi" rows="2" maxlength="1000">' + esc(it.loi) + '</textarea></div>' +
      '<div class="field"><label>Từ khóa</label><input type="text" id="eTuKhoa" maxlength="300" value="' + esc(it.tukhoa) + '"></div>' +
      '<div class="field"><label>Cách xử lý <span class="req">*</span></label><textarea id="eXuLy" rows="5" maxlength="5000">' + esc(it.xuly) + '</textarea></div>' +
      '<div class="field"><label>Người xử lý <span class="req">*</span></label><input type="text" id="eNguoiXl" maxlength="200" value="' + esc(it.nguoixl) + '"></div>' +
      '<div class="field"><label>Link file hướng dẫn</label><input type="url" id="eLink" maxlength="1000" value="' + esc(it.link) + '"></div>' +
      '<div class="field"><label>Ghi chú duyệt / lý do từ chối</label><input type="text" id="eGhiChu" maxlength="500" value="' + esc(it.ghichu) + '"></div>' +
      '<div id="eMsg"></div><div class="actions">' + btns + '</div></div></div>';
    var root = $('modalRoot');
    root.querySelector('.modal-bg').addEventListener('click', function (e) { if (e.target === e.currentTarget) closeModal(); });
    root.querySelectorAll('[data-hd]').forEach(function (b) {
      b.addEventListener('click', function () { editorAction(it, b.dataset.hd, b); });
    });
    $('eHoi').focus();
  }
  function closeModal() { $('modalRoot').innerHTML = ''; }

  function editorAction(it, hd, btn) {
    if (hd === 'DONG') { closeModal(); return; }
    var item = { ud: $('eUd').value, hoi: $('eHoi').value.trim(), loi: $('eLoi').value.trim(), tukhoa: $('eTuKhoa').value.trim(),
      xuly: $('eXuLy').value.trim(), nguoixl: $('eNguoiXl').value.trim(), link: $('eLink').value.trim() };
    var msg = $('eMsg');
    if (hd === 'DUYET') {
      var thieu = [];
      if (!item.hoi) thieu.push('Câu hỏi');
      if (!item.xuly) thieu.push('Cách xử lý');
      if (!item.nguoixl) thieu.push('Người xử lý');
      if (thieu.length) { notice(msg, 'err', 'Muốn duyệt cần điền: ' + esc(thieu.join(', ')) + '.'); return; }
    }
    if (item.link && !safeLink(item.link)) { notice(msg, 'err', 'Link phải bắt đầu bằng http:// hoặc https://'); return; }
    var all = $('modalRoot').querySelectorAll('[data-hd]');
    all.forEach(function (b) { b.disabled = true; });
    busy(btn, true, 'Đang lưu…');
    adApi({ action: 'adminSave', ma: it.ma, hanh_dong: hd, item: item, ghi_chu: $('eGhiChu').value.trim(), capnhat_cu: it.capnhat }).then(function (res) {
      var ten = { DUYET: 'Đã duyệt', TU_CHOI: 'Đã từ chối', AN: 'Đã ẩn', HIEN: 'Đã hiện lại', LUU: 'Đã lưu' }[hd];
      closeModal();
      notice($('adMsg'), 'ok', ten + ' câu ' + esc(res.ma) + '.' + (hd !== 'TU_CHOI' ? ' Chatbot dùng nội dung mới khi người dùng tải lại trang.' : ''));
      return adminLoad().then(loadPublic);
    }).catch(function (e) {
      notice(msg, 'err', esc(e.message));
      all.forEach(function (b) { b.disabled = false; });
      busy(btn, false);
    });
  }

  // Người duyệt
  function loadUsers() {
    return adApi({ action: 'usersList' }).then(function (res) { state.users = res.users || []; renderUsers(); })
      .catch(function (e) { notice($('adMsg'), 'err', esc(e.message)); });
  }
  function renderUsers() {
    $('ndList').innerHTML = state.users.map(function (u, i) {
      return '<div class="card" data-u="' + i + '"><b>' + esc(u.ho_ten) + '</b> <span class="st ' + (u.dang_dung ? 'ok' : 'muted') + '">' + (u.dang_dung ? 'Đang dùng' : 'Đã khóa') + '</span>' +
        '<div class="toolbar" style="margin:8px 0 0">' +
        '<select aria-label="Vai trò"><option' + (u.vai_tro === 'NGƯỜI DUYỆT' ? ' selected' : '') + '>NGƯỜI DUYỆT</option><option' + (u.vai_tro === 'QUẢN TRỊ CHÍNH' ? ' selected' : '') + '>QUẢN TRỊ CHÍNH</option></select>' +
        '<label class="check" style="margin:0"><input type="checkbox"' + (u.dang_dung ? ' checked' : '') + '> Đang dùng</label>' +
        '<input type="text" placeholder="Mật khẩu mới (để trống nếu không đổi)" autocomplete="new-password">' +
        '<button type="button" class="btn small">Lưu</button></div></div>';
    }).join('');
  }
  function saveUser(card) {
    var u = state.users[Number(card.dataset.u)];
    var btn = card.querySelector('button');
    var mk = card.querySelector('input[type=text]').value;
    busy(btn, true, 'Đang lưu…');
    adApi({ action: 'userSave', ho_ten: u.ho_ten, vai_tro: card.querySelector('select').value, dang_dung: card.querySelector('input[type=checkbox]').checked, mat_khau_moi: mk })
      .then(function () { notice($('adMsg'), 'ok', 'Đã lưu người duyệt ' + esc(u.ho_ten) + '.'); return loadUsers(); })
      .catch(function (e) { notice($('adMsg'), 'err', esc(e.message)); }).then(function () { busy(btn, false); });
  }
  function addUser(ev) {
    ev.preventDefault();
    var ten = $('ndTen').value.trim(), mk = $('ndMk').value;
    if (!ten || mk.length < 6) { notice($('adMsg'), 'err', 'Nhập họ tên và mật khẩu ban đầu ít nhất 6 ký tự.'); return; }
    var btn = ev.target.querySelector('button[type=submit]');
    busy(btn, true, 'Đang thêm…');
    adApi({ action: 'userSave', moi: true, ho_ten: ten, mat_khau_moi: mk, vai_tro: $('ndVt').value }).then(function () {
      $('ndTen').value = ''; $('ndMk').value = '';
      notice($('adMsg'), 'ok', 'Đã thêm ' + esc(ten) + '. Hãy báo mật khẩu ban đầu cho người đó và nhắc đổi sau khi đăng nhập.');
      return loadUsers();
    }).catch(function (e) { notice($('adMsg'), 'err', esc(e.message)); }).then(function () { busy(btn, false); });
  }

  function doiMk() {
    $('modalRoot').innerHTML = '<div class="modal-bg"><form class="modal" id="mkForm" style="max-width:420px"><h2>Đổi mật khẩu</h2>' +
      '<div class="field"><label>Mật khẩu hiện tại</label><input type="password" id="mkCu" autocomplete="current-password"></div>' +
      '<div class="field"><label>Mật khẩu mới (≥ 6 ký tự)</label><input type="password" id="mkMoi" autocomplete="new-password"></div>' +
      '<div class="field"><label>Nhập lại mật khẩu mới</label><input type="password" id="mkMoi2" autocomplete="new-password"></div>' +
      '<div id="mkMsg"></div><div class="actions"><button class="btn" type="submit">Đổi mật khẩu</button><button class="btn ghost" type="button" id="mkDong">Đóng</button></div></form></div>';
    $('mkDong').addEventListener('click', closeModal);
    $('mkCu').focus();
    $('mkForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var moi = $('mkMoi').value;
      if (moi.length < 6) { notice($('mkMsg'), 'err', 'Mật khẩu mới ít nhất 6 ký tự.'); return; }
      if (moi !== $('mkMoi2').value) { notice($('mkMsg'), 'err', 'Hai lần nhập mật khẩu mới không khớp.'); return; }
      var btn = ev.target.querySelector('button[type=submit]');
      busy(btn, true, 'Đang đổi…');
      adApi({ action: 'changePassword', mat_khau_cu: $('mkCu').value, mat_khau_moi: moi }).then(function () {
        closeModal(); notice($('adMsg'), 'ok', 'Đã đổi mật khẩu.');
      }).catch(function (e) { notice($('mkMsg'), 'err', esc(e.message)); busy(btn, false); });
    });
  }

  // ---------- Khởi động ----------
  function init() {
    document.querySelectorAll('.tab').forEach(function (t) { t.addEventListener('click', function () { showPage(t.dataset.page); }); });
    document.querySelectorAll('[data-nap]').forEach(function (t) { t.addEventListener('click', function () { showNap(t.dataset.nap); }); });
    document.querySelectorAll('[data-ad]').forEach(function (t) { t.addEventListener('click', function () { showAd(t.dataset.ad); }); });

    $('askForm').addEventListener('submit', function (e) { e.preventDefault(); var v = $('askInput').value; $('askInput').value = ''; ask(v); });
    $('askInput').addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('askBtn').click(); } });
    $('appFilter').addEventListener('change', welcome);
    $('chatInner').addEventListener('click', function (e) {
      var c = e.target.closest('.chip[data-ma]');
      if (!c) return;
      var it = findItem(c.dataset.ma);
      if (it) { addMsg('user', esc(it.hoi)); addMsg('bot', answerHtml(it)); }
    });

    try { $('napTen').value = localStorage.getItem(LS_TEN) || ''; } catch (e) { /* bỏ qua */ }
    $('fChuaBiet').addEventListener('change', toggleXuLy);
    $('napForm').addEventListener('submit', submitMot);
    $('btnMau').addEventListener('click', taiMau);
    $('fileExcel').addEventListener('change', docFile);
    $('boQuaTrung').addEventListener('change', function () { if (state.loRows.length) renderLo(); });
    $('btnNapLo').addEventListener('click', napLo);

    $('loginForm').addEventListener('submit', login);
    $('btnLogout').addEventListener('click', logout);
    $('btnReload').addEventListener('click', function () { notice($('adMsg'), '', ''); adminLoad(); });
    $('btnDoiMk').addEventListener('click', doiMk);
    $('ad-cho').addEventListener('click', function (e) { var b = e.target.closest('[data-ma]'); if (b) openEditor(b.dataset.ma); });
    $('khoList').addEventListener('click', function (e) { var b = e.target.closest('[data-ma]'); if (b) openEditor(b.dataset.ma); });
    ['khoTT', 'khoUd'].forEach(function (id) { $(id).addEventListener('change', renderKho); });
    $('khoTim').addEventListener('input', renderKho);
    $('udForm').addEventListener('submit', addUd);
    $('udList').addEventListener('click', function (e) { if (e.target.tagName === 'BUTTON') saveUd(e.target.closest('[data-ud]')); });
    $('ndForm').addEventListener('submit', addUser);
    $('ndList').addEventListener('click', function (e) { if (e.target.tagName === 'BUTTON') saveUser(e.target.closest('[data-u]')); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && $('modalRoot').innerHTML) closeModal(); });

    var saved = null;
    try { saved = JSON.parse(sessionStorage.getItem(SS_TOKEN) || 'null'); } catch (e) { saved = null; }
    setAdmin(saved);

    if (!URL_API) {
      banner('err', 'Trang chưa được cấu hình kết nối kho câu hỏi. Người quản trị cần dán URL Apps Script vào file <b>config.js</b> (xem hướng dẫn cài đặt).');
      welcome();
      return;
    }
    addMsg('bot', 'Đang tải kho câu hỏi…');
    loadPublic().then(function () {
      welcome();
      if (state.admin) adminLoad();
    });
  }

  window.__CBPMD__ = { search: search, norm: norm, version: VERSION };
  document.addEventListener('DOMContentLoaded', init);
})();
