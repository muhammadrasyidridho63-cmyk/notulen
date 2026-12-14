/* =====================================================================
   api.js — Klien API GAS + lapisan data SWR (pola gas-scale-turbo2)
   Kontrak: POST text/plain JSON {action, token, data}
            -> {success, data, message, code?, ms, v, cached}
   - text/plain = simple request, tanpa preflight CORS yang ditolak GAS.
   - Token sesi di body, tidak pernah di URL.
   - Baca pada tik yang sama digabung jadi satu "batch" (1 perjalanan).
   - Cache SWR 30 detik di memori: kembali ke menu yang pernah dibuka
     tampil seketika dengan 0 panggilan yang ditunggu; data basi
     disegarkan di latar. Setelah tulis, entri terkait dibuang supaya
     tidak ada data basi yang terlihat.
   - Tulis tidak pernah diulang otomatis saat jaringan putus (yang
     idempoten diulang oleh alurnya sendiri, mis. antrean segmen).
   Tidak ada simulator/demo di berkas ini.
   ===================================================================== */
(function (global) {
  'use strict';
  var CFG = global.APP_CONFIG || {};
  var URL_GAS = String(CFG.GAS_URL || '').trim();
  var KUNCI_TOKEN = 'notulen_token';

  var BACA = {};
  ('boot dashboard rapat.list rapat.detail tugas.list cari user.list ' +
   'pengaturan.list audit.list ai.list ai.katalog auth.me')
    .split(/\s+/).forEach(function (a) { BACA[a] = 1; });

  function galatJaringan(pesan) {
    return { success: false, code: 'JARINGAN', data: null, message: pesan };
  }

  var Api = {
    urlSiap: function () {
      return /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec/.test(URL_GAS) ||
             (/^https?:\/\//.test(URL_GAS) && URL_GAS.indexOf('GANTI_') < 0 && URL_GAS.indexOf('PLACEHOLDER') < 0);
    },
    token: function () { try { return localStorage.getItem(KUNCI_TOKEN) || ''; } catch (e) { return ''; } },
    simpanToken: function (t) { try { t ? localStorage.setItem(KUNCI_TOKEN, t) : localStorage.removeItem(KUNCI_TOKEN); } catch (e) {} },
    saatTidakBerwenang: null,   // diisi app.js: akhiri sesi, kembali ke login

    /* Satu perjalanan jaringan. Selalu mengembalikan amplop, tidak melempar. */
    kirim: function (action, data) {
      var ctrl = global.AbortController ? new AbortController() : null;
      var batas = setTimeout(function () { if (ctrl) ctrl.abort(); }, 90000);
      return fetch(URL_GAS, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: action, token: Api.token(), data: data || {} }),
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
        if (res && res.code === 'UNAUTHORIZED' && action !== 'auth.login' && Api.saatTidakBerwenang) {
          Api.saatTidakBerwenang(res.message);
        }
        return res;
      }).catch(function (err) {
        clearTimeout(batas);
        return galatJaringan(err && err.name === 'AbortError'
          ? 'Server tidak merespons dalam batas waktu. Coba lagi.'
          : 'Tidak dapat terhubung ke server. Periksa jaringan Anda.');
      });
    },

    /* Panggilan umum: baca digabung per tik, tulis langsung. */
    call: function (action, data, opsi) {
      opsi = opsi || {};
      if (BACA[action] && !opsi.langsung) return Data.antre(action, data || {});
      return Api.kirim(action, data || {});
    }
  };

  /* ---------------- lapisan data SWR ---------------- */
  var Data = {
    c: {}, terbang: {}, antrean: null, SEGAR_MS: 30000, epoch: 0,
    saatSegarBerubah: null,   // diisi app.js (render ulang diam-diam)

    kunci: function (a, p) { return a + '|' + JSON.stringify(p || {}); },

    /* Baca ter-cache. Mengembalikan Promise<amplop>.
       - Ada cache segar  -> seketika, 0 panggilan.
       - Ada cache basi   -> seketika + segarkan di latar (0 ditunggu).
       - Belum ada        -> satu perjalanan (digabung batch bila setik). */
    ambil: function (a, p, o) {
      o = o || {}; p = p || {};
      var k = Data.kunci(a, p), e = Data.c[k];
      if (e && !o.paksa) {
        if (Date.now() - e.t > Data.SEGAR_MS) Data.jaringan(a, p, k, true);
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
          var lama = Data.c[k];
          if (ep === Data.epoch || !latar) Data.c[k] = { r: r, t: Date.now() };
          if (latar && lama && JSON.stringify(lama.r.data) !== JSON.stringify(r.data) && Data.saatSegarBerubah) {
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
    },
    isi: function (a, p, r) { Data.c[Data.kunci(a, p)] = { r: r, t: Date.now() }; },
    hapusSemua: function () { Data.c = {}; Data.terbang = {}; Data.epoch++; }
  };

  global.Api = Api;
  global.Data = Data;
})(window);
