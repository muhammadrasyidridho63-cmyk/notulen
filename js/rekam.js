/* =====================================================================
   rekam.js — Mesin perekaman sungguhan
   - Transkrip langsung: Web Speech API, SATU bahasa aktif (id-ID/en-US)
     diganti manual. Tanpa diarisasi: pembicara dari chip yang ditekan
     notulis. Di Chrome pengenalan suara pada umumnya diproses layanan
     server browser dan butuh internet — dinyatakan jujur di UI.
   - Audio lokal: MediaRecorder per potongan ke IndexedDB (tiap potongan
     berkas utuh yang bisa diputar), penanda waktu + pembicara.
     TIDAK ada transkripsi cloud audio di v1 ini; transkrip diisi manual
     setelah didengar.
   - Segmen: lokal dulu (IndexedDB, ID_Klien UUID), lalu batch debounce
     ke server. Retry aman: server mengabaikan ID_Klien yang sudah ada,
     jadi jaringan putus tidak membuat baris dobel.
   - Pengenalan yang berhenti sendiri dideteksi, dimulai ulang dengan
     jeda bertingkat, dan bila tetap gagal diberi peringatan besar.
     Rapat tidak boleh terlihat merekam padahal tidak.
   ===================================================================== */
(function (global) {
  'use strict';
  var JEDA_ULANG = [500, 1000, 2000, 5000, 10000];
  var POTONGAN_MS = 30000;      // satu potongan audio ±30 detik (Audio_Lokal)
  var POTONGAN_AI_MS = 20000;   // potongan lebih singkat ±20 detik untuk pisah suara AI
  var BATCH_DEBOUNCE_MS = 3000; // segmen dikirim per kelompok
  var BATCH_MAKS_SEGMEN = 5;    // atau lebih cepat bila sudah sebanyak ini
  var BATCH_UKURAN = 50;

  function Pengenalan() { return global.SpeechRecognition || global.webkitSpeechRecognition || null; }
  function blobKeBase64(blob) {
    return new Promise(function (ok, gagal) {
      var fr = new FileReader();
      fr.onload = function () {
        var s = String(fr.result || '');
        var idx = s.indexOf(',');
        ok(idx >= 0 ? s.slice(idx + 1) : s);
      };
      fr.onerror = function () { gagal(fr.error || new Error('Gagal membaca audio.')); };
      fr.readAsDataURL(blob);
    });
  }

  var Rekam = {
    kemampuan: function () {
      return {
        aman: !!global.isSecureContext,
        speech: !!Pengenalan(),
        mediaRecorder: typeof global.MediaRecorder !== 'undefined' &&
          !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia),
        indexedDb: !!global.indexedDB,
        online: navigator.onLine
      };
    },

    buat: function (o) {
      var sesi = o.sesi;
      var M = {
        sesi: sesi,
        segmen: o.segmen || [],
        status: sesi.statusLokal === 'Selesai' ? 'selesai' : (sesi.pernahMulai ? 'jeda' : 'siap'),
        interim: '',
        peringatan: '',
        mesinMati: false,
        mengirim: false,
        memprosesAudio: 0,
        sedangBatchAi: false,
        terakhirSinkron: '',
        _dasar: Number(sesi.detik) || 0,
        _mulaiPada: 0,
        _sr: null, _dimintaBerhenti: false, _ulang: 0, _timerUlang: null,
        _interimPembicara: null, _interimWaktu: null,
        _stream: null, _rec: null, _potonganTimer: null, _potonganMulai: null,
        _debounce: null, _hancur: false, _pastikanP: null, _janjiAudio: []
      };
      function berubah() { if (o.saatBerubah) o.saatBerubah(M); }
      function simpanSesi() {
        sesi.detik = M.detik();
        return Lokal.simpanSesi(sesi).catch(function () {});
      }
      M.simpanSesi = simpanSesi;
      M.detik = function () {
        return M._dasar + (M.status === 'merekam' && M._mulaiPada
          ? Math.floor((Date.now() - M._mulaiPada) / 1000) : 0);
      };
      M.menunggu = function () { return M.segmen.filter(function (s) { return !s.tersinkron; }).length; };
      M.pembicaraAktif = function () { return sesi.pembicara[sesi.aktif] || sesi.pembicara[0] || 'Pembicara 1'; };

      /* ---------- segmen ---------- */
      function tambahSegmen(teks, sumber, waktu, pembicara, bahasa, ekstra) {
        teks = String(teks || '').trim();
        if (!teks) return null;
        var seg = {
          ID_Klien: Lokal.uuid(), RapatKlien: sesi.ID_Klien,
          Waktu_Detik: Math.max(0, Math.round(waktu == null ? M.detik() : waktu)),
          Pembicara: pembicara || M.pembicaraAktif(),
          Teks_Transkrip: teks, Bahasa: bahasa || sesi.bahasa,
          Sumber: sumber, tersinkron: false, TranskripID: '',
          audioId: (ekstra && ekstra.audioId) || '',
          dibuatLokal: new Date().toISOString()
        };
        M.segmen.push(seg);
        M.segmen.sort(function (a, b) { return a.Waktu_Detik - b.Waktu_Detik || String(a.dibuatLokal).localeCompare(String(b.dibuatLokal)); });
        Lokal.simpanSegmen(seg).catch(function () {
          M.peringatan = 'Segmen gagal ditulis ke penyimpanan lokal. Periksa ruang penyimpanan browser.';
          berubah();
        });
        jadwalkanKirim();
        berubah();
        return seg;
      }
      M.tambahManual = function (teks, waktu, pembicara) { return tambahSegmen(teks, 'Manual', waktu, pembicara); };

      function jadwalkanKirim() {
        if (M.menunggu() >= BATCH_MAKS_SEGMEN) { M.kirimAntrean(); return; }
        clearTimeout(M._debounce);
        M._debounce = setTimeout(function () { M.kirimAntrean(); }, BATCH_DEBOUNCE_MS);
      }
      M.jadwalkanKirim = jadwalkanKirim;

      /* Rapat lokal yang belum ada di server dibuat dulu (idempoten
         per ID_Klien); status Berlangsung yang tertunda diteruskan. */
      function pastikanServer() {
        if (M._pastikanP) return M._pastikanP;
        var p;
        if (!sesi.RapatID) {
          var d = Object.assign({}, sesi.rapat, {
            Status_Rapat: sesi.statusLokal === 'Selesai' ? 'Selesai' : (sesi.pernahMulai ? 'Berlangsung' : 'Draft')
          });
          p = Api.call('rapat.buat', d).then(function (r) {
            if (!r.success) return r;
            sesi.RapatID = r.data.rapat.RapatID;
            sesi.rapat = Object.assign({}, sesi.rapat, r.data.rapat);
            sesi.perluMulai = false;
            if (d.Status_Rapat === 'Selesai') sesi.selesaiDiServer = true;
            return simpanSesi().then(function () { return r; });
          });
        } else if (sesi.perluMulai) {
          p = Api.call('rapat.mulai', { RapatID: sesi.RapatID }).then(function (r) {
            if (r.code !== 'JARINGAN') { sesi.perluMulai = false; simpanSesi(); }
            return r.code === 'JARINGAN' ? r : { success: true };
          });
        } else {
          return Promise.resolve({ success: true });
        }
        M._pastikanP = p.then(function (r) { M._pastikanP = null; return r; },
          function (e) { M._pastikanP = null; throw e; });
        return M._pastikanP;
      }
      M.pastikanServer = pastikanServer;

      M.kirimAntrean = function () {
        clearTimeout(M._debounce);
        if (M.mengirim || M._hancur) return Promise.resolve(false);
        if (!navigator.onLine) { berubah(); return Promise.resolve(false); }
        var antre = M.segmen.filter(function (s) { return !s.tersinkron; });
        if (!antre.length && sesi.RapatID && !sesi.perluMulai) return Promise.resolve(true);
        M.mengirim = true; berubah();
        return pastikanServer().then(function (r0) {
          if (!r0.success) throw r0;
          var rantai = Promise.resolve();
          for (var i = 0; i < antre.length; i += BATCH_UKURAN) {
            (function (paket) {
              rantai = rantai.then(function () {
                return Api.call('transkrip.kirimBatch', {
                  RapatID: sesi.RapatID,
                  segmen: paket.map(function (s) {
                    return { ID_Klien: s.ID_Klien, Waktu_Detik: s.Waktu_Detik, Pembicara: s.Pembicara,
                             Teks_Transkrip: s.Teks_Transkrip, Bahasa: s.Bahasa, Sumber: s.Sumber };
                  })
                }).then(function (r) {
                  if (!r.success) throw r;
                  var diterima = (r.data && r.data.diterima) || paket.map(function (s) { return s.ID_Klien; });
                  var server = {};
                  ((r.data && r.data.segmen) || []).forEach(function (x) { server[x.ID_Klien] = x; });
                  paket.forEach(function (s) {
                    if (diterima.indexOf(s.ID_Klien) >= 0 || server[s.ID_Klien]) {
                      s.tersinkron = true;
                      if (server[s.ID_Klien]) s.TranskripID = server[s.ID_Klien].TranskripID || s.TranskripID;
                    }
                  });
                  return Lokal.simpanBanyakSegmen(paket);
                });
              });
            })(antre.slice(i, i + BATCH_UKURAN));
          }
          return rantai;
        }).then(function () {
          M.mengirim = false;
          M.terakhirSinkron = new Date().toISOString();
          if (/menunggu jaringan|gagal dikirim/.test(M.peringatan)) M.peringatan = '';
          berubah();
          if (!M._hancur && navigator.onLine && M.menunggu() > 0) return M.kirimAntrean();
          return true;
        }).catch(function (r) {
          M.mengirim = false;
          M.peringatan = (r && r.code === 'JARINGAN')
            ? M.menunggu() + ' segmen menunggu jaringan. Segmen aman di perangkat ini dan dikirim ulang otomatis.'
            : 'Segmen gagal dikirim: ' + ((r && r.message) || 'kesalahan server') + ' Segmen tetap aman di perangkat ini.';
          berubah();
          return false;
        });
      };

      /* ---------- Web Speech ---------- */
      function mulaiPengenalan() {
        var SR = Pengenalan();
        if (!SR) {
          M.mesinMati = true;
          M.peringatan = 'Browser ini tidak menyediakan pengenalan suara. Catatan manual tetap bisa dipakai.';
          berubah(); return;
        }
        hentikanPengenalan(true);
        var sr = new SR();
        M._sr = sr; M._dimintaBerhenti = false;
        sr.lang = sesi.bahasa;
        sr.continuous = true;
        sr.interimResults = true;
        sr.onresult = function (e) {
          M._ulang = 0; M.mesinMati = false;
          var interim = '';
          for (var i = e.resultIndex; i < e.results.length; i++) {
            var hasil = e.results[i], teks = hasil[0] ? hasil[0].transcript : '';
            if (hasil.isFinal) {
              tambahSegmen(teks, 'Live',
                M._interimWaktu == null ? M.detik() : M._interimWaktu,
                M._interimPembicara || M.pembicaraAktif(), sesi.bahasa);
              M._interimPembicara = null; M._interimWaktu = null;
            } else {
              if (M._interimPembicara == null) {
                M._interimPembicara = M.pembicaraAktif();   // chip saat segmen DIMULAI
                M._interimWaktu = M.detik();
              }
              interim += teks;
            }
          }
          M.interim = interim.trim();
          berubah();
        };
        sr.onerror = function (e) {
          var jenis = e && e.error;
          if (jenis === 'not-allowed' || jenis === 'service-not-allowed') {
            M.mesinMati = true;
            M.peringatan = 'Izin mikrofon ditolak browser. Izinkan mikrofon untuk situs ini pada pengaturan browser, lalu tekan Lanjutkan pengenalan.';
          } else if (jenis === 'network') {
            M.peringatan = 'Layanan pengenalan suara browser tidak terjangkau (jaringan). Transkrip langsung butuh internet; catatan manual tetap bisa.';
          } else if (jenis === 'audio-capture') {
            M.mesinMati = true;
            M.peringatan = 'Mikrofon tidak ditemukan atau sedang dipakai aplikasi lain.';
          }
          berubah();
        };
        sr.onend = function () {
          if (M._sr !== sr) return;
          M._sr = null; M.interim = '';
          if (M._dimintaBerhenti || M.status !== 'merekam' || M._hancur) { berubah(); return; }
          /* Berhenti sendiri (hening lama/gangguan): mulai ulang bertingkat. */
          if (M._ulang >= JEDA_ULANG.length) {
            M.mesinMati = true;
            M.peringatan = 'Pengenalan suara berhenti dan tidak bisa dimulai ulang otomatis. Ucapan saat ini TIDAK tertranskrip — tekan Lanjutkan pengenalan atau catat manual.';
            berubah(); return;
          }
          var jeda = JEDA_ULANG[M._ulang++];
          M.peringatan = 'Pengenalan suara berhenti sendiri, mencoba memulai lagi…';
          berubah();
          M._timerUlang = setTimeout(function () {
            if (M.status === 'merekam' && !M._hancur) mulaiPengenalan();
          }, jeda);
        };
        try { sr.start(); M.mesinMati = false; }
        catch (err) {
          M.mesinMati = true;
          M.peringatan = 'Pengenalan suara gagal dimulai: ' + (err.message || err);
        }
        berubah();
      }
      function hentikanPengenalan(diam) {
        clearTimeout(M._timerUlang);
        if (M._sr) {
          M._dimintaBerhenti = true;
          var sr = M._sr; M._sr = null;
          try { sr.stop(); } catch (e) {}
        }
        M.interim = '';
        if (!diam) berubah();
      }
      M.lanjutkanPengenalan = function () {
        M._ulang = 0; M.peringatan = ''; M.mesinMati = false;
        if (M.status === 'merekam') mulaiPengenalan();
      };

      /* ---------- transkrip & pisah suara AI per potongan ---------- */
      function bersihkanSegmenAudio(audioId) {
        var lama = M.segmen.filter(function (s) { return s.audioId === audioId; });
        if (!lama.length) return Promise.resolve();
        M.segmen = M.segmen.filter(function (s) { return s.audioId !== audioId; });
        var hapus = lama.map(function (s) {
          var p = Lokal.hapusSegmen(s.ID_Klien).catch(function () {});
          if (s.tersinkron && sesi.RapatID) {
            return p.then(function () {
              return Api.call('transkrip.hapus', {
                RapatID: sesi.RapatID,
                TranskripID: s.TranskripID || undefined,
                ID_Klien: s.ID_Klien
              }).catch(function () {});
            });
          }
          return p;
        });
        return Promise.all(hapus).then(function () { berubah(); });
      }
      M.transkripPotongan = function (a) {
        if (!a || !a.blob || !a.blob.size) return Promise.resolve({ ok: false, pesan: 'Audio kosong.' });
        if (a.statusAi === 'memproses') return Promise.resolve({ ok: false, pesan: 'Potongan sedang diproses.' });
        if (!navigator.onLine) {
          a.statusAi = 'gagal'; a.galatAi = 'Offline — tunggu jaringan untuk memproses AI.';
          return Lokal.simpanAudio(a).catch(function () {}).then(function () {
            if (o.saatAudio) o.saatAudio(M);
            return { ok: false, pesan: a.galatAi };
          });
        }
        var prosesUlang = a.statusAi === 'selesai';
        a.statusAi = 'memproses'; a.galatAi = '';
        M.memprosesAudio++;
        berubah();
        if (o.saatAudio) o.saatAudio(M);
        var konteks = M.segmen.filter(function (s) { return !prosesUlang || s.audioId !== a.id; })
          .slice(-2).map(function (s) { return s.Pembicara + ': ' + s.Teks_Transkrip; }).join('\n');
        var janji = Promise.all([pastikanServer(), blobKeBase64(a.blob)]).then(function (pair) {
          var r0 = pair[0], b64 = pair[1];
          if (r0 && r0.success === false) return r0;
          return Api.call('ai.transkripAudio', {
            RapatID: sesi.RapatID || '',
            audioBase64: b64,
            mime: a.mime || 'audio/webm',
            bahasa: a.bahasa || sesi.bahasa,
            pembicara: sesi.pembicara,
            konteks: konteks
          });
        }).then(function (r) {
          if (!r || !r.success) {
            var msg = (r && r.message) || 'Transkrip AI gagal.';
            a.statusAi = 'gagal'; a.galatAi = msg;
            if (sesi.diarisasiAi) M.peringatan = msg;
            return Lokal.simpanAudio(a).catch(function () {}).then(function () {
              return { ok: false, pesan: msg };
            });
          }
          var segs = (r.data && r.data.segmen) || [];
          var pra = prosesUlang ? bersihkanSegmenAudio(a.id) : Promise.resolve();
          return pra.then(function () {
            var adaPembicaraBaru = false;
            segs.forEach(function (s) {
              var siapa = String(s.pembicara || '').trim() || M.pembicaraAktif();
              if (sesi.pembicara.indexOf(siapa) < 0) {
                sesi.pembicara.push(siapa);
                adaPembicaraBaru = true;
              }
              tambahSegmen(s.teks, 'Audio', (a.waktuDetik || 0) + (Number(s.detik) || 0), siapa, a.bahasa || sesi.bahasa, { audioId: a.id });
            });
            if (adaPembicaraBaru) simpanSesi();
            a.statusAi = 'selesai'; a.jumlahSegmenAi = segs.length; a.galatAi = '';
            if (sesi.diarisasiAi && /Transkrip & pisah suara AI gagal|Penyedia|Gemini|memerlukan penyedia/i.test(M.peringatan)) M.peringatan = '';
            return Lokal.simpanAudio(a).catch(function () {}).then(function () {
              return { ok: true, jumlah: segs.length };
            });
          });
        }).catch(function (err) {
          var msg = (err && err.message) || 'Gagal memproses audio.';
          a.statusAi = 'gagal'; a.galatAi = msg;
          return Lokal.simpanAudio(a).catch(function () {}).then(function () {
            return { ok: false, pesan: msg };
          });
        }).then(function (hasil) {
          M.memprosesAudio = Math.max(0, M.memprosesAudio - 1);
          var idx = M._janjiAudio.indexOf(janji);
          if (idx >= 0) M._janjiAudio.splice(idx, 1);
          berubah();
          if (o.saatAudio) o.saatAudio(M);
          return hasil;
        });
        M._janjiAudio.push(janji);
        return janji;
      };
      M.transkripSemua = function (daftar) {
        if (M.sedangBatchAi) return Promise.resolve({ ok: false, sibuk: true, pesan: 'Sedang memproses batch AI.' });
        var target = (daftar || []).filter(function (a) { return a.statusAi !== 'selesai' && a.statusAi !== 'memproses'; });
        if (!target.length) return Promise.resolve({ ok: true, diproses: 0, segmen: 0 });
        M.sedangBatchAi = true;
        berubah();
        if (o.saatAudio) o.saatAudio(M);
        var p = Promise.resolve(), ok = 0, tot = 0, pesanAkhir = '';
        target.forEach(function (a) {
          p = p.then(function () {
            if (M._hancur) return;
            return M.transkripPotongan(a).then(function (h) {
              if (h && h.ok) { ok++; tot += h.jumlah; }
              else if (h && h.pesan) pesanAkhir = h.pesan;
            });
          });
        });
        return p.then(function () {
          M.sedangBatchAi = false;
          berubah();
          if (o.saatAudio) o.saatAudio(M);
          return { ok: ok > 0, diproses: ok, segmen: tot, pesan: pesanAkhir };
        }, function (e) {
          M.sedangBatchAi = false;
          berubah();
          if (o.saatAudio) o.saatAudio(M);
          return { ok: false, diproses: ok, segmen: tot, pesan: (e && e.message) || 'Gagal.' };
        });
      };
      M.tungguAudioAi = function () {
        if (!M._janjiAudio.length) return Promise.resolve();
        return Promise.all(M._janjiAudio.slice()).then(function () {
          return M._janjiAudio.length ? M.tungguAudioAi() : undefined;
        });
      };

      /* ---------- audio lokal ---------- */
      function mulaiPotongan() {
        if (!M._stream || M.status !== 'merekam') return;
        var mime = '';
        ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].some(function (m) {
          if (global.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) { mime = m; return true; }
          return false;
        });
        var rec = mime ? new MediaRecorder(M._stream, { mimeType: mime }) : new MediaRecorder(M._stream);
        var potongan = [];
        M._rec = rec;
        M._potonganMulai = { waktu: M.detik(), pembicara: M.pembicaraAktif(), bahasa: sesi.bahasa };
        rec.ondataavailable = function (e) { if (e.data && e.data.size) potongan.push(e.data); };
        rec.onstop = function () {
          clearTimeout(M._potonganTimer);
          var mulai = M._potonganMulai || { waktu: M.detik(), pembicara: M.pembicaraAktif(), bahasa: sesi.bahasa };
          var blob = new Blob(potongan, { type: rec.mimeType || mime || 'audio/webm' });
          var recAudio = blob.size ? {
            id: Lokal.uuid(), RapatKlien: sesi.ID_Klien,
            waktuDetik: mulai.waktu, pembicara: mulai.pembicara, bahasa: mulai.bahasa,
            mime: blob.type, ukuran: blob.size, blob: blob,
            statusAi: '', galatAi: '',
            dibuatLokal: new Date().toISOString()
          } : null;
          var selesaiSimpan = recAudio
            ? Lokal.simpanAudio(recAudio).catch(function () {
                M.peringatan = 'Potongan audio gagal disimpan. Ruang penyimpanan browser mungkin penuh.';
              })
            : Promise.resolve();
          selesaiSimpan.then(function () {
            if (recAudio && sesi.diarisasiAi && !M._hancur) M.transkripPotongan(recAudio);
            if (M._setelahPotongan) { var f = M._setelahPotongan; M._setelahPotongan = null; f(); }
            berubah();
            if (o.saatAudio) o.saatAudio(M);
          });
        };
        rec.start();
        M._potonganTimer = setTimeout(function () { M.tutupPotongan(true); }, sesi.diarisasiAi ? POTONGAN_AI_MS : POTONGAN_MS);
      }
      M.tutupPotongan = function (lanjutLagi) {
        return new Promise(function (ok) {
          if (!M._rec || M._rec.state === 'inactive') { ok(); return; }
          var rec = M._rec; M._rec = null;
          M._setelahPotongan = function () {
            if (lanjutLagi && M.status === 'merekam') mulaiPotongan();
            ok();
          };
          try { rec.stop(); } catch (e) { M._setelahPotongan = null; ok(); }
        });
      };
      function mulaiAudio() {
        if (M._stream) { mulaiPotongan(); return Promise.resolve(true); }
        return navigator.mediaDevices.getUserMedia({ audio: true }).then(function (s) {
          M._stream = s; mulaiPotongan(); return true;
        }).catch(function () {
          M.mesinMati = true;
          M.peringatan = 'Izin mikrofon ditolak atau mikrofon tidak tersedia. Izinkan mikrofon untuk situs ini pada pengaturan browser, lalu coba lagi.';
          berubah();
          return false;
        });
      }
      function lepasMic() {
        if (M._stream) { M._stream.getTracks().forEach(function (t) { t.stop(); }); M._stream = null; }
      }

      /* ---------- kontrol ---------- */
      M.mulai = function () {
        if (M.status === 'merekam') return Promise.resolve(true);
        M.status = 'merekam';
        M._mulaiPada = Date.now();
        M.peringatan = ''; M.mesinMati = false; M._ulang = 0;
        var pertama = !sesi.pernahMulai;
        sesi.pernahMulai = true;
        sesi.statusLokal = 'Berlangsung';
        simpanSesi(); berubah();
        var mesin = (sesi.mode === 'Audio_Lokal' || sesi.diarisasiAi) ? mulaiAudio()
          : Promise.resolve().then(function () { if (!sesi.manualSaja) mulaiPengenalan(); return true; });
        return mesin.then(function (okMesin) {
          if (pertama && sesi.RapatID && navigator.onLine) {
            return Api.call('rapat.mulai', { RapatID: sesi.RapatID }).then(function (r) {
              if (!r.success && r.code === 'JARINGAN') { sesi.perluMulai = true; simpanSesi(); }
              else if (!r.success) { M.peringatan = r.message || 'Server menolak memulai rapat.'; berubah(); }
              return okMesin;
            });
          }
          if (pertama && sesi.RapatID) { sesi.perluMulai = true; simpanSesi(); }
          return okMesin;
        });
      };
      M.jeda = function () {
        if (M.status !== 'merekam') return Promise.resolve();
        M._dasar = M.detik(); M._mulaiPada = 0; M.status = 'jeda';
        hentikanPengenalan(true);
        return M.tutupPotongan(false).then(function () {
          return simpanSesi();
        }).then(function () { berubah(); return M.kirimAntrean(); });
      };
      M.lanjut = function () { return M.mulai(); };
      M.selesai = function () {
        if (M.status === 'merekam') { M._dasar = M.detik(); M._mulaiPada = 0; }
        M.status = 'selesai';
        hentikanPengenalan(true);
        return M.tutupPotongan(false).then(function () {
          lepasMic();
          sesi.statusLokal = 'Selesai';
          return simpanSesi();
        }).then(function () {
          berubah();
          return M.tungguAudioAi();
        }).then(function () {
          return M.kirimAntrean();
        }).then(function (tersinkron) {
          if (!tersinkron || !sesi.RapatID) return { tersinkron: false };
          if (sesi.selesaiDiServer) return { tersinkron: true };
          return Api.call('rapat.selesai', { RapatID: sesi.RapatID }).then(function (r) {
            return { tersinkron: !!r.success, pesan: r.message || '' };
          });
        });
      };
      M.gantiBahasa = function (b) {
        if (b === sesi.bahasa) return;
        sesi.bahasa = b;
        M._interimPembicara = null; M._interimWaktu = null;
        simpanSesi();
        if (M.status === 'merekam' && sesi.mode !== 'Audio_Lokal' && !sesi.diarisasiAi && !sesi.manualSaja) {
          hentikanPengenalan(true);
          M._ulang = 0;
          setTimeout(function () { if (M.status === 'merekam' && !M._hancur) mulaiPengenalan(); }, 180);
        }
        berubah();
      };
      M.tandaiPembicara = function (i) {
        if (i < 0 || i >= sesi.pembicara.length) return;
        sesi.aktif = i;
        if (sesi.mode === 'Audio_Lokal') {
          sesi.penanda = sesi.penanda || [];
          sesi.penanda.push({ waktuDetik: M.detik(), pembicara: sesi.pembicara[i] });
        }
        simpanSesi(); berubah();
      };
      M.hancurkan = function () {
        M._hancur = true;
        clearTimeout(M._debounce); clearTimeout(M._timerUlang); clearTimeout(M._potonganTimer);
        hentikanPengenalan(true);
        if (M._rec && M._rec.state !== 'inactive') { try { M._rec.stop(); } catch (e) {} }
        lepasMic();
        if (M.status === 'merekam') { M._dasar = M.detik(); M._mulaiPada = 0; }
        simpanSesi();
      };
      return M;
    }
  };

  global.Rekam = Rekam;
})(window);
