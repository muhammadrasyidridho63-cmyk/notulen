/* =====================================================================
   lokal.js — IndexedDB perangkat notulis
   Tiga gudang: sesi (draf rapat), segmen (transkrip + antrean sinkron),
   audio (potongan MediaRecorder). Data terikat UserID pemilik sesi.
   Penyimpanan browser BUKAN arsip aman: kuota berbeda per perangkat
   dan bisa dibersihkan sistem. UI menyatakan hal itu apa adanya.
   ===================================================================== */
(function (global) {
  'use strict';
  var dbP = null;

  function buka() {
    if (dbP) return dbP;
    dbP = new Promise(function (ok, gagal) {
      if (!global.indexedDB) { gagal(new Error('IndexedDB tidak tersedia di browser ini.')); return; }
      var req = indexedDB.open('notulen-rapat', 1);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains('sesi')) db.createObjectStore('sesi', { keyPath: 'ID_Klien' });
        if (!db.objectStoreNames.contains('segmen')) {
          var s = db.createObjectStore('segmen', { keyPath: 'ID_Klien' });
          s.createIndex('rapat', 'RapatKlien', { unique: false });
        }
        if (!db.objectStoreNames.contains('audio')) {
          var a = db.createObjectStore('audio', { keyPath: 'id' });
          a.createIndex('rapat', 'RapatKlien', { unique: false });
        }
      };
      req.onsuccess = function () { ok(req.result); };
      req.onerror = function () { gagal(req.error || new Error('IndexedDB gagal dibuka.')); };
    });
    return dbP;
  }

  function jalan(gudang, mode, fn) {
    return buka().then(function (db) {
      return new Promise(function (ok, gagal) {
        var tx = db.transaction(gudang, mode);
        var hasil;
        var req = fn(tx.objectStore(gudang));
        if (req) req.onsuccess = function () { hasil = req.result; };
        tx.oncomplete = function () { ok(hasil); };
        tx.onerror = function () { gagal(tx.error); };
        tx.onabort = function () { gagal(tx.error || new Error('Transaksi IndexedDB dibatalkan.')); };
      });
    });
  }
  function semua(gudang) { return jalan(gudang, 'readonly', function (s) { return s.getAll(); }); }
  function perRapat(gudang, rapatKlien) {
    return jalan(gudang, 'readonly', function (s) { return s.index('rapat').getAll(rapatKlien); });
  }

  var Lokal = {
    tersedia: function () { return !!global.indexedDB; },
    uuid: function () {
      if (global.crypto && crypto.randomUUID) return crypto.randomUUID();
      return 'k-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
    },

    simpanSesi: function (sesi) {
      sesi.diperbaruiLokal = new Date().toISOString();
      return jalan('sesi', 'readwrite', function (s) { return s.put(sesi); }).then(function () { return sesi; });
    },
    ambilSesi: function (idKlien) { return jalan('sesi', 'readonly', function (s) { return s.get(idKlien); }); },
    semuaSesi: function (userId) {
      return semua('sesi').then(function (r) {
        return (r || []).filter(function (x) { return !userId || x.UserID === userId; })
          .sort(function (a, b) { return String(b.diperbaruiLokal || '').localeCompare(String(a.diperbaruiLokal || '')); });
      });
    },
    hapusSesi: function (idKlien) {
      return Promise.all([
        jalan('sesi', 'readwrite', function (s) { return s.delete(idKlien); }),
        Lokal.segmenSesi(idKlien).then(function (r) {
          return jalan('segmen', 'readwrite', function (s) { r.forEach(function (x) { s.delete(x.ID_Klien); }); });
        }),
        Lokal.audioSesi(idKlien).then(function (r) {
          return jalan('audio', 'readwrite', function (s) { r.forEach(function (x) { s.delete(x.id); }); });
        })
      ]);
    },

    simpanSegmen: function (seg) { return jalan('segmen', 'readwrite', function (s) { return s.put(seg); }); },
    simpanBanyakSegmen: function (daftar) {
      return jalan('segmen', 'readwrite', function (s) { daftar.forEach(function (x) { s.put(x); }); });
    },
    segmenSesi: function (idKlien) {
      return perRapat('segmen', idKlien).then(function (r) {
        return (r || []).sort(function (a, b) {
          return (Number(a.Waktu_Detik) - Number(b.Waktu_Detik)) ||
                 String(a.dibuatLokal || '').localeCompare(String(b.dibuatLokal || ''));
        });
      });
    },
    hapusSegmen: function (idKlienSeg) { return jalan('segmen', 'readwrite', function (s) { return s.delete(idKlienSeg); }); },

    simpanAudio: function (p) { return jalan('audio', 'readwrite', function (s) { return s.put(p); }); },
    audioSesi: function (idKlien) {
      return perRapat('audio', idKlien).then(function (r) {
        return (r || []).sort(function (a, b) { return Number(a.waktuDetik) - Number(b.waktuDetik); });
      });
    },
    semuaAudio: function () { return semua('audio'); },
    hapusAudio: function (id) { return jalan('audio', 'readwrite', function (s) { return s.delete(id); }); },

    /* Perkiraan ruang perangkat (bila browser menyediakannya). */
    perkiraanRuang: function () {
      if (navigator.storage && navigator.storage.estimate) {
        return navigator.storage.estimate().then(function (e) {
          return { dipakai: e.usage || 0, kuota: e.quota || 0 };
        }).catch(function () { return null; });
      }
      return Promise.resolve(null);
    },

    /* Hapus seluruh data lokal pengguna ini (pilihan saat keluar). */
    bersihkanPengguna: function (userId) {
      return Lokal.semuaSesi(userId).then(function (r) {
        return r.reduce(function (p, s) {
          return p.then(function () { return Lokal.hapusSesi(s.ID_Klien); });
        }, Promise.resolve());
      });
    }
  };

  global.Lokal = Lokal;
})(window);
