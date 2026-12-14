/* =====================================================================
   api.js — Klien API GAS + lapisan data SWR (standar gas-scale-turbo2)
   Kontrak: POST text/plain JSON {action, token, data}
            -> {success, data, message, code?, ms, v, cached, tokenBaru?, sesudah?}
   - text/plain = simple request, tanpa preflight CORS yang ditolak GAS.
   - Token sesi di body, tidak pernah di URL; tokenBaru (sliding session)
     diperbarui diam-diam.
   - Retry otomatis (maks 2x) HANYA untuk aksi BACA dan SERVER_BUSY.
   - Baca pada tik yang sama digabung jadi satu "batch" (maks 10).
   - Cache SWR 30 detik di memori + 30 entri di sessionStorage per pengguna
     (F5 = 0 ms menunggu, ditandai basi lalu revalidasi di latar).
   - Prefetch (idle per peran + niat kursor/sentuhan) dan _sesudah
     (tulis + baca dalam 1 eksekusi GAS).
   ===================================================================== */
(function (global) {
  'use strict';
  var CFG = global.APP_CONFIG || {};
  var URL_GAS = String(CFG.GAS_URL || '').trim();
  var KUNCI_TOKEN = 'notulen_token';

  var BACA = {};
  ('boot boot.publik dashboard rapat.list rapat.detail tugas.list cari user.list ' +
   'pengaturan.list audit.list ai.list ai.katalog auth.me ' +
   'wa.pengaturan wa.antrean crm.list crm.interaksi blast.list')
    .split(/\s+/).forEach(function (a) { if (a) BACA[a] = 1; });

  function jeda(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  function hashData(d) {
    var s = JSON.stringify(d == null ? null : d), h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return h;
  }
  function galatJaringan(pesan) {
    return { success: false, code: 'JARINGAN', data: null, message: pesan };
  }

  var Api = {
    lastMs: 0,
    versiServer: '',
    urlSiap: function () {
      return /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec/.test(URL_GAS) ||
             (/^https?:\/\//.test(URL_GAS) && URL_GAS.indexOf('GANTI_') < 0 && URL_GAS.indexOf('PLACEHOLDER') < 0);
    },
    token: function () { try { return localStorage.getItem(KUNCI_TOKEN) || ''; } catch (e) { return ''; } },
    simpanToken: function (t) { try { t ? localStorage.setItem(KUNCI_TOKEN, t) : localStorage.removeItem(KUNCI_TOKEN); } catch (e) {} },
    saatTidakBerwenang: null,   // diisi app.js: akhiri sesi, kembali ke login

    /* Hangatkan container & cache L1 GAS lewat GET ?w=... (no-cors, maks 1x/4 mnt). */
    hangatkan: function (lingkup) {
      if (!Api.urlSiap()) return;
      lingkup = lingkup || 'app';
      try {
        var k = 'notulen_warm_' + lingkup, t = Number(sessionStorage.getItem(k) || 0);
        if (Date.now() - t < 240000) return;
        sessionStorage.setItem(k, String(Date.now()));
        fetch(URL_GAS + '?w=' + encodeURIComponent(lingkup), { mode: 'no-cors' }).catch(function () {});
      } catch (e) {}
    },

    /* Satu perjalanan jaringan (dengan retry aman untuk BACA & SERVER_BUSY).
       Selalu mengembalikan amplop, tidak melempar. */
    kirim: function (action, data, opsi, _coba) {
      opsi = opsi || {};
      var coba = _coba || 0;
      var payload = Object.assign({}, data || {});
      if (opsi.sesudah && opsi.sesudah.length) payload._sesudah = opsi.sesudah;
      var bolehUlang = !!BACA[action] || action === 'batch';
      var batasMs = opsi.batasMs || (action.indexOf('ai.') === 0 ? 90000 : 45000);
      var ctrl = global.AbortController ? new AbortController() : null;
      var batas = setTimeout(function () { if (ctrl) ctrl.abort(); }, batasMs);
      return fetch(URL_GAS, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: action, token: Api.token(), data: payload }),
        redirect: 'follow',
        signal: ctrl ? ctrl.signal : undefined
      }).then(function (r) {
        clearTimeout(batas);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.text();
      }).then(function (t) {
        var res;
        try { res = JSON.parse(t); }
        catch (e) { return galatJaringan('Respons server bukan JSON. Periksa URL /exec dan akses Web App ("Anyone").'); }
        if (res && res.ms != null) Api.lastMs = res.ms;
        if (res && res.v) Api.versiServer = res.v;
        if (res && res.tokenBaru) Api.simpanToken(res.tokenBaru);
        if (res && !res.success && res.code === 'SERVER_BUSY' && coba < 2) {
          return jeda(700 * (coba + 1)).then(function () { return Api.kirim(action, data, opsi, coba + 1); });
        }
        if (res && res.code === 'UNAUTHORIZED' && action !== 'auth.login' && Api.saatTidakBerwenang) {
          Api.saatTidakBerwenang(res.message);
        }
        if (res && res.success && opsi.sesudah && opsi.sesudah.length) {
          Data.setelahTulis(opsi.sesudah, res.sesudah);
        }
        return res;
      }).catch(function (err) {
        clearTimeout(batas);
        if (bolehUlang && coba < 2) {
          return jeda(600 * (coba + 1)).then(function () { return Api.kirim(action, data, opsi, coba + 1); });
        }
        return galatJaringan(err && err.name === 'AbortError'
          ? 'Server tidak merespons dalam batas waktu. Coba lagi.'
          : 'Tidak dapat terhubung ke server. Periksa jaringan Anda.');
      });
    },

    /* Panggilan umum: baca digabung per tik, tulis langsung. */
    call: function (action, data, opsi) {
      opsi = opsi || {};
      if (BACA[action] && !opsi.langsung && !opsi.sesudah) return Data.antre(action, data || {});
      return Api.kirim(action, data || {}, opsi);
    }
  };

  /* ---------------- lapisan data SWR + prefetch + sessionStorage ---------------- */
  var simpanTimer = null;
  var Data = {
    c: {}, terbang: {}, dipakai: {}, antrean: null, SEGAR_MS: 30000, epoch: 0, uid: '',
    saatSegarBerubah: null,   // diisi app.js (render ulang diam-diam)

    hashData: hashData,
    kunci: function (a, p) { return a + '|' + JSON.stringify(p || {}); },
    mulaiLayar: function () { Data.dipakai = {}; },
    setUid: function (uid) { Data.uid = String(uid || ''); },

    /* Baca ter-cache. Mengembalikan Promise<amplop>.
       - Ada cache segar  -> seketika, 0 panggilan.
       - Ada cache basi   -> seketika + segarkan di latar (0 ditunggu).
       - Belum ada / pasca-tulis -> satu perjalanan (digabung batch bila setik). */
    ambil: function (a, p, o) {
      o = o || {}; p = p || {};
      var k = Data.kunci(a, p), e = Data.c[k], segar = o.ttl == null ? Data.SEGAR_MS : o.ttl;
      Data.dipakai[k] = 1;
      if (e && !o.paksa && !e.tulis) {
        if (e.basi || Date.now() - e.t > segar) Data.jaringan(a, p, k, true);
        return Promise.resolve(e.r);
      }
      return Data.jaringan(a, p, k, false);
    },

    jaringan: function (a, p, k, latar) {
      if (Data.terbang[k]) return Data.terbang[k];
      var ep = Data.epoch;
      var pr = Data.antre(a, p).then(function (r) {
        delete Data.terbang[k];
        if (r && r.success) {
          if (ep !== Data.epoch && latar) return r; // hasil latar dari sebelum tulis: buang
          var lama = Data.c[k], h = hashData(r.data);
          Data.c[k] = { r: r, t: Date.now(), h: h, basi: false, tulis: false };
          Data.simpanSesi();
          if (latar && lama && lama.h !== h && Data.dipakai[k] && Data.saatSegarBerubah) {
            Data.saatSegarBerubah(k);
          }
        }
        return r;
      });
      Data.terbang[k] = pr;
      return pr;
    },

    /* Penggabung tik: semua baca pada tik yang sama -> 1 batch (maks 10). */
    antre: function (a, p) {
      return new Promise(function (ok) {
        if (!Data.antrean) { Data.antrean = []; setTimeout(Data.kirimAntrean, 0); }
        Data.antrean.push({ a: a, p: p, ok: ok });
      });
    },
    kirimAntrean: function () {
      var q = Data.antrean; Data.antrean = null;
      while (q && q.length) {
        var paket = q.splice(0, 10);
        if (paket.length === 1) {
          (function (j) { Api.kirim(j.a, j.p).then(j.ok); })(paket[0]);
          continue;
        }
        (function (paket) {
          var items = paket.map(function (j, i) { return { id: 'i' + i, action: j.a, data: j.p }; });
          Api.kirim('batch', { items: items }).then(function (res) {
            var hasil = (res && res.data && res.data.results) || {};
            paket.forEach(function (j, i) {
              var r = hasil['i' + i];
              if (r && r.tokenBaru) Api.simpanToken(r.tokenBaru);
              j.ok(r && typeof r.success === 'boolean' ? r
                : (res && res.success === false ? res
                   : { success: false, code: 'JARINGAN', data: null, message: 'Hasil batch tidak lengkap dari server.' }));
            });
          });
        })(paket);
      }
    },

    /* Setelah tulis: buang entri yang mungkin basi (awalan aksi). */
    lupakan: function () {
      Data.epoch++;
      var awalan = Array.prototype.slice.call(arguments);
      Object.keys(Data.c).forEach(function (k) {
        if (!awalan.length || awalan.some(function (a) { return k.indexOf(a) === 0; })) delete Data.c[k];
      });
      Data.simpanSesi();
    },
    /* Setelah tulis dengan _sesudah: tandai cache lama wajib segar, lalu langsung isi hasil _sesudah. */
    setelahTulis: function (minta, hasil) {
      Data.epoch++;
      Object.keys(Data.c).forEach(function (k) { Data.c[k].basi = true; Data.c[k].tulis = true; });
      (hasil || []).forEach(function (r, i) {
        var q = minta && minta[i];
        if (r && r.success && q) {
          var aksi = Array.isArray(q) ? q[0] : q.action;
          var p = Array.isArray(q) ? (q[1] || {}) : (q.data || {});
          Data.isi(aksi, p, r);
        }
      });
      Data.simpanSesi();
    },
    isi: function (a, p, r) {
      Data.c[Data.kunci(a, p)] = { r: r, t: Date.now(), h: hashData(r && r.data), basi: false, tulis: false };
      Data.simpanSesi();
    },

    /* Prefetch: ambil lebih dulu saat idle (bawaan) atau segera (niat kursor/sentuhan). */
    prefetch: function (daftar, segera) {
      if (!Array.isArray(daftar) || !daftar.length || !Api.token()) return;
      var jalan = function () {
        if (!Api.token()) return;
        daftar.forEach(function (x) {
          var a = x[0], p = x[1] || {}, k = Data.kunci(a, p), e = Data.c[k];
          if (Data.terbang[k]) return;
          if (e && !e.basi && !e.tulis && (Date.now() - e.t < Data.SEGAR_MS)) return;
          Data.jaringan(a, p, k, true);
        });
      };
      if (segera) jalan();
      else if (global.requestIdleCallback) global.requestIdleCallback(jalan, { timeout: 2500 });
      else setTimeout(jalan, 900);
    },

    /* Simpan 30 entri SWR terbaru di sessionStorage per pengguna (hilang saat tab ditutup/logout). */
    simpanSesi: function () {
      if (!Data.uid) return;
      clearTimeout(simpanTimer);
      simpanTimer = setTimeout(function () {
        try {
          var o = {};
          Object.keys(Data.c)
            .filter(function (k) { return !Data.c[k].tulis; })
            .sort(function (a, b) { return Data.c[b].t - Data.c[a].t; })
            .slice(0, 30)
            .forEach(function (k) { o[k] = Data.c[k]; });
          sessionStorage.setItem('notulen_swr_' + Data.uid, JSON.stringify(o));
        } catch (e) {}
      }, 1200);
    },
    pulihkanSesi: function (uid) {
      Data.uid = String(uid || Data.uid || '');
      if (!Data.uid) return;
      try {
        var o = JSON.parse(sessionStorage.getItem('notulen_swr_' + Data.uid) || '{}');
        Object.keys(o).forEach(function (k) {
          if (o[k] && o[k].r) { o[k].basi = true; o[k].tulis = false; Data.c[k] = o[k]; }
        });
      } catch (e) {}
    },
    hapusSemua: function () {
      clearTimeout(simpanTimer);
      var uidLama = Data.uid;
      Data.c = {}; Data.terbang = {}; Data.dipakai = {}; Data.epoch++; Data.uid = '';
      try { if (uidLama) sessionStorage.removeItem('notulen_swr_' + uidLama); } catch (e) {}
    }
  };

  global.Api = Api;
  global.Data = Data;
})(window);
