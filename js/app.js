/* =====================================================================
   app.js — Notulen Rapat v1.1.0 (frontend statis vanilla, tanpa CDN)
   Arah resmi mockup yang disetujui: kop hijau tua bergaris emas,
   ikon produk nonresmi "N Titik Rekam" (bukan lambang PTUN/MA),
   register bernomor, dokumen dinas.
   Tampilan publik (kop/footer) dari action boot.publik; WhatsApp,
   CRM, dan blast khusus Admin. Nama aplikasi
   dan instansi diambil dari Pengaturan server, tidak dikarang di kode.
   Semua teks pengguna/AI diescape. Hak akses ditegakkan server;
   menyembunyikan menu di sini hanya kerapian, bukan keamanan.
   ===================================================================== */
(function () {
  'use strict';
  var VERSI = '1.4.1';
  var S = { me: null, pengaturan: {}, pengguna: [], versi: '', mesin: null,
            timer: null, kunciHandler: null, seq: 0, modeCari: 'kata',
            tabAdmin: 'pengguna', saring: {}, tinjau: null, admin: null,
            publikTerbang: null, drafAudio: {}, audioUrls: [] };
  /* Satu-satunya kunci tampilan publik (kontrak boot.publik). Cache
     localStorage hanya boleh berisi kunci ini — bukan rahasia, bukan
     saklar WA, bukan data pengguna. */
  var KUNCI_PUBLIK = ['NAMA_APLIKASI', 'NAMA_INSTANSI', 'TAGLINE_HEADER',
    'FOOTER_DESKRIPSI', 'FOOTER_ALAMAT', 'FOOTER_TELEPON', 'FOOTER_EMAIL',
    'FOOTER_TAUTAN_JSON', 'FOOTER_HAK_CIPTA', 'APP_URL', 'GOOGLE_CLIENT_ID'];
  var TAGLINE_BAWAAN = 'Transkrip langsung · draf AI ditinjau manusia · register notulen';
  var WARNA = ['#1b4332', '#2e7d52', '#7c5800', '#3f5a68', '#6b7280', '#5b4a68', '#74532a', '#2f5d62', '#63413a'];
  var BULAN = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
  var HARI = ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function benar(v) { return /^(true|1|ya|aktif)$/i.test(String(v == null ? '' : v).trim()); }
  function atur(k, bawaan) { var v = S.pengaturan[k]; return v == null || v === '' ? (bawaan || '') : String(v); }
  function namaApp() { return atur('NAMA_APLIKASI', 'Notulen Rapat'); }
  /* Tautan hanya http/https, divalidasi ulang di sini walau server sudah
     memvalidasi: javascript:/data: dan sejenisnya dibuang, bukan digambar. */
  function urlAman(v) {
    var s = String(v == null ? '' : v).trim();
    if (!/^https?:\/\//i.test(s)) return '';
    try {
      var u = new URL(s);
      return (u.protocol === 'http:' || u.protocol === 'https:') && u.hostname ? s : '';
    } catch (e) { return ''; }
  }
  function daftarTautan(v) {
    var a = v;
    if (typeof a === 'string') { try { a = JSON.parse(a || '[]'); } catch (e) { a = []; } }
    if (!Array.isArray(a)) return [];
    return a.map(function (t) {
      return { label: String((t && t.label) || '').trim(), url: urlAman(t && t.url) };
    }).filter(function (t) { return t.label && t.url; }).slice(0, 8);
  }
  function saringPublik(p) {
    var keluar = {};
    KUNCI_PUBLIK.forEach(function (k) {
      if (p && p[k] != null) keluar[k] = String(p[k]);
    });
    return keluar;
  }
  function simpanCachePublik() {
    try {
      localStorage.setItem('notulen_tampilan_publik',
        JSON.stringify({ pengaturan: saringPublik(S.pengaturan), versi: S.versi || '' }));
    } catch (e) {}
  }
  function muatCachePublik() {
    try {
      var d = JSON.parse(localStorage.getItem('notulen_tampilan_publik') || 'null');
      if (d && d.pengaturan) { S.pengaturan = saringPublik(d.pengaturan); S.versi = String(d.versi || ''); }
    } catch (e) {}
  }
  /* Field yang dikosongkan server harus ikut hilang, jadi kunci publik
     lama dihapus dulu sebelum respons dipasang. */
  function terapkanPublik(d) {
    d = d || {};
    KUNCI_PUBLIK.forEach(function (k) { delete S.pengaturan[k]; });
    Object.assign(S.pengaturan, saringPublik(d.pengaturan || {}));
    if (d.versi) S.versi = String(d.versi);
    document.title = namaApp();
    simpanCachePublik();
  }
  /* Boot publik di latar: login tampil seketika dengan cache/fallback,
     kop dan footer diperbarui di tempat saat server menjawab (isian
     formulir login tidak disentuh). Gagal jaringan = diam, login jalan. */
  function segarkanPublik() {
    if (S.publikTerbang || !Api.urlSiap()) return S.publikTerbang;
    S.publikTerbang = Api.call('boot.publik', {}).then(function (r) {
      S.publikTerbang = null;
      if (!r || !r.success || S.me) return;
      terapkanPublik(r.data || {});
      var k = $('header.kop'); if (k) k.outerHTML = kop();
      var f = $('footer.kaki-app'); if (f) f.outerHTML = kakiApp();
      if (typeof pasangTombolGoogle === 'function') pasangTombolGoogle();
    }).catch(function () { S.publikTerbang = null; });
    return S.publikTerbang;
  }
  function tanggalId(t) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(t || ''));
    return m ? Number(m[3]) + ' ' + BULAN[Number(m[2]) - 1] + ' ' + m[1] : (t || '—');
  }
  function hariId(t) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(t || ''));
    if (!m) return '—';
    var d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    return HARI[d.getUTCDay()] || '—';
  }
  function bacaMetaNotula(r) {
    var m = {};
    try { m = JSON.parse((r && r.Meta_Notula_JSON) || '{}') || {}; } catch (e) { m = {}; }
    return {
      dasar: String(m.dasar || ''),
      pukul: String(m.pukul || ''),
      tempat: String(m.tempat || ''),
      peserta: String(m.peserta || ''),
      pimpinanJabatan: String(m.pimpinanJabatan || atur('NOTULA_PIMPINAN_JABATAN', '')),
      pimpinanNama: String(m.pimpinanNama || atur('NOTULA_PIMPINAN_NAMA', '')),
      notulisNama: String(m.notulisNama || (r && r.Dibuat_Oleh ? namaUser(r.Dibuat_Oleh) : (S.me ? S.me.Nama_Lengkap : ''))),
      kotaTtd: String(m.kotaTtd || atur('NOTULA_KOTA', '')),
      tanggalTtd: String(m.tanggalTtd || (r && r.Tanggal) || '')
    };
  }
  function hariIni() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function jam(detik) {
    detik = Math.max(0, Math.floor(Number(detik) || 0));
    var j = Math.floor(detik / 3600), m = Math.floor(detik % 3600 / 60), d = detik % 60;
    return (j ? j + ':' + String(m).padStart(2, '0') : String(m).padStart(2, '0')) + ':' + String(d).padStart(2, '0');
  }
  function namaUser(id) {
    var u = S.pengguna.filter(function (x) { return x.UserID === id; })[0];
    return u ? u.Nama_Lengkap : (id || '');
  }
  function pilStatus(s) {
    var k = s === 'Selesai' ? 'hijau' : s === 'Berlangsung' ? 'merah' : s === 'Terhapus' ? 'abu' : '';
    return '<span class="pil ' + k + '">' + esc(s || 'Draft') + '</span>';
  }
  function pilTugas(t) {
    var lewat = t.Tenggat_Waktu && t.Tenggat_Waktu < hariIni() && t.Status_Tugas !== 'Selesai';
    return '<span class="pil ' + (t.Status_Tugas === 'Selesai' ? 'hijau' : lewat ? '' : 'biru') + '">' +
      esc(t.Status_Tugas || 'Belum Mulai') + (lewat ? ' · terlambat' : '') + '</span>';
  }
  function bolehRekam() { return S.me && (S.me.Role === 'Admin' || S.me.Role === 'Notulis'); }
  function pemilik(r) { return S.me && (S.me.Role === 'Admin' || r.Dibuat_Oleh === S.me.UserID); }
  function pergi(rute) { if (location.hash === '#' + rute) render(); else location.hash = rute; }

  var toastTimer = null;
  function toast(pesan) {
    var el = $('#toast'); el.textContent = pesan; el.classList.add('tampil');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.classList.remove('tampil'); }, 3800);
  }
  function tutupModal() { $('#modal').innerHTML = ''; }
  function bukaModal(html) {
    $('#modal').innerHTML = '<div class="kotak-modal" role="dialog" aria-modal="true"><div class="modal">' + html + '</div></div>';
    $('.kotak-modal').addEventListener('mousedown', function (e) { if (e.target === this) tutupModal(); });
    var f = $('.modal input, .modal textarea, .modal button'); if (f) f.focus();
    return $('.modal');
  }
  /* isiHtml sudah diescape pemanggil (komponen AI mengescape isinya). */
  function konfirmasi(isiHtml, o) {
    o = o || {};
    return new Promise(function (ok) {
      var m = bukaModal('<h2>' + esc(o.judul || 'Konfirmasi') + '</h2><div>' + isiHtml + '</div>' +
        '<div class="kaki-modal"><button class="tombol" data-batal>Batal</button>' +
        '<button class="tombol ' + (o.bahaya ? 'bahaya' : 'utama') + '" data-ok>' + esc(o.ok || 'Ya, lanjutkan') + '</button></div>');
      $('[data-batal]', m).onclick = function () { tutupModal(); ok(false); };
      $('[data-ok]', m).onclick = function () { tutupModal(); ok(true); };
    });
  }
  function sibuk(tombol, fn) {
    if (!tombol) return fn();
    var lama = tombol.innerHTML; tombol.disabled = true; tombol.textContent = 'Memproses…';
    return Promise.resolve().then(fn).finally(function () {
      if (document.body.contains(tombol)) { tombol.disabled = false; tombol.innerHTML = lama; }
    });
  }
  function galat(r, bawaan) { toast((r && r.message) || bawaan || 'Terjadi kesalahan.'); }

  /* ---------------- kerangka ---------------- */
  function kop() {
    return '<header class="kop"><div class="kop-in">' +
      /* Logo A "N Titik Rekam": emas transparan, hanya di atas hijau tua. */
      '<img class="kop-logo" src="./icons/logo-header.svg" alt="">' +
      '<div class="kop-teks"><div class="sistem">' + esc(atur('NAMA_INSTANSI', 'Sistem Pencatatan Rapat')) + '</div>' +
      '<div class="nama">' + esc(namaApp()) + '</div>' +
      '<div class="kepanjangan">' + esc(atur('TAGLINE_HEADER', TAGLINE_BAWAAN)) + '</div></div>' +
      (S.me ? '<div class="kop-kanan"><div class="kop-pengguna"><b>' + esc(S.me.Nama_Lengkap) + '</b>' +
        '<small>' + esc(S.me.Role) + ' · ' + esc(S.me.Username) + '</small></div></div>' : '') +
      '</div></header>';
  }
  /* Footer resmi dari Pengaturan. Field kosong disembunyikan total —
     kontak tidak pernah dikarang di kode. Alur normal (bukan fixed),
     jadi tidak menutup layar operasional maupun nav bawah HP. */
  function kakiApp() {
    var deskripsi = atur('FOOTER_DESKRIPSI').trim();
    var alamat = atur('FOOTER_ALAMAT').trim();
    var telepon = atur('FOOTER_TELEPON').trim();
    var email = atur('FOOTER_EMAIL').trim();
    var hakCipta = atur('FOOTER_HAK_CIPTA').trim();
    var tautan = daftarTautan(S.pengaturan.FOOTER_TAUTAN_JSON);
    var baris = function (v) { return esc(v).replace(/\n/g, '<br>'); };
    var telHref = telepon.replace(/[^\d+]/g, '');
    var kolom = [];
    if (deskripsi) {
      kolom.push('<div class="kaki-kolom kaki-merek"><b>' +
        esc(atur('NAMA_INSTANSI') || namaApp()) + '</b><p>' + baris(deskripsi) + '</p></div>');
    }
    if (alamat || telepon || email) {
      kolom.push('<div class="kaki-kolom"><h2>Hubungi Kami</h2>' +
        (alamat ? '<p>' + baris(alamat) + '</p>' : '') +
        (telepon ? '<p>Telepon: ' + (/\d/.test(telHref)
          ? '<a href="tel:' + esc(telHref) + '">' + esc(telepon) + '</a>' : esc(telepon)) + '</p>' : '') +
        (email ? '<p>Email: ' + (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
          ? '<a href="mailto:' + esc(email) + '">' + esc(email) + '</a>' : esc(email)) + '</p>' : '') +
        '</div>');
    }
    if (tautan.length) {
      kolom.push('<nav class="kaki-kolom" aria-label="Tautan penting"><h2>Tautan Penting</h2><ul>' +
        tautan.map(function (t) {
          return '<li><a href="' + esc(t.url) + '" target="_blank" rel="noopener noreferrer">' +
            esc(t.label) + '</a></li>';
        }).join('') + '</ul></nav>');
    }
    return '<footer class="kaki-app">' +
      (kolom.length ? '<div class="kaki-atas">' + kolom.join('') + '</div>' : '') +
      '<div class="kaki-bawah">' +
      (hakCipta ? '<span>' + esc(hakCipta) + '</span>' : '') +
      '<span>' + esc(namaApp()) + ' v' + VERSI + '</span>' +
      (S.versi ? '<span>Backend ' + esc(S.versi) + '</span>' : '') +
      '<span>Hasil AI selalu draf dan ditinjau manusia.</span></div></footer>';
  }
  function menu() {
    var m = [['dashboard', 'Papan Kendali', 'Kendali'], ['register', 'Register Notulen', 'Register'],
             ['tugas', 'Tugas Saya', 'Tugas'], ['cari', 'Cari & Tanya AI', 'Cari']];
    if (S.me && S.me.Role === 'Admin') m.push(['admin', 'Tata Kelola', 'Admin']);
    m.push(['akun', 'Akun', 'Akun']);
    return m;
  }
  function kerangka(isi, aktif) {
    var nav = S.me ? '<div class="batang-nav"><div class="nav-in"><nav class="nav" aria-label="Utama">' +
      menu().map(function (x) {
        return '<button data-nav="' + x[0] + '" class="' + (aktif === x[0] ? 'aktif' : '') + '">' + esc(x[1]) + '</button>';
      }).join('') + '</nav>' +
      (bolehRekam() ? '<div class="nav-kanan"><button class="tombol gelap kecil" data-nav="baru">+ Rapat Baru</button></div>' : '') +
      '</div></div>' : '';
    var bawah = S.me ? '<nav class="nav-bawah" aria-label="Utama seluler">' +
      menu().map(function (x) {
        return '<button data-nav="' + x[0] + '" class="' + (aktif === x[0] ? 'aktif' : '') + '">' + esc(x[2]) + '</button>';
      }).join('') + '</nav>' : '';
    $('#app').innerHTML = kop() + nav + '<main class="isi">' + isi + kakiApp() + '</main>' + bawah;
    $$('[data-nav]').forEach(function (b) { b.onclick = function () { pergi(b.dataset.nav); }; });
  }
  function kepala(remah, judul, sub, kanan) {
    return '<div class="kepala"><div class="tumbuh"><div class="remah">' + esc(remah) + '</div>' +
      '<h1>' + esc(judul) + '</h1>' + (sub ? '<p class="sub">' + esc(sub) + '</p>' : '') + '</div>' +
      (kanan || '') + '</div>';
  }
  /* Skeleton hanya bila menunggu >90 ms; cache tampil tanpa kedip. */
  function tunggu(promise, aktif) {
    var selesai = false, seq = S.seq;
    var t = setTimeout(function () {
      if (!selesai && seq === S.seq) kerangka('<div class="bungkus"><div class="memuat">Memuat data…</div></div>', aktif);
    }, 90);
    return Promise.resolve(promise).finally(function () { selesai = true; clearTimeout(t); });
  }
  function masih(seq) { return seq === S.seq; }

  /* ---------------- konfigurasi & login ---------------- */
  function layarKonfigurasi() {
    kerangka('<div class="konfig"><div class="kartu"><div class="kepala-kartu"><h2>Backend belum dikonfigurasi</h2></div>' +
      '<div class="badan tumpuk"><p>Alamat Web App Google Apps Script belum diisi, sehingga aplikasi ' +
      'tidak dapat login atau memuat data. Aplikasi ini tidak memiliki mode demo dan tidak menerima kata sandi apa pun.</p>' +
      '<p>Isi <span class="kode">GAS_URL</span> pada berkas <span class="kode">js/config.js</span> dengan URL ' +
      '<span class="kode">/exec</span> hasil deploy backend, lalu muat ulang halaman ini.</p></div></div></div>', '');
  }
  function layarLogin(pesan) {
    kerangka('<div class="login-isi"><div class="login-panel">' +
      '<section class="login-info"><div class="remah">Pencatatan Rapat</div>' +
      '<h1>Notulen rapi, tanpa mengetik dari nol.</h1>' +
      '<p class="janji">Rekam langsung dari mikrofon notulis — tanpa bot yang masuk ke panggilan rapat. ' +
      'AI menyusun draf ringkasan, keputusan, dan tindak lanjut; manusia yang memutuskan isinya.</p>' +
      '<div class="tata-cara">' +
      '<div><span class="no">01</span><p><b>Buka sesi dan konfirmasi izin</b><span>Judul, hak akses, pembicara, dan cara pencatatan ditetapkan sebelum rapat dimulai.</span></p></div>' +
      '<div><span class="no">02</span><p><b>Tandai atau pisah pembicara</b><span>Pakai chip pembicara manual atau mode AI Gemini untuk memisahkan suara per potongan.</span></p></div>' +
      '<div><span class="no">03</span><p><b>Tinjau sebelum disimpan</b><span>Penanggung jawab atau tenggat yang tidak disebut jelas dibiarkan kosong, bukan dikarang.</span></p></div></div>' +
      '<p class="kaki">Transkrip langsung di Chrome pada umumnya diproses layanan pengenalan suara browser dan butuh internet. ' +
      'Data rapat hanya terlihat oleh yang berhak, ditegakkan di server.</p></section>' +
      '<section class="login-form-bungkus"><form class="login-form" id="form-login">' +
      '<h2>Akses Pengguna Terdaftar</h2><p class="sub">Masuk dengan akun yang diberikan admin.</p>' +
      (pesan ? '<div class="galat" id="login-galat">' + esc(pesan) + '</div>' : '<div id="login-galat"></div>') +
      '<label class="lap" for="l-user">Nama pengguna</label>' +
      '<input class="isian" id="l-user" autocomplete="username" required>' +
      '<label class="lap" for="l-sandi">Kata sandi</label>' +
      '<input class="isian" id="l-sandi" type="password" autocomplete="current-password" required>' +
      '<button class="tombol gelap jarak" id="l-masuk" style="width:100%">Masuk</button>' +
      '<div id="g-signin-bungkus" hidden style="margin-top:14px">' +
      '<div style="display:flex;align-items:center;gap:10px;margin:0 0 12px;color:var(--tinta2);font-size:12px">' +
      '<span style="flex:1;height:1px;background:var(--garis)"></span><span>atau masuk dengan akun Google terdaftar</span>' +
      '<span style="flex:1;height:1px;background:var(--garis)"></span></div>' +
      '<div id="g-signin-btn" style="display:flex;justify-content:center;min-height:42px"></div></div>' +
      '<p class="bantuan jarak-kecil">Lupa kata sandi? Hubungi admin untuk pengaturan ulang.</p>' +
      '</form></section></div></div>', '');
    $('#form-login').onsubmit = function (e) {
      e.preventDefault();
      sibuk($('#l-masuk'), function () {
        return Api.call('auth.login', { username: $('#l-user').value.trim(), password: $('#l-sandi').value })
          .then(function (r) {
            if (!r.success) { $('#login-galat').innerHTML = '<div class="galat">' + esc(r.message || 'Login gagal.') + '</div>'; return; }
            Api.simpanToken(r.data.token);
            terapkanBoot(r.data);
            pergi('dashboard');
            prefetchPeran();
          });
      });
    };
    pasangTombolGoogle();
    /* Pengunjung baru tetap melihat nama instansi/kop/footer dari server;
       gagal pun login di atas sudah tampil dan tidak terhalangi. */
    Api.hangatkan('app');
    segarkanPublik();
  }
  function pasangTombolGoogle(coba) {
    coba = coba || 0;
    var cid = atur('GOOGLE_CLIENT_ID');
    var bungkus = $('#g-signin-bungkus'), wadah = $('#g-signin-btn');
    if (!bungkus || !wadah) return;
    if (!cid) { bungkus.hidden = true; return; }
    if (!(window.google && window.google.accounts && window.google.accounts.id)) {
      if (coba < 25) setTimeout(function () { pasangTombolGoogle(coba + 1); }, 200);
      return;
    }
    bungkus.hidden = false;
    if (wadah.dataset.cid === cid && wadah.children.length) return;
    wadah.dataset.cid = cid;
    wadah.innerHTML = '';
    window.google.accounts.id.initialize({
      client_id: cid,
      callback: function (resp) {
        if (!resp || !resp.credential) return;
        $('#login-galat').innerHTML = '<div class="memuat" style="padding:10px">Memverifikasi akun Google…</div>';
        Api.call('auth.google', { credential: resp.credential }).then(function (r) {
          if (!r.success) {
            $('#login-galat').innerHTML = '<div class="galat">' + esc(r.message || 'Login Google gagal.') + '</div>';
            return;
          }
          Api.simpanToken(r.data.token);
          terapkanBoot(r.data);
          pergi('dashboard');
          prefetchPeran();
        });
      }
    });
    window.google.accounts.id.renderButton(wadah, {
      theme: 'outline', size: 'large', text: 'signin_with', shape: 'rectangular', width: Math.min(340, wadah.parentElement.clientWidth || 320)
    });
  }
  function simpanBootSesi(d) {
    try {
      if (!d || !d.me) return;
      sessionStorage.setItem('notulen_boot', JSON.stringify({
        me: d.me, pengaturan: d.pengaturan || {}, pengguna: d.pengguna || [], versi: d.versi || ''
      }));
    } catch (e) {}
  }
  function ambilBootSesi() {
    try { return JSON.parse(sessionStorage.getItem('notulen_boot') || 'null'); } catch (e) { return null; }
  }
  function hapusBootSesi() {
    try { sessionStorage.removeItem('notulen_boot'); } catch (e) {}
  }
  function muatUntukRute(rute) {
    if (rute === 'dashboard') return [['dashboard', {}]];
    if (rute === 'register') return [['rapat.list', {}]];
    if (rute === 'tugas') return [['tugas.list', { saya: true }]];
    if (rute === 'admin' && S.me && S.me.Role === 'Admin') {
      return [
        ['user.list', {}], ['pengaturan.list', {}],
        ['audit.list', { halaman: 1, perHalaman: 50 }],
        ['rapat.list', { terhapus: true }]
      ];
    }
    return [];
  }
  function prefetchPeran() {
    if (!S.me) return;
    var daftar = muatUntukRute('register').concat(muatUntukRute('tugas'));
    if (S.me.Role === 'Admin') daftar = daftar.concat(muatUntukRute('admin'));
    Data.prefetch(daftar, false);
  }
  function terapkanBoot(d, dariSesi) {
    S.me = d.me;
    Data.setUid(d.me && d.me.UserID);
    /* Kunci publik yang absen dari boot tidak menghapus tampilan yang
       sudah diketahui; nilai yang dikirim server (termasuk kosong) menang. */
    S.pengaturan = Object.assign({}, saringPublik(S.pengaturan), d.pengaturan || {});
    S.pengguna = d.pengguna || [];
    S.versi = d.versi || '';
    document.title = namaApp();
    simpanCachePublik();
    if (!dariSesi) simpanBootSesi(d);
    if (d.dashboard) Data.isi('dashboard', {}, { success: true, data: d.dashboard, message: '' });
  }
  function akhiriSesi(pesan) {
    Api.simpanToken(''); hapusBootSesi(); S.me = null; Data.hapusSemua(); S.admin = null; S.tinjau = null;
    if (location.hash !== '#login') location.hash = 'login';
    layarLogin(pesan || '');
  }

  /* ---------------- papan kendali ---------------- */
  function tabelRapat(daftar, ringkas) {
    if (!daftar.length) return '<div class="kosong">Belum ada rapat yang dapat Anda akses.</div>';
    return '<div class="gulir-x"><table class="tabel"><thead><tr><th>No.</th><th>Rapat</th><th>Tanggal</th>' +
      (ringkas ? '' : '<th class="tabel-sembunyi-hp">Notulis</th><th class="tabel-sembunyi-hp">Akses</th>') +
      '<th>Status</th></tr></thead><tbody>' + daftar.map(function (r, i) {
        return '<tr><td class="no-kolom">' + (i + 1) + '</td>' +
          '<td><button class="tautan-judul" data-rapat="' + esc(r.RapatID) + '">' + esc(r.Judul_Rapat) + '</button>' +
          '<div class="meta mono">' + esc(r.RapatID) + ' · ' + esc(r.Mode_Sesi === 'Audio_Lokal' ? 'Audio lokal' : 'Transkrip langsung') + '</div></td>' +
          '<td class="tgl-kolom">' + esc(tanggalId(r.Tanggal)) + '</td>' +
          (ringkas ? '' : '<td class="tabel-sembunyi-hp">' + esc(namaUser(r.Dibuat_Oleh)) + '</td>' +
            '<td class="tabel-sembunyi-hp">' + esc(r.Akses_Peserta === 'ALL' ? 'Semua pengguna' :
              ((r.Akses_Peserta || '').split(',').filter(Boolean).length + ' orang')) + '</td>') +
          '<td>' + pilStatus(r.Status_Rapat) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }
  function pasangTautanRapat() {
    $$('[data-rapat]').forEach(function (b) { b.onclick = function () { pergi('detail/' + b.dataset.rapat); }; });
  }
  function sesiPerluPerhatian() {
    if (!Lokal.tersedia()) return Promise.resolve([]);
    return Lokal.semuaSesi(S.me.UserID).then(function (daftar) {
      return Promise.all(daftar.map(function (s) {
        return Promise.all([Lokal.segmenSesi(s.ID_Klien), Lokal.audioSesi(s.ID_Klien)]).then(function (x) {
          return { sesi: s, segmen: x[0], audio: x[1],
                   menunggu: x[0].filter(function (y) { return !y.tersinkron; }).length };
        });
      }));
    }).catch(function () { return []; });
  }
  function layarDashboard(seq) {
    return tunggu(Promise.all([Data.ambil('dashboard', {}), sesiPerluPerhatian()]), 'dashboard')
      .then(function (x) {
        if (!masih(seq)) return;
        var r = x[0], lokal = x[1];
        if (!r.success) { kerangka('<div class="bungkus"><div class="pesan bahaya">' + esc(r.message) + '</div></div>', 'dashboard'); return; }
        var d = r.data || {};
        var terputus = lokal.filter(function (y) {
          return y.sesi.statusLokal !== 'Selesai' || !y.sesi.RapatID || y.menunggu > 0;
        });
        var retensi = Number(atur('RETENSI_AUDIO_HARI', '30')) || 30;
        var batas = Date.now() - retensi * 864e5;
        var audioTua = lokal.reduce(function (n, y) {
          return n + y.audio.filter(function (a) { return new Date(a.dibuatLokal).getTime() < batas; }).length;
        }, 0);
        var mendesak = d.tugasMendesak || [];
        kerangka('<div class="bungkus">' +
          kepala('Papan Kendali', 'Papan Kendali Notulen', '',
            bolehRekam() ? '<button class="tombol gelap" id="d-baru">+ Mulai Rapat Baru</button>' : '') +
          '<div class="meta-dokumen">' +
          '<div><small>Hari ini</small><b>' + esc(tanggalId(hariIni())) + '</b></div>' +
          '<div><small>Pengguna</small><b>' + esc(S.me.Nama_Lengkap) + '</b></div>' +
          '<div><small>Hak akses</small><b>' + esc(S.me.Role) + '</b></div>' +
          '<div><small>Penyedia AI</small><b>' + (d.aiAktif === true || benar(d.aiAktif) ? 'Aktif' : 'Belum aktif — alur manual jalan') + '</b></div></div>' +
          terputus.map(function (y) {
            var s = y.sesi;
            return '<div class="peringatan" data-pemulihan="' + esc(s.ID_Klien) + '"><div class="tumbuh" style="flex:1;min-width:220px">' +
              '<b>' + (s.statusLokal === 'Selesai' ? 'Sesi belum tersinkron' : 'Sesi terputus di perangkat ini') + ': ' + esc(s.rapat.Judul_Rapat) + '</b>' +
              '<div class="meta">' + y.segmen.length + ' segmen' + (y.menunggu ? ' · ' + y.menunggu + ' belum terkirim' : '') +
              (y.audio.length ? ' · ' + y.audio.length + ' potongan audio lokal' : '') +
              ' · pewaktu ' + jam(s.detik) + '. Ucapan selama aplikasi mati tidak terekam.</div></div>' +
              (s.statusLokal !== 'Selesai' ? '<button class="tombol utama kecil" data-lanjutkan="' + esc(s.ID_Klien) + '">Lanjutkan sesi</button>' : '') +
              '<button class="tombol kecil" data-selesaikan="' + esc(s.ID_Klien) + '">Selesaikan dan tinjau</button></div>';
          }).join('') +
          (audioTua ? '<div class="peringatan"><div><b>' + audioTua + ' potongan audio lokal melewati retensi ' + retensi + ' hari.</b>' +
            '<div class="meta">Unduh bila masih diperlukan, lalu hapus dari ruang rekam sesi terkait. Penyimpanan browser bukan arsip aman.</div></div></div>' : '') +
          '<div class="papan jarak">' +
          '<div><div class="angka">' + esc(d.totalRapat == null ? 0 : d.totalRapat) + '</div><div class="label">Rapat dapat diakses</div></div>' +
          '<div><div class="angka">' + esc(d.tugasAktif == null ? 0 : d.tugasAktif) + '</div><div class="label">Tindak lanjut belum selesai</div></div>' +
          '<div><div class="angka merah">' + esc(d.tugasTerlambat == null ? 0 : d.tugasTerlambat) + '</div><div class="label">Melewati tenggat</div></div>' +
          '<div><div class="angka">' + terputus.length + '</div><div class="label">Sesi lokal perlu perhatian</div></div></div>' +
          '<div class="kolom2">' +
          '<section class="kartu"><div class="kepala-kartu"><h2><span class="nomor-bagian">Register I</span>Tindak lanjut mendesak</h2>' +
          '<button class="tombol kecil" data-nav2="tugas">Tugas saya</button></div><div class="badan">' +
          (mendesak.length ? mendesak.map(function (t) {
            return '<div class="tugas-baris"><div style="flex:1;min-width:0"><div class="judul-t">' + esc(t.Deskripsi_Tugas) + '</div>' +
              '<div class="meta">' + esc(t.Judul_Rapat || '') + ' · ' +
              esc(namaUser(t.Penanggung_Jawab) || t.Penanggung_Jawab_Teks || 'Belum ditentukan') +
              (t.Tenggat_Waktu ? ' · tenggat ' + esc(tanggalId(t.Tenggat_Waktu)) : ' · tanpa tenggat') + '</div></div>' + pilTugas(t) + '</div>';
          }).join('') : '<div class="kosong">Tidak ada tindak lanjut yang mendekati atau melewati tenggat.</div>') +
          '</div></section>' +
          '<section class="kartu"><div class="kepala-kartu"><h2><span class="nomor-bagian">Register II</span>Rapat terbaru</h2>' +
          '<button class="tombol kecil" data-nav2="register">Register</button></div>' +
          tabelRapat(d.rapatTerbaru || [], true) + '</section></div></div>', 'dashboard');
        pasangTautanRapat();
        $$('[data-nav2]').forEach(function (b) { b.onclick = function () { pergi(b.dataset.nav2); }; });
        var baru = $('#d-baru'); if (baru) baru.onclick = function () { pergi('baru'); };
        $$('[data-lanjutkan]').forEach(function (b) { b.onclick = function () { pergi('rekam/' + b.dataset.lanjutkan); }; });
        $$('[data-selesaikan]').forEach(function (b) {
          b.onclick = function () {
            sibuk(b, function () {
              return Lokal.ambilSesi(b.dataset.selesaikan).then(function (s) {
                return Lokal.segmenSesi(s.ID_Klien).then(function (seg) {
                  var m = Rekam.buat({ sesi: s, segmen: seg });
                  return m.selesai().then(function () {
                    Data.lupakan('dashboard', 'rapat.list', 'rapat.detail');
                    if (s.RapatID) pergi('tinjau/' + s.RapatID);
                    else { toast('Sesi masih lokal: server belum terjangkau. Coba lagi setelah online.'); render(); }
                  });
                });
              });
            });
          };
        });
      });
  }

  /* ---------------- pembukaan sesi ---------------- */
  function teksIzin() {
    return atur('TEKS_IZIN_REKAM',
      'Saya menyatakan peserta rapat telah diberi tahu dan menyetujui perekaman ini. ' +
      'Transkrip langsung di Chrome pada umumnya mengirim suara ke layanan pengenalan suara browser; ' +
      'draf dan tanya AI mengirim teks ke penyedia yang dikonfigurasi admin; mode audio lokal menyimpan ' +
      'suara ruangan di perangkat ini sampai saya memproses atau menghapusnya.');
  }
  function layarBaru() {
    if (!bolehRekam()) {
      kerangka('<div class="bungkus"><div class="pesan">Peran Peserta tidak membuat sesi rapat. ' +
        'Rapat yang Anda berhak akses ada di Register Notulen.</div></div>', '');
      return;
    }
    var k = Rekam.kemampuan();
    var audioDiizinkan = benar(atur('IZIN_AUDIO_LOKAL', ''));
    var bahasaBawaan = atur('BAHASA_DEFAULT', 'id-ID') === 'en-US' ? 'en-US' : 'id-ID';
    var lain = S.pengguna.filter(function (u) { return u.UserID !== S.me.UserID && benar(u.Status); });
    function cek(ok, judul, ket) {
      return '<div><span class="tanda-cek' + (ok ? '' : ' ingat') + '">' + (ok ? '✓' : '!') + '</span>' +
        '<p><b>' + esc(judul) + '</b><br><span class="samar">' + esc(ket) + '</span></p></div>';
    }
    kerangka('<div class="bungkus">' +
      kepala('Sesi Baru', 'Pembukaan Sesi Rapat', 'Pemeriksaan perangkat tampil sekarang, sebelum rapat dimulai — bukan kejutan di tengah rapat.') +
      '<form id="form-baru" class="form-kolom"><section class="kartu">' +
      '<div class="bagian-form"><h2><span class="romawi">I.</span>Data Rapat</h2>' +
      '<label class="lap" for="b-judul">Judul rapat *</label><input class="isian" id="b-judul" required maxlength="200">' +
      '<div class="grid2"><div><label class="lap" for="b-tanggal">Tanggal</label>' +
      '<input class="isian" id="b-tanggal" type="date" value="' + hariIni() + '" required></div>' +
      '<div><label class="lap" for="b-bahasa">Bahasa awal</label><select class="isian" id="b-bahasa">' +
      '<option value="id-ID"' + (bahasaBawaan === 'id-ID' ? ' selected' : '') + '>Bahasa Indonesia (id-ID)</option>' +
      '<option value="en-US"' + (bahasaBawaan === 'en-US' ? ' selected' : '') + '>English (en-US)</option></select>' +
      '<p class="bantuan">Satu bahasa aktif per sesi pengenalan; dapat diganti manual di tengah rapat. Tidak ada deteksi bahasa otomatis.</p></div></div>' +
      '<label class="lap" for="b-agenda">Agenda</label><textarea class="isian" id="b-agenda" placeholder="Satu agenda per baris"></textarea>' +
      '<label class="lap" for="b-pembicara">Pembicara awal</label>' +
      '<textarea class="isian kecil" id="b-pembicara">Pembicara 1\nPembicara 2</textarea>' +
      '<p class="bantuan">Satu nama per baris. Chip dapat ditambah dan diganti namanya saat rapat berjalan; pintasan tombol 1–9.</p>' +
      '<details class="jarak-kecil" style="border:1px solid var(--garis);border-radius:4px;padding:10px 14px;background:var(--abu-panel)">' +
      '<summary style="cursor:pointer;font-weight:700;color:var(--hijau-tua)">Detail Notula Resmi (opsional — bisa diisi sekarang atau saat tinjau)</summary>' +
      '<label class="lap" for="b-dasar">Dasar (SK / Surat Undangan)</label>' +
      '<textarea class="isian kecil" id="b-dasar" placeholder="Surat Keputusan Ketua … Nomor … tanggal …"></textarea>' +
      '<div class="grid2"><div><label class="lap" for="b-pukul">Pukul</label>' +
      '<input class="isian" id="b-pukul" placeholder="10.00 s.d selesai"></div>' +
      '<div><label class="lap" for="b-tempat">Tempat</label>' +
      '<input class="isian" id="b-tempat" placeholder="Ruang Sidang …"></div></div>' +
      '<label class="lap" for="b-peserta-teks">Peserta rapat (tampil di blok NOTULA)</label>' +
      '<textarea class="isian kecil" id="b-peserta-teks" placeholder="1. Para Hakim&#10;2. Pejabat Struktural&#10;3. Pejabat Fungsional&#10;4. Pegawai"></textarea>' +
      '</details></div>' +
      '<div class="bagian-form"><h2><span class="romawi">II.</span>Hak Akses Notulen</h2>' +
      '<p class="antar">Anda sebagai notulis selalu berhak. Admin dapat melihat semua rapat.</p>' +
      '<div class="pilihan">' +
      '<label><input type="radio" name="b-akses" value="tertentu" checked><span><b>Peserta tertentu</b><small>Hanya pengguna yang dicentang di bawah.</small></span></label>' +
      '<label><input type="radio" name="b-akses" value="ALL"><span><b>Semua pengguna</b><small>Seluruh pengguna terdaftar dapat membaca notulen ini.</small></span></label></div>' +
      '<div class="centang-daftar" id="b-peserta">' + (lain.length ? lain.map(function (u) {
        return '<label><input type="checkbox" value="' + esc(u.UserID) + '"><span>' + esc(u.Nama_Lengkap) +
          '<br><small class="samar">' + esc(u.Role) + '</small></span></label>';
      }).join('') : '<p class="samar kecil-teks">Belum ada pengguna lain yang aktif.</p>') + '</div></div>' +
      '<div class="bagian-form"><h2><span class="romawi">III.</span>Cara Pencatatan dan Izin</h2>' +
      '<div class="pilihan" id="b-mode">' +
      '<label><input type="radio" name="b-mode" value="Online"' + (k.speech && k.aman ? ' checked' : ' disabled') + '>' +
      '<span><b>Transkrip langsung</b><small>' + (k.speech && k.aman
        ? 'Web Speech API browser. Di Chrome suara pada umumnya diproses layanan server browser dan butuh internet.'
        : 'Tidak tersedia: ' + (!k.aman ? 'halaman harus HTTPS.' : 'browser ini tidak menyediakan pengenalan suara. Gunakan Chrome mutakhir, audio lokal, atau catatan manual.')) + '</small></span></label>' +
      '<label><input type="radio" name="b-mode" value="AI_Diarisasi"' + (k.mediaRecorder && k.indexedDb && k.aman ? '' : ' disabled') + '>' +
      '<span><b>Transkrip & pisah suara otomatis (AI)</b><small>' + (k.mediaRecorder && k.indexedDb && k.aman
        ? 'Merekam audio per ±20 detik lalu AI Gemini otomatis mentranskrip & memisahkan Pembicara 1, 2, dst. Butuh internet & kunci Gemini aktif di Pengaturan AI.'
        : 'Tidak tersedia: butuh HTTPS, MediaRecorder, dan IndexedDB.') + '</small></span></label>' +
      (audioDiizinkan
        ? '<label><input type="radio" name="b-mode" value="Audio_Lokal"' + (k.mediaRecorder && k.indexedDb && k.aman ? (k.speech ? '' : ' checked') : ' disabled') + '>' +
          '<span><b>Rekam audio lokal</b><small>' + (k.mediaRecorder && k.indexedDb && k.aman
            ? 'Suara ruangan tersimpan per potongan (±30 detik) di perangkat ini. Setelah didengar, transkrip bisa diproses sekaligus dengan AI Gemini (pisah suara) atau diisi manual.'
            : 'Tidak tersedia: butuh HTTPS, MediaRecorder, dan IndexedDB.') + '</small></span></label>'
        : '<div class="pesan">Mode audio lokal tidak diizinkan kebijakan admin (IZIN_AUDIO_LOKAL).</div>') +
      '<label><input type="radio" name="b-mode" value="Manual"' + ((!k.speech || !k.aman) && !(k.mediaRecorder && k.indexedDb && k.aman) ? ' checked' : '') + '>' +
      '<span><b>Catat manual saja</b><small>Tanpa mikrofon. Pewaktu, chip pembicara, dan catatan berstempel waktu tetap jalan.</small></span></label></div>' +
      '<label class="izin"><input type="checkbox" id="b-izin"><span><b>Izin perekaman *</b>' +
      '<small>' + esc(teksIzin()) + '</small></span></label>' +
      '<div id="b-galat"></div>' +
      '<button class="tombol gelap jarak" id="b-buat" style="width:100%">Buka Sesi dan Masuk Ruang Rekam</button>' +
      '</div></section>' +
      '<aside class="kartu panel-status"><div class="kepala-kartu"><h2>Pemeriksaan Perangkat</h2></div><div class="badan">' +
      '<div class="cek-browser">' +
      cek(k.aman, 'Konteks aman (HTTPS)', k.aman ? 'Mikrofon boleh diminta browser.' : 'Mikrofon ditolak browser di luar HTTPS.') +
      cek(k.speech, 'Pengenalan suara', k.speech ? 'Web Speech API tersedia; acuan v1 adalah Chrome desktop/Android mutakhir.' : 'Tidak tersedia di browser ini.') +
      cek(k.mediaRecorder, 'Perekam audio', k.mediaRecorder ? 'MediaRecorder tersedia.' : 'MediaRecorder tidak tersedia.') +
      cek(k.indexedDb, 'Penyimpanan lokal', k.indexedDb ? 'IndexedDB tersedia untuk draf, antrean, dan audio.' : 'IndexedDB tidak tersedia — sesi tidak tahan tab tertutup.') +
      cek(k.online, 'Jaringan', k.online ? 'Online saat ini.' : 'Sedang offline. Sesi tetap dapat dibuka lokal dan disinkronkan kemudian.') +
      '<div><span class="tanda-cek ingat">i</span><p><b>Izin mikrofon</b><br><span class="samar" id="b-izin-mic">Diminta browser saat perekaman dimulai.</span></p></div>' +
      '</div><p class="bantuan jarak-kecil">Akurasi bergantung jarak mikrofon, kebisingan, dan suara bertumpuk. ' +
      'Koreksi manusia adalah bagian alur, bukan pengecualian.</p></div></aside></form></div>', 'baru');
    if (navigator.permissions && navigator.permissions.query) {
      navigator.permissions.query({ name: 'microphone' }).then(function (p) {
        var el = $('#b-izin-mic'); if (!el) return;
        el.textContent = p.state === 'granted' ? 'Sudah diizinkan untuk situs ini.'
          : p.state === 'denied' ? 'Ditolak. Izinkan mikrofon pada pengaturan situs di browser sebelum merekam.'
          : 'Diminta browser saat perekaman dimulai.';
      }).catch(function () {});
    }
    $$('#b-mode input, input[name=b-akses]').forEach(function (i) {
      i.onchange = function () {
        $$('.pilihan label').forEach(function (l) {
          var r = $('input[type=radio]', l); l.classList.toggle('terpilih', !!(r && r.checked));
        });
        $('#b-peserta').hidden = $('input[name=b-akses]:checked').value === 'ALL';
      };
    });
    $$('.pilihan label').forEach(function (l) {
      var r = $('input[type=radio]', l); l.classList.toggle('terpilih', !!(r && r.checked));
    });
    $('#form-baru').onsubmit = function (e) {
      e.preventDefault();
      var judul = $('#b-judul').value.trim();
      if (!judul || !$('#b-izin').checked) {
        $('#b-galat').innerHTML = '<div class="galat">Judul wajib diisi dan izin perekaman wajib dicentang. Sesi tidak dimulai tanpa keduanya.</div>';
        return;
      }
      var pembicara = $('#b-pembicara').value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
      if (!pembicara.length) pembicara = ['Pembicara 1'];
      var modePilihan = ($('input[name=b-mode]:checked') || {}).value || 'Manual';
      var idKlien = Lokal.uuid();
      var tglRapat = $('#b-tanggal').value || hariIni();
      var metaNotula = {};
      if ($('#b-dasar').value.trim()) metaNotula.dasar = $('#b-dasar').value.trim();
      if ($('#b-pukul').value.trim()) metaNotula.pukul = $('#b-pukul').value.trim();
      if ($('#b-tempat').value.trim()) metaNotula.tempat = $('#b-tempat').value.trim();
      if ($('#b-peserta-teks').value.trim()) metaNotula.peserta = $('#b-peserta-teks').value.trim();
      if (atur('NOTULA_PIMPINAN_JABATAN')) metaNotula.pimpinanJabatan = atur('NOTULA_PIMPINAN_JABATAN');
      if (atur('NOTULA_PIMPINAN_NAMA')) metaNotula.pimpinanNama = atur('NOTULA_PIMPINAN_NAMA');
      if (atur('NOTULA_KOTA')) metaNotula.kotaTtd = atur('NOTULA_KOTA');
      if (S.me && S.me.Nama_Lengkap) metaNotula.notulisNama = S.me.Nama_Lengkap;
      metaNotula.tanggalTtd = tglRapat;
      var rapat = {
        ID_Klien: idKlien, Judul_Rapat: judul, Tanggal: tglRapat,
        Agenda: $('#b-agenda').value.trim(), Bahasa: $('#b-bahasa').value,
        Mode_Sesi: modePilihan === 'Audio_Lokal' ? 'Audio_Lokal' : 'Online',
        Izin_Rekam: 'TRUE', Izin_Rekam_Pada: new Date().toISOString(),
        Daftar_Pembicara_JSON: JSON.stringify(pembicara),
        Akses_Peserta: $('input[name=b-akses]:checked').value === 'ALL' ? 'ALL'
          : $$('#b-peserta input:checked').map(function (x) { return x.value; }).join(','),
        Meta_Notula_JSON: JSON.stringify(metaNotula)
      };
      var sesi = { ID_Klien: idKlien, RapatID: '', UserID: S.me.UserID, rapat: rapat,
                   mode: rapat.Mode_Sesi, manualSaja: modePilihan === 'Manual',
                   diarisasiAi: modePilihan === 'AI_Diarisasi',
                   bahasa: rapat.Bahasa, pembicara: pembicara, aktif: 0, detik: 0,
                   statusLokal: 'Draft', pernahMulai: false, perluMulai: false, penanda: [] };
      sibuk($('#b-buat'), function () {
        return Api.call('rapat.buat', rapat).then(function (r) {
          if (r.success) {
            sesi.RapatID = r.data.rapat.RapatID;
            sesi.rapat = Object.assign({}, rapat, r.data.rapat);
            Data.lupakan('dashboard', 'rapat.list');
          } else if (r.code !== 'JARINGAN') {
            $('#b-galat').innerHTML = '<div class="galat">' + esc(r.message || 'Sesi ditolak server.') + '</div>';
            return null;
          } else {
            toast('Server belum terjangkau — sesi dibuka lokal dan disinkronkan saat online.');
          }
          return Lokal.simpanSesi(sesi).then(function () { pergi('rekam/' + idKlien); });
        });
      });
    };
  }

  /* ---------------- ruang rekam ---------------- */
  function lepasAudioUrls() {
    (S.audioUrls || []).forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) {} });
    S.audioUrls = [];
  }
  function bersihkanMesin() {
    if (S.timer) { clearInterval(S.timer); S.timer = null; }
    if (S.kunciHandler) { document.removeEventListener('keydown', S.kunciHandler); S.kunciHandler = null; }
    if (S.mesin) { S.mesin.hancurkan(); S.mesin = null; }
    S.drafAudio = {};
    lepasAudioUrls();
  }
  function layarRekam(idKlien, seq) {
    return Lokal.ambilSesi(idKlien).then(function (sesi) {
      if (!masih(seq)) return;
      if (!sesi || sesi.UserID !== S.me.UserID) {
        kerangka('<div class="bungkus"><div class="pesan">Sesi lokal tidak ditemukan di perangkat ini untuk pengguna Anda.</div></div>', '');
        return;
      }
      return Lokal.segmenSesi(idKlien).then(function (segmen) {
        if (!masih(seq)) return;
        var M = Rekam.buat({ sesi: sesi, segmen: segmen,
          saatBerubah: function () { segarkanRekam(); },
          saatAudio: function () { gambarAudio(); } });
        S.mesin = M;
        var r = sesi.rapat;
        kerangka('<div class="bungkus">' +
          kepala('Ruang Rekam', r.Judul_Rapat, '') +
          '<div class="meta-dokumen">' +
          '<div><small>Nomor rapat</small><b id="r-nomor">' + esc(sesi.RapatID || 'Lokal — belum tersinkron') + '</b></div>' +
          '<div><small>Tanggal</small><b>' + esc(tanggalId(r.Tanggal)) + '</b></div>' +
          '<div><small>Notulis</small><b>' + esc(S.me.Nama_Lengkap) + '</b></div>' +
          '<div><small>Cara pencatatan</small><b>' + esc(sesi.mode === 'Audio_Lokal' ? 'Audio lokal' : sesi.diarisasiAi ? 'Pisah suara otomatis (AI)' : sesi.manualSaja ? 'Catatan manual' : 'Transkrip langsung') + ' · izin tercatat</b></div></div>' +
          '<div id="r-peringatan"></div>' +
          '<div class="rekam-grid jarak"><section class="kartu">' +
          '<div class="transkrip-kepala"><h2>Risalah Langsung</h2><span class="pil biru" id="r-jumlah"></span>' +
          '<button class="tombol kecil" id="r-koreksi">Koreksi baris terakhir</button></div>' +
          '<div class="kolom-transkrip"><span>No.</span><span>Waktu</span><span>Pembicara dan ucapan</span></div>' +
          '<div class="aliran" id="r-aliran"></div>' +
          '<form class="catatan-manual" id="r-form-manual"><input class="isian" id="r-manual" ' +
          'placeholder="Catatan manual untuk pembicara aktif…" autocomplete="off">' +
          '<button class="tombol utama" id="r-tambah-manual">Tambah catatan</button></form>' +
          '<div id="r-audio"></div></section>' +
          '<div><section class="konsol"><div class="konsol-kepala"><h2>Konsol Perekaman</h2>' +
          '<small id="r-bahasa-aktif"></small></div><div class="konsol-isi">' +
          '<div class="status-besar"><span class="titik-rekam mati" id="r-titik"></span><span id="r-status"></span></div>' +
          '<div class="pewaktu" id="r-pewaktu">00:00</div>' +
          '<div class="meta-konsol"><span>Pewaktu tidak menghitung jeda</span><span id="r-chip-aktif"></span></div>' +
          '<div class="kontrol" id="r-kontrol"></div>' +
          '<div class="sinkron" id="r-sinkron"></div>' +
          '</div></section>' +
          '<section class="kartu panel-samping"><div class="kepala-kartu"><h2>Penandaan Pembicara</h2></div><div class="badan">' +
          '<p class="bantuan" style="margin:0 0 10px">' + (sesi.diarisasiAi
            ? 'Mode AI aktif: suara dipisahkan otomatis per ±20 detik. Anda tetap bisa tambah/ganti nama chip atau koreksi manual.'
            : 'Manual, bukan diarisasi. Tekan chip atau tombol 1–9 saat pembicara berganti.') + '</p>' +
          '<div class="chip-pembicara" id="r-chip"></div>' +
          '<div class="baris jarak-kecil"><input class="isian tumbuh" id="r-pembicara-baru" placeholder="Nama pembicara baru" style="min-height:42px">' +
          '<button class="tombol kecil" id="r-tambah-pembicara">Tambah</button>' +
          '<button class="tombol kecil" id="r-ganti-nama">Ganti nama chip aktif</button></div>' +
          '<label class="lap">Bahasa aktif</label><div class="seg-bahasa" id="r-bahasa">' +
          '<button data-bahasa="id-ID">Indonesia</button><button data-bahasa="en-US">English</button></div>' +
          '<p class="bantuan">Satu bahasa per sesi pengenalan. Campuran bahasa ditranskrip menurut bahasa aktif dan dikoreksi manusia.</p>' +
          '</div></section></div></div></div>', '');
        $('#r-form-manual').onsubmit = function (e) {
          e.preventDefault();
          if (M.tambahManual($('#r-manual').value)) $('#r-manual').value = '';
        };
        $('#r-tambah-pembicara').onclick = function () {
          var n = $('#r-pembicara-baru').value.trim(); if (!n) return;
          sesi.pembicara.push(n); $('#r-pembicara-baru').value = '';
          M.tandaiPembicara(sesi.pembicara.length - 1);
        };
        $('#r-ganti-nama').onclick = function () {
          var m = bukaModal('<h2>Ganti nama chip aktif</h2>' +
            '<label class="lap">Nama baru</label><input class="isian" id="m-nama" value="' + esc(M.pembicaraAktif()) + '">' +
            '<p class="bantuan">Segmen yang sudah tercatat tidak berubah; koreksi massal ada di layar tinjau.</p>' +
            '<div class="kaki-modal"><button class="tombol" data-batal>Batal</button><button class="tombol utama" data-ok>Simpan</button></div>');
          $('[data-batal]', m).onclick = tutupModal;
          $('[data-ok]', m).onclick = function () {
            var n = $('#m-nama').value.trim();
            if (n) { sesi.pembicara[sesi.aktif] = n; M.simpanSesi(); segarkanRekam(); }
            tutupModal();
          };
        };
        $('#r-koreksi').onclick = function () {
          var seg = M.segmen[M.segmen.length - 1];
          if (!seg) { toast('Belum ada segmen.'); return; }
          var m = bukaModal('<h2>Koreksi baris terakhir</h2>' +
            '<label class="lap">Pembicara</label><select class="isian" id="m-pembicara">' +
            sesi.pembicara.map(function (p) { return '<option' + (p === seg.Pembicara ? ' selected' : '') + '>' + esc(p) + '</option>'; }).join('') + '</select>' +
            '<label class="lap">Teks</label><textarea class="isian" id="m-teks">' + esc(seg.Teks_Transkrip) + '</textarea>' +
            '<div class="kaki-modal"><button class="tombol" data-batal>Batal</button><button class="tombol utama" data-ok>Simpan koreksi</button></div>');
          $('[data-batal]', m).onclick = tutupModal;
          $('[data-ok]', m).onclick = function () {
            seg.Pembicara = $('#m-pembicara').value;
            seg.Teks_Transkrip = $('#m-teks').value.trim() || seg.Teks_Transkrip;
            tutupModal();
            Lokal.simpanSegmen(seg).then(function () {
              segarkanRekam();
              if (seg.tersinkron && sesi.RapatID) {
                Api.call('transkrip.ubah', { RapatID: sesi.RapatID, segmen: [{
                  TranskripID: seg.TranskripID || undefined, ID_Klien: seg.ID_Klien,
                  Teks_Transkrip: seg.Teks_Transkrip, Pembicara: seg.Pembicara }] })
                  .then(function (rr) { if (!rr.success) galat(rr); });
              }
            });
          };
        };
        $$('#r-bahasa button').forEach(function (b) {
          b.onclick = function () { M.gantiBahasa(b.dataset.bahasa); };
        });
        S.kunciHandler = function (e) {
          if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
          var n = Number(e.key);
          if (n >= 1 && n <= 9) M.tandaiPembicara(n - 1);
        };
        document.addEventListener('keydown', S.kunciHandler);
        var tik = 0;
        S.timer = setInterval(function () {
          var el = $('#r-pewaktu'); if (el) el.textContent = jam(M.detik());
          if (++tik % 4 === 0 && M.status === 'merekam') M.simpanSesi();   // pewaktu aman tiap 2 dtk
        }, 500);
        segarkanRekam();
        gambarAudio();
        if (navigator.onLine && (M.menunggu() || !sesi.RapatID)) M.kirimAntrean();
      });
    });
  }
  function segarkanRekam() {
    var M = S.mesin; if (!M || !$('#r-aliran')) return;
    var sesi = M.sesi;
    $('#r-nomor').textContent = sesi.RapatID || 'Lokal — belum tersinkron';
    $('#r-pewaktu').textContent = jam(M.detik());
    $('#r-bahasa-aktif').textContent = sesi.bahasa;
    $('#r-chip-aktif').textContent = M.pembicaraAktif();
    $('#r-status').textContent = M.mesinMati && M.status === 'merekam' ? 'Mesin berhenti — perlu tindakan'
      : { siap: 'Siap merekam', merekam: 'Merekam', jeda: 'Jeda', selesai: 'Selesai' }[M.status];
    $('#r-titik').classList.toggle('mati', M.status !== 'merekam' || M.mesinMati);
    $('#r-peringatan').innerHTML = M.peringatan
      ? '<div class="pesan' + (M.mesinMati ? ' bahaya' : '') + '" role="alert"><b>Perhatian.</b> ' + esc(M.peringatan) +
        (M.mesinMati && M.status === 'merekam' && sesi.mode !== 'Audio_Lokal' && !sesi.diarisasiAi
          ? ' <button class="tombol kecil utama" id="r-lanjut-mesin" style="margin-left:8px">Lanjutkan pengenalan</button>' : '') + '</div>' : '';
    var lm = $('#r-lanjut-mesin'); if (lm) lm.onclick = function () { M.lanjutkanPengenalan(); };
    $('#r-kontrol').innerHTML =
      M.status === 'siap' ? '<button class="tombol-rekam" id="r-mulai">' + (sesi.manualSaja ? '● Mulai Pewaktu' : '● Mulai Perekaman') + '</button>' +
          (sesi.manualSaja || M.segmen.length ? '<button class="samping selesai-t" id="r-selesai" style="padding:11px">Selesai</button>' : '')
      : M.status === 'merekam' ? '<button class="tombol-rekam jeda" id="r-jeda">Jeda</button>' +
          '<div class="dua">' + ((sesi.mode === 'Audio_Lokal' || sesi.diarisasiAi) ? '<button class="samping" id="r-potongan">Tutup potongan</button>' : '<button class="samping" id="r-kirim">Kirim antrean</button>') +
          '<button class="samping selesai-t" id="r-selesai">Selesai</button></div>'
      : M.status === 'jeda' ? '<button class="tombol-rekam" id="r-lanjut">● Lanjutkan</button>' +
          '<div class="dua"><button class="samping" id="r-kirim">Kirim antrean</button>' +
          '<button class="samping selesai-t" id="r-selesai">Selesai</button></div>'
      : '<button class="samping selesai-t" id="r-ke-tinjau" style="padding:13px"' +
          (M.memprosesAudio || M.mengirim ? ' disabled' : '') + '>' +
          (M.memprosesAudio ? 'Menyelesaikan AI (' + M.memprosesAudio + ')…'
            : M.mengirim ? 'Menyimpan ke server…' : 'Ke layar tinjau') + '</button>';
    var pasang = function (id, fn) { var el = $(id); if (el) el.onclick = function () { sibuk(el, fn); }; };
    pasang('#r-mulai', function () { return M.mulai(); });
    pasang('#r-lanjut', function () { return M.lanjut(); });
    pasang('#r-jeda', function () { return M.jeda(); });
    pasang('#r-kirim', function () { return M.kirimAntrean(); });
    pasang('#r-potongan', function () { return M.tutupPotongan(true); });
    pasang('#r-selesai', function () {
      return konfirmasi('<p>Tutup sesi <b>' + esc(sesi.rapat.Judul_Rapat) + '</b>? Rapat selesai masih dapat disunting, tetapi tidak direkam ulang.</p>',
        { judul: 'Selesaikan rapat', ok: 'Ya, selesaikan' }).then(function (ya) {
          if (!ya) return;
          return M.selesai().then(function (h) {
            Data.lupakan('dashboard', 'rapat.list', 'rapat.detail', 'tugas.list');
            if (sesi.RapatID && h.tersinkron) pergi('tinjau/' + sesi.RapatID);
            else if (sesi.RapatID) { toast('Sesi ditutup lokal; sebagian data belum tersinkron.'); segarkanRekam(); }
            else toast('Sesi ditutup lokal dan akan disinkronkan saat server terjangkau.');
          });
        });
    });
    var kt = $('#r-ke-tinjau');
    if (kt) kt.onclick = function () { sesi.RapatID ? pergi('tinjau/' + sesi.RapatID) : toast('Belum tersinkron ke server.'); };
    var n = M.menunggu();
    $('#r-sinkron').innerHTML =
      '<div><span class="titik' + (navigator.onLine ? '' : ' kuning') + '"></span>' +
      (navigator.onLine ? 'Jaringan online' : 'Offline — segmen aman di perangkat ini') + '</div>' +
      '<div><span class="titik' + (n || M.mengirim ? ' kuning' : '') + '"></span><span id="r-sinkron-teks">' +
      (M.mengirim ? 'Menyimpan ke server…' : n ? n + ' segmen menunggu jaringan' :
        sesi.RapatID ? 'Tersimpan di server' : 'Belum tersinkron') + '</span></div>' +
      '<div><span class="titik"></span>Draf lokal tersimpan otomatis (IndexedDB)</div>' +
      (M.memprosesAudio ? '<div><span class="titik kuning"></span>AI memisahkan suara (' + M.memprosesAudio + ' potongan)…</div>' : '');
    $('#r-jumlah').textContent = M.segmen.length + ' segmen';
    $('#r-chip').innerHTML = sesi.pembicara.map(function (p, i) {
      return '<button class="chip' + (i === sesi.aktif ? ' aktif' : '') + '" data-chip="' + i + '">' +
        '<span class="warna" style="background:' + WARNA[i % WARNA.length] + '"></span>' +
        '<span class="nama-chip">' + esc(p) + '</span>' + (i < 9 ? '<kbd>' + (i + 1) + '</kbd>' : '') + '</button>';
    }).join('');
    $$('[data-chip]').forEach(function (b) { b.onclick = function () { M.tandaiPembicara(Number(b.dataset.chip)); }; });
    $$('#r-bahasa button').forEach(function (b) { b.classList.toggle('aktif', b.dataset.bahasa === sesi.bahasa); });
    var warna = function (nama) {
      var i = sesi.pembicara.indexOf(nama); return WARNA[(i < 0 ? 4 : i) % WARNA.length];
    };
    $('#r-aliran').innerHTML = (M.segmen.length || M.interim ? '' :
      '<div class="kosong">' + (sesi.mode === 'Audio_Lokal'
        ? 'Belum ada transkrip. Audio tersimpan per potongan; klik Transkrip & Pisah Suara (AI) atau isi manual di bawah.'
        : sesi.diarisasiAi
          ? 'Belum ada segmen. Tekan Mulai; transkrip & pemisahan pembicara oleh AI muncul otomatis tiap ±20 detik (atau tekan Tutup potongan).'
          : 'Belum ada segmen. Tekan Mulai, lalu bicara dekat mikrofon.') + '</div>') +
      M.segmen.map(function (s, i) {
        return '<div class="segmen"><span class="no-seg">' + (i + 1) + '</span>' +
          '<span class="waktu">' + jam(s.Waktu_Detik) + '</span><div>' +
          '<div class="siapa"><span class="warna" style="background:' + warna(s.Pembicara) + '"></span>' + esc(s.Pembicara) +
          '<span class="bahasa-tag">' + esc(s.Bahasa) + ' · ' + esc(s.Sumber) + (s.tersinkron ? '' : ' · menunggu') + '</span></div>' +
          '<p class="teks">' + esc(s.Teks_Transkrip) + '</p></div></div>';
      }).join('') +
      (M.interim ? '<div class="segmen sementara"><span class="no-seg">…</span><span class="waktu">' + jam(M.detik()) + '</span>' +
        '<div><div class="siapa">' + esc(M.pembicaraAktif()) + '<span class="bahasa-tag">sementara</span></div>' +
        '<p class="teks">' + esc(M.interim) + '<span class="kursor"></span></p></div></div>' : '');
    var al = $('#r-aliran'); al.scrollTop = al.scrollHeight;
  }
  function gambarAudio() {
    var M = S.mesin; if (!M || !$('#r-audio')) return;
    var sesi = M.sesi;
    $$('#r-audio [data-teks-audio]').forEach(function (ta) {
      S.drafAudio[ta.dataset.teksAudio] = ta.value;
    });
    var sedangPutar = $$('#r-audio audio').filter(function (el) { return !el.paused && !el.ended; })[0];
    if (sedangPutar) {
      var btAll = $('#r-ai-semua');
      if (btAll) btAll.disabled = !!(M.sedangBatchAi || M.memprosesAudio);
      sedangPutar.onpause = sedangPutar.onended = function () {
        sedangPutar.onpause = sedangPutar.onended = null;
        gambarAudio();
      };
      return;
    }
    Promise.all([Lokal.audioSesi(sesi.ID_Klien), Lokal.perkiraanRuang()]).then(function (x) {
      if (!$('#r-audio') || S.mesin !== M) return;
      if ($$('#r-audio audio').some(function (el) { return !el.paused && !el.ended; })) return;
      $$('#r-audio [data-teks-audio]').forEach(function (ta) {
        S.drafAudio[ta.dataset.teksAudio] = ta.value;
      });
      var daftar = x[0], ruang = x[1];
      if (sesi.mode !== 'Audio_Lokal' && !sesi.diarisasiAi && !daftar.length) {
        lepasAudioUrls();
        $('#r-audio').innerHTML = ''; return;
      }
      lepasAudioUrls();
      var retensi = Number(atur('RETENSI_AUDIO_HARI', '30')) || 30;
      var belumAi = daftar.filter(function (a) { return a.statusAi !== 'selesai' && a.statusAi !== 'memproses'; });
      $('#r-audio').innerHTML = '<div style="border-top:1px solid var(--garis);padding:16px 20px 20px">' +
        '<div class="baris"><h2 class="tumbuh" style="font-size:16px;color:var(--hijau-tua);margin:0">Potongan Audio Lokal</h2>' +
        (belumAi.length || M.sedangBatchAi
          ? '<button class="tombol kecil utama" id="r-ai-semua"' + (M.sedangBatchAi || M.memprosesAudio ? ' disabled' : '') + '>' +
              (M.sedangBatchAi ? 'Memproses AI…' : 'Transkrip & Pisah Suara Semua (' + belumAi.length + ')') + '</button>'
          : '') + '</div>' +
        '<p class="bantuan">Potongan audio tersimpan di perangkat ini (retensi ' + retensi + ' hari). ' +
        'Anda dapat memutar, mengunduh, mengisi transkrip manual, atau memakai <b>Transkrip & Pisah Suara (AI Gemini)</b>. ' +
        (ruang && ruang.kuota ? ' Ruang browser terpakai ±' + (ruang.dipakai / 1048576).toFixed(1) + ' MB dari ±' +
          Math.round(ruang.kuota / 1048576) + ' MB — perkiraan, bukan jaminan arsip.' : '') + '</p>' +
        ((sesi.penanda || []).length ? '<p class="bantuan"><b>Penanda pembicara:</b> ' +
          sesi.penanda.map(function (p) { return jam(p.waktuDetik) + ' ' + esc(p.pembicara); }).join(' · ') + '</p>' : '') +
        '<div class="daftar-audio jarak-kecil">' +
        (daftar.length ? daftar.map(function (a, i) {
          var badgeAi = a.statusAi === 'selesai' ? '<span class="pil hijau">AI: ' + (a.jumlahSegmenAi || 0) + ' segmen</span>'
            : a.statusAi === 'memproses' ? '<span class="pil">Memproses AI…</span>'
            : a.statusAi === 'gagal' ? '<span class="pil merah" title="' + esc(a.galatAi || '') + '">AI gagal</span>'
            : '';
          var draf = S.drafAudio[a.id] || '';
          return '<div class="potongan" data-audio="' + esc(a.id) + '"><div class="baris">' +
            '<b class="tumbuh">Potongan ' + (i + 1) + ' · ' + jam(a.waktuDetik) + ' · ' + esc(a.pembicara) + '</b>' +
            badgeAi +
            '<span class="pil abu">' + Math.max(1, Math.round(a.ukuran / 1024)) + ' KB</span>' +
            '<button class="tombol kecil utama" data-ai-audio="' + esc(a.id) + '"' + (a.statusAi === 'memproses' || M.sedangBatchAi ? ' disabled' : '') + '>' +
              (a.statusAi === 'selesai' ? 'Proses ulang AI' : 'Transkrip AI') + '</button>' +
            '<button class="tombol kecil" data-unduh="' + esc(a.id) + '">Unduh</button>' +
            '<button class="tombol kecil bahaya" data-hapus-audio="' + esc(a.id) + '"' + (a.statusAi === 'memproses' ? ' disabled' : '') + '>Hapus</button></div>' +
            (a.statusAi === 'gagal' && a.galatAi ? '<p class="bantuan" style="color:var(--rekam);margin:4px 0">' + esc(a.galatAi) + '</p>' : '') +
            '<audio controls preload="metadata" data-putar="' + esc(a.id) + '"></audio>' +
            '<label class="lap">Transkrip manual potongan ini</label>' +
            '<textarea class="isian kecil" data-teks-audio="' + esc(a.id) + '" placeholder="Ketik setelah mendengar…">' + esc(draf) + '</textarea>' +
            '<button class="tombol kecil utama jarak-kecil" data-simpan-audio="' + esc(a.id) + '">Simpan sebagai segmen manual</button></div>';
        }).join('') : '<div class="kosong">Belum ada potongan. Potongan tertutup otomatis, saat jeda, atau lewat tombol Tutup potongan.</div>') +
        '</div></div>';
      daftar.forEach(function (a) {
        var el = $('[data-putar="' + a.id + '"]');
        if (el && a.blob) {
          var u = URL.createObjectURL(a.blob);
          S.audioUrls.push(u);
          el.src = u;
        }
      });
      $$('[data-unduh]').forEach(function (b) {
        b.onclick = function () {
          var a = daftar.filter(function (x) { return x.id === b.dataset.unduh; })[0];
          if (!a || !a.blob) return;
          var u = URL.createObjectURL(a.blob);
          var tautan = document.createElement('a');
          tautan.href = u;
          tautan.download = 'audio-' + (sesi.RapatID || 'lokal') + '-' + jam(a.waktuDetik).replace(/:/g, '-') +
            (a.mime.indexOf('mp4') >= 0 ? '.m4a' : a.mime.indexOf('ogg') >= 0 ? '.ogg' : '.webm');
          tautan.click();
          setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
        };
      });
      $$('[data-hapus-audio]').forEach(function (b) {
        b.onclick = function () {
          konfirmasi('<p>Hapus potongan audio ini dari perangkat? Tindakan ini tidak dapat dibatalkan.</p>',
            { bahaya: true, ok: 'Hapus audio' }).then(function (ya) {
              if (ya) { delete S.drafAudio[b.dataset.hapusAudio]; Lokal.hapusAudio(b.dataset.hapusAudio).then(gambarAudio); }
            });
        };
      });
      $$('[data-simpan-audio]').forEach(function (b) {
        b.onclick = function () {
          var a = daftar.filter(function (x) { return x.id === b.dataset.simpanAudio; })[0];
          var ta = $('[data-teks-audio="' + a.id + '"]');
          var teks = ta ? ta.value : '';
          if (M.tambahManual(teks, a.waktuDetik, a.pembicara)) {
            delete S.drafAudio[a.id];
            if (ta) ta.value = '';
            toast('Segmen manual tersimpan lokal.');
            gambarAudio();
          }
        };
      });
      $$('[data-ai-audio]').forEach(function (b) {
        b.onclick = function () {
          var a = daftar.filter(function (x) { return x.id === b.dataset.aiAudio; })[0];
          if (!a) return;
          var jalankan = function () {
            sibuk(b, function () {
              return M.transkripPotongan(a).then(function (h) {
                toast(h.ok ? ('AI selesai: ' + h.jumlah + ' segmen ditambahkan.') : h.pesan);
              });
            });
          };
          if (a.statusAi === 'selesai') {
            konfirmasi('<p>Proses ulang potongan ini dengan AI? Segmen AI sebelumnya dari potongan ini akan diganti.</p>',
              { ok: 'Proses ulang AI' }).then(function (ya) { if (ya) jalankan(); });
          } else jalankan();
        };
      });
      var btnSemua = $('#r-ai-semua');
      if (btnSemua) {
        btnSemua.onclick = function () {
          M.transkripSemua(daftar).then(function (h) {
            if (h && h.sibuk) return;
            toast(h.ok ? ('Selesai: ' + h.diproses + ' potongan (' + h.segmen + ' segmen).') : (h.pesan || 'Gagal memproses potongan audio.'));
          });
        };
      }
    });
  }

  /* ---------------- tinjau hasil ---------------- */
  function opsiPenanggung(terpilih) {
    return '<option value="">Belum ditentukan</option>' + S.pengguna.filter(function (u) { return benar(u.Status); })
      .map(function (u) {
        return '<option value="' + esc(u.UserID) + '"' + (u.UserID === terpilih ? ' selected' : '') + '>' + esc(u.Nama_Lengkap) + '</option>';
      }).join('');
  }
  function kartuTugasSunting(t, i) {
    return '<div class="tugas-draf" data-tugas-kartu="' + i + '">' +
      '<div class="baris"><b class="tumbuh">Tindak lanjut ' + (i + 1) + '</b>' +
      '<span class="pil biru">' + esc(t.Sumber || 'Manual') + '</span>' +
      '<button type="button" class="tombol kecil bahaya" data-hapus-tugas="' + i + '">Hapus</button></div>' +
      '<label class="lap">Deskripsi *</label><textarea class="isian kecil" data-f="Deskripsi_Tugas">' + esc(t.Deskripsi_Tugas) + '</textarea>' +
      '<div class="grid2"><div><label class="lap">Penanggung jawab</label><select class="isian" data-f="Penanggung_Jawab">' +
      opsiPenanggung(t.Penanggung_Jawab) + '</select></div>' +
      '<div><label class="lap">Nama seperti disebut di rapat</label><input class="isian" data-f="Penanggung_Jawab_Teks" value="' + esc(t.Penanggung_Jawab_Teks || '') + '"></div>' +
      '<div><label class="lap">Tenggat (boleh kosong)</label><input class="isian" type="date" data-f="Tenggat_Waktu" value="' + esc(t.Tenggat_Waktu || '') + '"></div>' +
      '<div><label class="lap">Status</label><select class="isian" data-f="Status_Tugas">' +
      ['Belum Mulai', 'Berjalan', 'Selesai'].map(function (s) {
        return '<option' + ((t.Status_Tugas || 'Belum Mulai') === s ? ' selected' : '') + '>' + s + '</option>';
      }).join('') + '</select></div></div></div>';
  }
  function layarTinjau(rapatId, seq) {
    return tunggu(Data.ambil('rapat.detail', { RapatID: rapatId }), '').then(function (r) {
      if (!masih(seq)) return;
      if (!r.success) { kerangka('<div class="bungkus"><div class="pesan bahaya">' + esc(r.message) + '</div></div>', ''); return; }
      var d = r.data;
      if (!pemilik(d.rapat)) {
        kerangka('<div class="bungkus"><div class="pesan">Hanya notulis pembuat rapat atau Admin yang menyunting notulen ini. ' +
          'Anda dapat membacanya di detail rapat.</div><p class="jarak"><button class="tombol utama" id="t-ke-detail">Buka detail</button></p></div>', '');
        $('#t-ke-detail').onclick = function () { pergi('detail/' + rapatId); };
        return;
      }
      S.tinjau = { rapat: d.rapat, transkrip: (d.transkrip || []).slice(),
                   tugas: (d.tugas || []).map(function (t) { return Object.assign({}, t); }), draf: null };
      gambarTinjau();
    });
  }
  function bacaKartuTugas() {
    $$('[data-tugas-kartu]').forEach(function (k) {
      var t = S.tinjau.tugas[Number(k.dataset.tugasKartu)]; if (!t) return;
      $$('[data-f]', k).forEach(function (f) { t[f.dataset.f] = f.value.trim ? f.value.trim() : f.value; });
    });
  }
  function gambarTinjau() {
    var T = S.tinjau, r = T.rapat;
    /* Render ulang (massal/hapus segmen) tidak boleh menghapus isian belum tersimpan. */
    if ($('#t-ringkasan')) {
      bacaKartuTugas();
      T._form = { ringkasan: $('#t-ringkasan').value, keputusan: $('#t-keputusan').value,
                  judul: $('#t-judul').value, agenda: $('#t-agenda').value,
                  dasar: $('#t-dasar') ? $('#t-dasar').value : '',
                  pukul: $('#t-pukul') ? $('#t-pukul').value : '',
                  tempat: $('#t-tempat') ? $('#t-tempat').value : '',
                  peserta: $('#t-peserta-teks') ? $('#t-peserta-teks').value : '',
                  kotaTtd: $('#t-kota-ttd') ? $('#t-kota-ttd').value : '',
                  tanggalTtd: $('#t-tgl-ttd') ? $('#t-tgl-ttd').value : '',
                  pimpinanJabatan: $('#t-pimpinan-jabatan') ? $('#t-pimpinan-jabatan').value : '',
                  pimpinanNama: $('#t-pimpinan-nama') ? $('#t-pimpinan-nama').value : '',
                  notulisNama: $('#t-notulis-nama') ? $('#t-notulis-nama').value : '' };
    }
    var F = T._form || {};
    var meta = bacaMetaNotula(r);
    var mVal = function (k) { return F[k] != null ? F[k] : (meta[k] || ''); };
    var pembicara = [];
    try { pembicara = JSON.parse(r.Daftar_Pembicara_JSON || '[]'); } catch (e) {}
    T.transkrip.forEach(function (s) { if (pembicara.indexOf(s.Pembicara) < 0) pembicara.push(s.Pembicara); });
    kerangka('<div class="bungkus">' +
      kepala('Tinjau Hasil', r.Judul_Rapat, 'Koreksi transkrip, lalu terima, ubah, atau buang draf AI per bagian. Tidak ada draf yang tersimpan sebelum Anda menyimpannya.',
        '<button class="tombol" id="t-detail">Lihat dokumen</button>') +
      '<div class="meta-dokumen"><div><small>Nomor</small><b>' + esc(r.RapatID) + '</b></div>' +
      '<div><small>Tanggal</small><b>' + esc(tanggalId(r.Tanggal)) + '</b></div>' +
      '<div><small>Status</small><b>' + esc(r.Status_Rapat) + '</b></div>' +
      '<div><small>Segmen</small><b>' + T.transkrip.length + '</b></div></div>' +
      '<div class="tinjau-grid"><div class="tumpuk">' +

      '<section class="kartu"><div class="kepala-kartu"><h2><span class="nomor-bagian">Bagian I</span>Transkrip</h2>' +
      '<button class="tombol kecil utama" id="t-simpan-transkrip">Simpan koreksi transkrip</button></div><div class="badan">' +
      '<div class="baris"><select class="isian tumbuh" id="t-massal-dari" aria-label="Label lama">' +
      pembicara.map(function (p) { return '<option>' + esc(p) + '</option>'; }).join('') + '</select>' +
      '<input class="isian tumbuh" id="t-massal-ke" placeholder="Ganti massal menjadi nama…">' +
      '<button class="tombol kecil" id="t-massal">Ganti massal</button></div>' +
      '<p class="bantuan">Satu panggilan server untuk semua baris berlabel itu, termasuk menggabungkan dua label.</p>' +
      '<div class="tumpuk jarak-kecil" id="t-segmen">' +
      (T.transkrip.length ? T.transkrip.map(function (s, i) {
        return '<div class="segmen-sunting" data-seg="' + i + '"><div class="baris">' +
          '<span class="mono kecil-teks">' + jam(s.Waktu_Detik) + '</span>' +
          '<input class="isian tumbuh" data-seg-pembicara value="' + esc(s.Pembicara) + '" aria-label="Pembicara" style="min-height:40px">' +
          '<span class="pil abu">' + esc(s.Bahasa) + ' · ' + esc(s.Sumber) + '</span>' +
          '<button class="tombol kecil bahaya" data-hapus-seg="' + i + '">Hapus</button></div>' +
          '<textarea class="isian kecil" data-seg-teks>' + esc(s.Teks_Transkrip) + '</textarea></div>';
      }).join('') : '<div class="kosong">Belum ada segmen transkrip di server.</div>') + '</div></div></section>' +

      '<section class="kartu"><div class="kepala-kartu"><h2><span class="nomor-bagian">Bagian II</span>Data Notula & Akses</h2></div><div class="badan">' +
      '<label class="lap">Acara / Judul rapat</label><input class="isian" id="t-judul" value="' + esc(F.judul != null ? F.judul : r.Judul_Rapat) + '">' +
      '<label class="lap">Dasar (SK / Surat Undangan)</label><textarea class="isian kecil" id="t-dasar" placeholder="Surat Keputusan Ketua …">' + esc(mVal('dasar')) + '</textarea>' +
      '<div class="grid2"><div><label class="lap">Pukul</label><input class="isian" id="t-pukul" placeholder="10.00 s.d selesai" value="' + esc(mVal('pukul')) + '"></div>' +
      '<div><label class="lap">Tempat</label><input class="isian" id="t-tempat" placeholder="Ruang Sidang …" value="' + esc(mVal('tempat')) + '"></div></div>' +
      '<label class="lap">Peserta rapat (tampil di dokumen NOTULA)</label><textarea class="isian kecil" id="t-peserta-teks" placeholder="1. Para Hakim&#10;2. Pejabat Struktural&#10;3. Pejabat Fungsional&#10;4. Pegawai">' + esc(mVal('peserta')) + '</textarea>' +
      '<div class="grid2"><div><label class="lap">Kota pengesahan</label><input class="isian" id="t-kota-ttd" placeholder="Palembang" value="' + esc(mVal('kotaTtd')) + '"></div>' +
      '<div><label class="lap">Tanggal pengesahan (TTD)</label><input class="isian" type="date" id="t-tgl-ttd" value="' + esc(mVal('tanggalTtd')) + '"></div></div>' +
      '<div class="grid2"><div><label class="lap">Jabatan pimpinan (TTD kanan)</label><input class="isian" id="t-pimpinan-jabatan" placeholder="Ketua PTUN Palembang" value="' + esc(mVal('pimpinanJabatan')) + '"></div>' +
      '<div><label class="lap">Nama pimpinan (TTD kanan)</label><input class="isian" id="t-pimpinan-nama" placeholder="Nama lengkap & gelar" value="' + esc(mVal('pimpinanNama')) + '"></div></div>' +
      '<label class="lap">Nama notulis (TTD kiri)</label><input class="isian" id="t-notulis-nama" placeholder="Nama lengkap & gelar" value="' + esc(mVal('notulisNama')) + '">' +
      '<label class="lap">Agenda</label><textarea class="isian kecil" id="t-agenda">' + esc(F.agenda != null ? F.agenda : (r.Agenda || '')) + '</textarea>' +
      '<label class="lap">Hak akses di aplikasi</label><select class="isian" id="t-akses-mode">' +
      '<option value="tertentu"' + (r.Akses_Peserta !== 'ALL' ? ' selected' : '') + '>Peserta tertentu</option>' +
      '<option value="ALL"' + (r.Akses_Peserta === 'ALL' ? ' selected' : '') + '>Semua pengguna</option></select>' +
      '<div class="centang-daftar" id="t-peserta"' + (r.Akses_Peserta === 'ALL' ? ' hidden' : '') + '>' +
      S.pengguna.filter(function (u) { return u.UserID !== r.Dibuat_Oleh && benar(u.Status); }).map(function (u) {
        var ada = (r.Akses_Peserta || '').split(',').indexOf(u.UserID) >= 0;
        return '<label><input type="checkbox" value="' + esc(u.UserID) + '"' + (ada ? ' checked' : '') + '><span>' + esc(u.Nama_Lengkap) + '</span></label>';
      }).join('') + '</div>' +
      '<button class="tombol jarak" id="t-simpan-data">Simpan data notula dan akses</button></div></section></div>' +

      '<div class="tumpuk"><section class="kartu"><div class="kepala-kartu"><h2><span class="nomor-bagian">Draf AI</span>Saran, bukan keputusan</h2></div>' +
      '<div class="badan"><p class="kecil-teks samar">Draf dibuat hanya saat Anda menekan tombol. Bila penyedia AI belum aktif, seluruh alur manual di bawah tetap jalan.</p>' +
      '<button class="tombol gelap jarak-kecil" id="t-buat-draf" style="width:100%">Buat Draf AI</button>' +
      '<div id="t-draf" class="jarak-kecil"></div></div></section>' +

      '<section class="kartu"><div class="kepala-kartu"><h2><span class="nomor-bagian">Bagian III</span>Isi Notula (Jalannya Rapat)</h2></div><div class="badan">' +
      '<label class="lap">Jalannya Rapat</label><textarea class="isian" id="t-ringkasan" style="min-height:240px" placeholder="1. PEMBUKAAN:&#10;Pimpinan rapat...&#10;&gt; Panitera ...&#10;2. PENGARAHAN ...&#10;• Poin utama&#10;- Sub-poin rincian&#10;3. PENUTUP">' + esc(F.ringkasan != null ? F.ringkasan : (r.Ringkasan || '')) + '</textarea>' +
      '<p class="bantuan">Format otomatis di Word/PDF: awali <code>1. JUDUL</code> untuk poin utama, <code>A. SUB BAGIAN</code> untuk sub-bagian, <code>• </code> atau <code>▪ </code> untuk bullet utama, <code>- </code> untuk sub-bullet, dan <code>&gt; </code> untuk panah (➢).</p>' +
      '<label class="lap">Poin keputusan (opsional)</label><textarea class="isian" id="t-keputusan" placeholder="Satu keputusan per baris">' + esc(F.keputusan != null ? F.keputusan : (r.Poin_Keputusan || '')) + '</textarea>' +
      '<p class="bantuan">Hanya yang benar-benar disepakati, bukan usulan. Kosongkan jika sudah tergabung di Jalannya Rapat.</p>' +
      '<button class="tombol utama jarak" id="t-simpan-notulen" style="width:100%">Simpan Isi Notula dan Keputusan</button></div></section>' +

      '<section class="kartu"><div class="kepala-kartu"><h2><span class="nomor-bagian">Bagian IV</span>Tindak Lanjut</h2>' +
      '<button class="tombol kecil" id="t-tambah-tugas">+ Manual</button></div><div class="badan">' +
      '<div id="t-tugas">' + (T.tugas.length ? T.tugas.map(kartuTugasSunting).join('') :
        '<div class="kosong">Belum ada tindak lanjut.</div>') + '</div>' +
      '<button class="tombol utama jarak" id="t-simpan-tugas" style="width:100%">Simpan Tindak Lanjut</button>' +
      '</div></section></div></div></div>', '');
    pasangTinjau(pembicara);
    if (T.draf) gambarDraf();
  }
  function simpanRapatUbah(field, tombol, sesudah) {
    var T = S.tinjau;
    function kirim(denganDasar) {
      var d = Object.assign({ RapatID: T.rapat.RapatID }, field);
      if (denganDasar && T.rapat.Diperbarui_Pada) d.dasarDiperbarui = T.rapat.Diperbarui_Pada;
      return Api.call('rapat.ubah', d);
    }
    var jalan = function () {
      return kirim(true).then(function (r) {
        if (r.success) {
          T.rapat = r.data.rapat;
          Data.lupakan('dashboard', 'rapat.list', 'rapat.detail');
          toast('Tersimpan di server.');
          if (sesudah) sesudah();
          return;
        }
        if (r.code === 'KONFLIK') {
          var server = (r.data && r.data.rapat) || {};
          var m = bukaModal('<h2>Data berubah di server</h2><p>Rapat ini diubah pihak lain sejak Anda membukanya' +
            (server.Diperbarui_Pada ? ' (' + esc(server.Diperbarui_Pada) + ')' : '') +
            '. Tidak ada penggabungan otomatis untuk teks notulen — pilih salah satu.</p>' +
            '<div class="kaki-modal"><button class="tombol" data-server>Ambil versi server</button>' +
            '<button class="tombol bahaya" data-timpa>Timpa dengan versi saya</button></div>');
          $('[data-server]', m).onclick = function () {
            tutupModal(); Data.lupakan('rapat.detail'); render();
          };
          $('[data-timpa]', m).onclick = function () {
            tutupModal();
            kirim(false).then(function (r2) {
              if (r2.success) { T.rapat = r2.data.rapat; Data.lupakan('dashboard', 'rapat.list', 'rapat.detail'); toast('Versi Anda tersimpan.'); }
              else galat(r2);
            });
          };
          return;
        }
        galat(r);
      });
    };
    return sibuk(tombol, function () {
      var p = (T._antreSimpan || Promise.resolve()).then(jalan, jalan);
      T._antreSimpan = p.catch(function () {});
      return p;
    });
  }
  function pasangTinjau() {
    var T = S.tinjau, r = T.rapat;
    $('#t-detail').onclick = function () { pergi('detail/' + r.RapatID); };
    $('#t-akses-mode').onchange = function () { $('#t-peserta').hidden = this.value === 'ALL'; };
    $('#t-simpan-transkrip').onclick = function () {
      var ubah = [];
      $$('[data-seg]').forEach(function (k) {
        var s = T.transkrip[Number(k.dataset.seg)];
        var teks = $('[data-seg-teks]', k).value.trim(), siapa = $('[data-seg-pembicara]', k).value.trim();
        if (teks !== s.Teks_Transkrip || siapa !== s.Pembicara) {
          ubah.push({ TranskripID: s.TranskripID || undefined, ID_Klien: s.ID_Klien || undefined,
                      Teks_Transkrip: teks, Pembicara: siapa });
          s.Teks_Transkrip = teks; s.Pembicara = siapa;
        }
      });
      if (!ubah.length) { toast('Tidak ada koreksi yang berubah.'); return; }
      sibuk(this, function () {
        return Api.call('transkrip.ubah', { RapatID: r.RapatID, segmen: ubah }).then(function (x) {
          if (x.success) { Data.lupakan('rapat.detail'); toast(ubah.length + ' segmen terkoreksi di server.'); }
          else galat(x);
        });
      });
    };
    $$('[data-hapus-seg]').forEach(function (b) {
      b.onclick = function () {
        var s = T.transkrip[Number(b.dataset.hapusSeg)];
        konfirmasi('<p>Hapus segmen ' + jam(s.Waktu_Detik) + ' dari <b>' + esc(s.Pembicara) + '</b>?</p>',
          { bahaya: true, ok: 'Hapus segmen' }).then(function (ya) {
            if (!ya) return;
            Api.call('transkrip.hapus', { RapatID: r.RapatID, TranskripID: s.TranskripID }).then(function (x) {
              if (x.success) { T.transkrip.splice(Number(b.dataset.hapusSeg), 1); Data.lupakan('rapat.detail'); gambarTinjau(); }
              else galat(x);
            });
          });
      };
    });
    $('#t-massal').onclick = function () {
      var dari = $('#t-massal-dari').value, ke = $('#t-massal-ke').value.trim();
      if (!ke) { toast('Isi nama pengganti dulu.'); return; }
      sibuk(this, function () {
        return Api.call('transkrip.gantiPembicaraMassal', { RapatID: r.RapatID, dari: dari, ke: ke }).then(function (x) {
          if (x.success) {
            T.transkrip.forEach(function (s) { if (s.Pembicara === dari) s.Pembicara = ke; });
            Data.lupakan('rapat.detail'); toast(((x.data || {}).diubah || 0) + ' segmen diganti labelnya.'); gambarTinjau();
          } else galat(x);
        });
      });
    };
    $('#t-simpan-data').onclick = function () {
      var metaSimpan = {
        dasar: $('#t-dasar').value.trim(),
        pukul: $('#t-pukul').value.trim(),
        tempat: $('#t-tempat').value.trim(),
        peserta: $('#t-peserta-teks').value.trim(),
        kotaTtd: $('#t-kota-ttd').value.trim(),
        tanggalTtd: $('#t-tgl-ttd').value.trim(),
        pimpinanJabatan: $('#t-pimpinan-jabatan').value.trim(),
        pimpinanNama: $('#t-pimpinan-nama').value.trim(),
        notulisNama: $('#t-notulis-nama').value.trim()
      };
      simpanRapatUbah({ Judul_Rapat: $('#t-judul').value.trim(), Agenda: $('#t-agenda').value.trim(),
        Meta_Notula_JSON: JSON.stringify(metaSimpan),
        Akses_Peserta: $('#t-akses-mode').value === 'ALL' ? 'ALL'
          : $$('#t-peserta input:checked').map(function (x) { return x.value; }).join(',') }, this);
    };
    $('#t-simpan-notulen').onclick = function () {
      simpanRapatUbah({ Ringkasan: $('#t-ringkasan').value.trim(),
                        Poin_Keputusan: $('#t-keputusan').value.trim() }, this);
    };
    $('#t-tambah-tugas').onclick = function () {
      bacaKartuTugas();
      T.tugas.push({ ID_Klien: Lokal.uuid(), Deskripsi_Tugas: '', Penanggung_Jawab: '',
                     Penanggung_Jawab_Teks: '', Tenggat_Waktu: '', Status_Tugas: 'Belum Mulai', Sumber: 'Manual' });
      gambarUlangTugas();
    };
    pasangKartuTugas();
    $('#t-simpan-tugas').onclick = function () {
      bacaKartuTugas();
      var kirim = T.tugas.filter(function (t) { return (t.Deskripsi_Tugas || '').trim(); }).map(function (t) {
        return { ActionItemID: t.ActionItemID || undefined, ID_Klien: t.ID_Klien || Lokal.uuid(),
                 Deskripsi_Tugas: t.Deskripsi_Tugas, Penanggung_Jawab: t.Penanggung_Jawab || '',
                 Penanggung_Jawab_Teks: t.Penanggung_Jawab_Teks || '', Tenggat_Waktu: t.Tenggat_Waktu || '',
                 Status_Tugas: t.Status_Tugas || 'Belum Mulai', Sumber: t.Sumber || 'Manual' };
      });
      if (!kirim.length) { toast('Belum ada tindak lanjut berdeskripsi.'); return; }
      sibuk(this, function () {
        return Api.call('tugas.simpan', { RapatID: r.RapatID, tugas: kirim }).then(function (x) {
          if (x.success) {
            T.tugas = (x.data.tugas || kirim).map(function (t) { return Object.assign({}, t); });
            Data.lupakan('dashboard', 'rapat.detail', 'tugas.list');
            toast('Tindak lanjut tersimpan di server.'); gambarUlangTugas();
          } else galat(x);
        });
      });
    };
    $('#t-buat-draf').onclick = function () {
      var tombol = this;
      var ada = $('#t-ringkasan').value.trim() || $('#t-keputusan').value.trim();
      var jalan = function () {
        $('#t-draf').innerHTML = '<div class="memuat">AI menyusun draf dari transkrip… Transkrip panjang dipecah server per rentang waktu.</div>';
        return Api.call('ai.drafNotulen', { RapatID: r.RapatID }).then(function (x) {
          if (!x.success) {
            $('#t-draf').innerHTML = '<div class="pesan">' + esc(x.message || 'Draf AI gagal.') +
              '<br>Alur manual tetap terbuka di bawah.</div>';
            return;
          }
          T.draf = x.data.draf || {};
          T.drafInfo = { penyedia: x.data.penyedia || '', model: x.data.model || '' };
          gambarDraf();
        });
      };
      if (T.draf && ada) {
        konfirmasi('<p>Membuat draf ulang tidak menghapus suntingan Anda, tetapi draf saran yang tampil akan diganti. Lanjutkan?</p>',
          { ok: 'Buat draf ulang' }).then(function (ya) { if (ya) sibuk(tombol, jalan); });
      } else sibuk(tombol, jalan);
    };
  }
  function gambarUlangTugas() {
    $('#t-tugas').innerHTML = S.tinjau.tugas.length ? S.tinjau.tugas.map(kartuTugasSunting).join('')
      : '<div class="kosong">Belum ada tindak lanjut.</div>';
    pasangKartuTugas();
  }
  function pasangKartuTugas() {
    $$('[data-hapus-tugas]').forEach(function (b) {
      b.onclick = function () {
        bacaKartuTugas();
        var i = Number(b.dataset.hapusTugas), t = S.tinjau.tugas[i];
        var lepas = function () { S.tinjau.tugas.splice(i, 1); gambarUlangTugas(); };
        if (!t.ActionItemID) { lepas(); return; }
        konfirmasi('<p>Hapus tindak lanjut ini dari server?</p>', { bahaya: true, ok: 'Hapus' }).then(function (ya) {
          if (ya) Api.call('tugas.hapus', { ActionItemID: t.ActionItemID }).then(function (x) {
            if (x.success) { Data.lupakan('dashboard', 'rapat.detail', 'tugas.list'); lepas(); } else galat(x);
          });
        });
      };
    });
  }
  function gambarDraf() {
    var T = S.tinjau, d = T.draf || {};
    var keputusan = d.keputusan || [], items = d.actionItems || [];
    $('#t-draf').innerHTML =
      '<p class="bantuan">Draf dari ' + esc(T.drafInfo.penyedia || 'penyedia AI') +
      (T.drafInfo.model ? ' · ' + esc(T.drafInfo.model) : '') + '. Belum tersimpan apa pun.</p>' +
      (d.ringkasan ? '<div class="bagian-draf jarak-kecil" id="draf-ringkasan"><b>Ringkasan saran</b>' +
        '<textarea class="isian kecil jarak-kecil" id="draf-ringkasan-teks">' + esc(d.ringkasan) + '</textarea>' +
        '<div class="baris jarak-kecil"><button class="tombol kecil utama" id="draf-terima-ringkasan">Terima ringkasan</button>' +
        '<button class="tombol kecil" id="draf-buang-ringkasan">Buang</button></div></div>' : '') +
      (keputusan.length ? '<div class="bagian-draf"><b>Keputusan saran</b>' + keputusan.map(function (k, i) {
          return '<label class="terima jarak-kecil" style="align-items:flex-start"><input type="checkbox" data-draf-kp="' + i + '" checked>' +
            '<textarea class="isian kecil tumbuh" data-draf-kp-teks="' + i + '">' + esc(k) + '</textarea></label>';
        }).join('') + '<button class="tombol kecil utama jarak-kecil" id="draf-terima-kp">Masukkan keputusan terpilih</button></div>' : '') +
      (items.length ? '<div class="bagian-draf"><b>Tindak lanjut saran</b>' + items.map(function (t, i) {
          return '<div class="tugas-draf"><label class="terima"><input type="checkbox" data-draf-tg="' + i + '" checked> Ambil tindak lanjut ini</label>' +
            '<p class="jarak-kecil"><b>' + esc(t.Deskripsi_Tugas) + '</b></p><div class="meta">' +
            esc(namaUser(t.Penanggung_Jawab) || t.Penanggung_Jawab_Teks || 'Penanggung jawab belum ditentukan') +
            (t.Tenggat_Waktu ? ' · tenggat ' + esc(tanggalId(t.Tenggat_Waktu)) : ' · tenggat tidak disebut') + '</div></div>';
        }).join('') + '<button class="tombol kecil utama jarak-kecil" id="draf-terima-tg">Masukkan tindak lanjut terpilih</button></div>' : '') +
      (!d.ringkasan && !keputusan.length && !items.length
        ? '<div class="pesan">AI tidak menemukan bahan yang cukup dari transkrip. Isi manual di bawah.</div>' : '');
    var tr = $('#draf-terima-ringkasan');
    if (tr) tr.onclick = function () {
      $('#t-ringkasan').value = $('#draf-ringkasan-teks').value;
      $('#draf-ringkasan').innerHTML = '<p class="bantuan">Ringkasan saran masuk ke formulir notulen — belum tersimpan sampai Anda menekan Simpan.</p>';
    };
    var br = $('#draf-buang-ringkasan');
    if (br) br.onclick = function () { $('#draf-ringkasan').remove(); };
    var tk = $('#draf-terima-kp');
    if (tk) tk.onclick = function () {
      var terpilih = $$('[data-draf-kp]:checked').map(function (c) {
        return $('[data-draf-kp-teks="' + c.dataset.drafKp + '"]').value.trim();
      }).filter(Boolean);
      var lama = $('#t-keputusan').value.trim();
      $('#t-keputusan').value = (lama ? lama + '\n' : '') + terpilih.join('\n');
      toast(terpilih.length + ' keputusan masuk formulir — belum tersimpan.');
    };
    var tt = $('#draf-terima-tg');
    if (tt) tt.onclick = function () {
      bacaKartuTugas();
      $$('[data-draf-tg]:checked').forEach(function (c) {
        var t = items[Number(c.dataset.drafTg)];
        T.tugas.push({ ID_Klien: t.ID_Klien || Lokal.uuid(), Deskripsi_Tugas: t.Deskripsi_Tugas || '',
          Penanggung_Jawab: t.Penanggung_Jawab || '', Penanggung_Jawab_Teks: t.Penanggung_Jawab_Teks || '',
          Tenggat_Waktu: t.Tenggat_Waktu || '', Status_Tugas: t.Status_Tugas || 'Belum Mulai', Sumber: 'AI' });
      });
      gambarUlangTugas();
      toast('Tindak lanjut saran masuk formulir — periksa penanggung jawab dan tenggat sebelum menyimpan.');
    };
  }

  /* ---------------- register ---------------- */
  function layarRegister(seq) {
    var p = {};
    Object.keys(S.saring).forEach(function (k) { if (S.saring[k]) p[k] = S.saring[k]; });
    return tunggu(Promise.all([Data.ambil('rapat.list', p), sesiPerluPerhatian()]), 'register')
      .then(function (x) {
        if (!masih(seq)) return;
        var r = x[0];
        if (!r.success) { kerangka('<div class="bungkus"><div class="pesan bahaya">' + esc(r.message) + '</div></div>', 'register'); return; }
        var lokal = x[1].filter(function (y) { return !y.sesi.RapatID || y.menunggu > 0; });
        kerangka('<div class="bungkus">' +
          kepala('Register', 'Register Notulen Rapat', 'Hanya rapat yang Anda berhak akses; penyaringan hak ditegakkan server.') +
          '<form class="saringan" id="g-saring">' +
          '<input class="isian cari-kotak" id="g-q" placeholder="Cari judul…" value="' + esc(S.saring.q || '') + '">' +
          '<select class="isian" id="g-status" aria-label="Status"><option value="">Semua status</option>' +
          ['Draft', 'Berlangsung', 'Selesai'].map(function (s) {
            return '<option' + (S.saring.status === s ? ' selected' : '') + '>' + s + '</option>';
          }).join('') + '</select>' +
          '<input class="isian" type="date" id="g-dari" aria-label="Dari tanggal" value="' + esc(S.saring.dari || '') + '" style="width:auto">' +
          '<input class="isian" type="date" id="g-sampai" aria-label="Sampai tanggal" value="' + esc(S.saring.sampai || '') + '" style="width:auto">' +
          '<button class="tombol utama" id="g-terapkan">Saring</button>' +
          '<button type="button" class="tombol" id="g-bersih">Bersihkan</button></form>' +
          (lokal.length ? '<section class="kartu seksi-register"><div class="kepala-kartu"><h2>Belum Tersinkron di Perangkat Ini</h2></div><div class="badan">' +
            lokal.map(function (y) {
              return '<div class="tugas-baris"><div style="flex:1"><div class="judul-t">' + esc(y.sesi.rapat.Judul_Rapat) + '</div>' +
                '<div class="meta">' + y.segmen.length + ' segmen · ' + y.menunggu + ' menunggu · ' + esc(y.sesi.statusLokal) + '</div></div>' +
                '<button class="tombol kecil" data-ke-rekam="' + esc(y.sesi.ID_Klien) + '">Buka sesi</button></div>';
            }).join('') + '</div></section>' : '') +
          '<section class="kartu seksi-register">' + tabelRapat(r.data.rapat || [], false) + '</section></div>', 'register');
        pasangTautanRapat();
        $$('[data-ke-rekam]').forEach(function (b) { b.onclick = function () { pergi('rekam/' + b.dataset.keRekam); }; });
        $('#g-saring').onsubmit = function (e) {
          e.preventDefault();
          S.saring = { q: $('#g-q').value.trim(), status: $('#g-status').value,
                       dari: $('#g-dari').value, sampai: $('#g-sampai').value };
          render();
        };
        $('#g-bersih').onclick = function () { S.saring = {}; render(); };
      });
  }

  /* ---------------- dokumen detail & ekspor (Format Resmi NOTULA Arial) ---------------- */
  function formatJalannyaRapat(teks) {
    var baris = String(teks || '').replace(/\r\n/g, '\n').split('\n');
    var out = [];
    baris.forEach(function (raw) {
      var l = raw.trim();
      if (!l) return;
      var m;
      if ((m = /^(\d+\.)\s+(.+)$/.exec(l))) {
        var isi = m[2];
        var judulTebal = isi === isi.toUpperCase() || /:$/.test(isi) || isi.length <= 90;
        out.push('<p class="nr-bab">' +
          '<span class="nr-no">' + esc(m[1]) + '</span> ' +
          (judulTebal ? '<b>' + esc(isi) + '</b>' : esc(isi)) + '</p>');
      } else if ((m = /^([A-Z]\.)\s+(.+)$/.exec(l))) {
        out.push('<p class="nr-sub"><b>' + esc(m[1]) + ' ' + esc(m[2]) + '</b></p>');
      } else if ((m = /^(?:>|➢)\s+(.+)$/.exec(l))) {
        out.push('<p class="nr-item nr-panah"><span class="nr-simbol">&#10146;</span> ' + esc(m[1]) + '</p>');
      } else if ((m = /^(?:▪|■)\s+(.+)$/.exec(l))) {
        out.push('<p class="nr-item nr-kotak-b"><span class="nr-simbol">&#9642;</span> ' + esc(m[1]) + '</p>');
      } else if ((m = /^(?:•|\*)\s+(.+)$/.exec(l))) {
        out.push('<p class="nr-item nr-bulat"><span class="nr-simbol">&bull;</span> ' + esc(m[1]) + '</p>');
      } else if ((m = /^-\s+(.+)$/.exec(l))) {
        out.push('<p class="nr-item nr-strip"><span class="nr-simbol">-</span> ' + esc(m[1]) + '</p>');
      } else {
        out.push('<p class="nr-para">' + esc(l) + '</p>');
      }
    });
    return out.join('');
  }
  function bangunDokumen(d, sertakanTranskrip, sorot, opsi) {
    opsi = opsi || {};
    var r = d.rapat;
    var meta = bacaMetaNotula(r);
    var keputusan = (r.Poin_Keputusan || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
    var kopBaris = atur('KOP_BARIS').split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
    if (!kopBaris.length) kopBaris = [atur('NAMA_INSTANSI', 'SISTEM PENCATATAN RAPAT').toUpperCase()];
    var kopSub = atur('KOP_SUB').trim() || [atur('FOOTER_ALAMAT'), atur('FOOTER_EMAIL')].filter(Boolean).join(', ');
    var logoSrc = opsi.logoSrc !== undefined ? opsi.logoSrc : atur('KOP_LOGO_DATA');
    var pesertaTeks = meta.peserta;
    if (!pesertaTeks) {
      if (r.Akses_Peserta === 'ALL') pesertaTeks = 'Seluruh pengguna terdaftar';
      else {
        var daftarP = (r.Akses_Peserta || '').split(',').filter(Boolean).map(namaUser);
        pesertaTeks = daftarP.length ? daftarP.map(function (n, idx) { return (idx + 1) + '. ' + n; }).join('\n') : '—';
      }
    }
    var tglTtd = tanggalId(meta.tanggalTtd || r.Tanggal);
    var barisKotaTgl = (meta.kotaTtd ? meta.kotaTtd + ', ' : '') + tglTtd;
    var isiJalannya = r.Ringkasan ? formatJalannyaRapat(r.Ringkasan)
      : '<p class="nr-kosong">Isi jalannya rapat belum disusun. Klik "Sunting / tinjau" untuk menyusun manual atau lewat Draf AI.</p>';

    return '<article class="dokumen notula-resmi">' +
      '<div class="notula-kop">' +
      '<table class="notula-kop-tabel"><tr>' +
      (logoSrc ? '<td class="notula-kop-logo"><img src="' + esc(logoSrc) + '" alt="Logo" width="76"></td>' : '') +
      '<td class="notula-kop-teks">' +
      kopBaris.map(function (b, idx) {
        return '<div class="kop-baris' + (idx === kopBaris.length - 1 ? ' kop-utama' : '') + '">' + esc(b) + '</div>';
      }).join('') +
      (kopSub ? '<div class="kop-sub">' + esc(kopSub).replace(/\n/g, '<br>') + '</div>' : '') +
      '</td>' +
      (logoSrc ? '<td class="notula-kop-imbang">&nbsp;</td>' : '') +
      '</tr></table></div>' +

      '<div class="notula-judul">NOTULA</div>' +

      '<table class="notula-meta">' +
      (meta.dasar ? '<tr><td class="nm-lbl">Dasar</td><td class="nm-sep">:</td><td class="nm-val nm-rata">' + esc(meta.dasar).replace(/\n/g, '<br>') + '</td></tr>' : '') +
      '<tr><td class="nm-lbl">Hari</td><td class="nm-sep">:</td><td class="nm-val">' + esc(hariId(r.Tanggal)) + '</td></tr>' +
      '<tr><td class="nm-lbl">Tanggal</td><td class="nm-sep">:</td><td class="nm-val">' + esc(tanggalId(r.Tanggal)) + '</td></tr>' +
      '<tr><td class="nm-lbl">Pukul</td><td class="nm-sep">:</td><td class="nm-val">' + esc(meta.pukul || '—') + '</td></tr>' +
      '<tr><td class="nm-lbl">Tempat</td><td class="nm-sep">:</td><td class="nm-val">' + esc(meta.tempat || '—') + '</td></tr>' +
      '<tr><td class="nm-lbl">Acara</td><td class="nm-sep">:</td><td class="nm-val">' + esc(r.Judul_Rapat) + '</td></tr>' +
      '<tr><td class="nm-lbl">Peserta Rapat</td><td class="nm-sep">:</td><td class="nm-val">' + esc(pesertaTeks).replace(/\n/g, '<br>') + '</td></tr>' +
      '</table>' +

      '<div class="notula-kotak">JALANNYA RAPAT:</div>' +
      '<div class="notula-isi">' + isiJalannya + '</div>' +

      (keputusan.length ? '<div class="notula-tambahan"><p class="nr-bab"><b>KEPUTUSAN RAPAT:</b></p><ol class="notula-ol">' +
        keputusan.map(function (k) { return '<li>' + esc(k) + '</li>'; }).join('') + '</ol></div>' : '') +

      ((d.tugas || []).length ? '<div class="notula-tambahan"><p class="nr-bab"><b>TINDAK LANJUT:</b></p>' +
        '<table class="notula-tabel-tugas"><thead><tr><th style="width:36px">No.</th><th>Tugas</th><th>Penanggung Jawab</th><th style="width:110px">Tenggat</th><th style="width:95px">Status</th></tr></thead><tbody>' +
        d.tugas.map(function (t, i) {
          return '<tr><td style="text-align:center">' + (i + 1) + '</td><td>' + esc(t.Deskripsi_Tugas) + '</td>' +
            '<td>' + esc(namaUser(t.Penanggung_Jawab) || t.Penanggung_Jawab_Teks || '—') + '</td>' +
            '<td>' + esc(t.Tenggat_Waktu ? tanggalId(t.Tenggat_Waktu) : '—') + '</td><td>' + esc(t.Status_Tugas || 'Belum Mulai') + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '') +

      '<table class="notula-ttd"><tr>' +
      '<td class="ttd-kiri"><div class="ttd-atas">&nbsp;</div><div>Notula</div><div class="ttd-ruang"></div><div>' +
      esc(meta.notulisNama || namaUser(r.Dibuat_Oleh)) + '</div></td>' +
      '<td class="ttd-kanan"><div class="ttd-atas">' + esc(barisKotaTgl) + '</div><div>' +
      esc(meta.pimpinanJabatan || 'Pimpinan Rapat') + '</div><div class="ttd-ruang"></div><div>' +
      esc(meta.pimpinanNama || '........................................') + '</div></td>' +
      '</tr></table>' +

      (sertakanTranskrip ? '<div class="notula-lampiran"><div class="notula-kotak">LAMPIRAN — TRANSKRIP RAPAT</div>' +
        ((d.transkrip || []).length ? d.transkrip.map(function (s, i) {
          var kena = sorot && (s.TranskripID === sorot || String(s.Waktu_Detik) === sorot);
          return '<div class="segmen' + (kena ? ' sorot-segmen' : '') + '"' + (kena ? ' id="segmen-sorot"' : '') + '>' +
            '<span class="no-seg">' + (i + 1) + '</span><span class="waktu">' + jam(s.Waktu_Detik) + '</span><div>' +
            '<div class="siapa">' + esc(s.Pembicara) + '<span class="bahasa-tag">' + esc(s.Bahasa) + ' · ' + esc(s.Sumber) + '</span></div>' +
            '<p class="teks">' + esc(s.Teks_Transkrip) + '</p></div></div>';
        }).join('') : '<p class="nr-kosong">Tidak ada segmen transkrip.</p>') + '</div>' : '') +
      '</article>';
  }
  function buatWordMhtml(judul, bodyHtml, logoData) {
    var gayaWord =
      '@page Section1{size:21cm 29.7cm;margin:1.8cm 2cm 2cm 2.3cm;mso-header-margin:1cm;mso-footer-margin:1cm}' +
      'div.Section1{page:Section1}' +
      'body{font-family:Arial,Helvetica,sans-serif;font-size:11pt;color:#000000;line-height:1.45;margin:0}' +
      '.notula-kop{border-bottom:2.25pt solid #000000;padding-bottom:6pt;margin-bottom:14pt}' +
      '.notula-kop-tabel{width:100%;border-collapse:collapse;border:0}' +
      '.notula-kop-tabel td{border:0;padding:0;vertical-align:middle}' +
      '.notula-kop-logo{width:76pt;text-align:center;padding-right:6pt}' +
      '.notula-kop-imbang{width:28pt}' +
      '.notula-kop-teks{text-align:center}' +
      '.kop-baris{font-family:Arial,sans-serif;font-size:11.5pt;font-weight:bold;line-height:1.22;letter-spacing:0.2pt}' +
      '.kop-baris.kop-utama{font-size:12pt}' +
      '.kop-sub{font-family:Arial,sans-serif;font-size:8.5pt;line-height:1.28;margin-top:2pt}' +
      '.notula-judul{text-align:center;font-weight:bold;font-size:12pt;margin:12pt 0 14pt}' +
      '.notula-meta{width:100%;border-collapse:collapse;border:0;margin-bottom:14pt}' +
      '.notula-meta td{border:0;padding:2pt 2pt;vertical-align:top;font-family:Arial,sans-serif;font-size:11pt;line-height:1.4}' +
      '.nm-lbl{width:105pt}.nm-sep{width:12pt;text-align:center}.nm-rata{text-align:justify}' +
      '.notula-kotak{border:1.5pt solid #000000;padding:6pt 8pt;font-weight:bold;font-size:11pt;margin:14pt 0 12pt}' +
      '.notula-isi p{margin:3pt 0 5pt;font-family:Arial,sans-serif;font-size:11pt;line-height:1.45}' +
      '.nr-bab{margin-top:9pt!important;margin-left:0;text-align:left}' +
      '.nr-sub{margin-top:7pt!important;margin-left:18pt;text-align:left}' +
      '.nr-para{margin-left:18pt;text-indent:24pt;text-align:justify}' +
      '.nr-item{text-align:justify}' +
      '.nr-panah{margin-left:34pt;text-indent:-14pt}' +
      '.nr-bulat{margin-left:36pt;text-indent:-14pt}' +
      '.nr-kotak-b{margin-left:40pt;text-indent:-14pt}' +
      '.nr-strip{margin-left:52pt;text-indent:-12pt}' +
      '.notula-tambahan{margin-top:12pt}' +
      '.notula-ol{margin:4pt 0 8pt 24pt;padding-left:12pt}.notula-ol li{margin-bottom:4pt;text-align:justify}' +
      '.notula-tabel-tugas{width:100%;border-collapse:collapse;margin-top:6pt}' +
      '.notula-tabel-tugas th,.notula-tabel-tugas td{border:0.75pt solid #000000;padding:5pt 6pt;font-family:Arial,sans-serif;font-size:10pt;vertical-align:top}' +
      '.notula-tabel-tugas th{background:#f0f0f0;font-weight:bold;text-align:left}' +
      '.notula-ttd{width:100%;border-collapse:collapse;border:0;margin-top:28pt;page-break-inside:avoid}' +
      '.notula-ttd td{border:0;vertical-align:top;text-align:center;font-family:Arial,sans-serif;font-size:11pt;line-height:1.4}' +
      '.ttd-kiri{width:46%}.ttd-kanan{width:54%}.ttd-ruang{height:58pt}' +
      '.notula-lampiran{page-break-before:always;margin-top:18pt}' +
      '.segmen{border-bottom:0.5pt solid #cccccc;padding:5pt 0}.waktu{font-family:Consolas,monospace;font-size:9.5pt;font-weight:bold;margin-right:6pt}' +
      '.siapa{font-weight:bold;font-size:10pt}.bahasa-tag{font-weight:normal;font-size:8.5pt;color:#555555;margin-left:6pt}.teks{margin:2pt 0 0}';

    var mLogo = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(String(logoData || ''));
    var htmlDoc =
      '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">' +
      '<head><meta charset="utf-8"><title>' + esc(judul) + '</title>' +
      '<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom><w:DoNotOptimizeForBrowser/></w:WordDocument></xml><![endif]-->' +
      '<style>' + gayaWord + '</style></head><body><div class="Section1">' + bodyHtml + '</div></body></html>';

    if (!mLogo) return '\ufeff' + htmlDoc;
    var mime = mLogo[1].toLowerCase();
    var ext = mime.indexOf('png') >= 0 ? 'png' : mime.indexOf('webp') >= 0 ? 'webp' : 'jpg';
    var b64Wrapped = mLogo[2].replace(/.{1,76}/g, '$&\r\n');
    var batas = '----=_NextPart_NOTULA_001';
    return 'MIME-Version: 1.0\r\n' +
      'Content-Type: multipart/related; boundary="' + batas + '"\r\n\r\n' +
      '--' + batas + '\r\n' +
      'Content-Location: file:///C:/notula/index.html\r\n' +
      'Content-Type: text/html; charset="utf-8"\r\n' +
      'Content-Transfer-Encoding: 8bit\r\n\r\n' +
      htmlDoc + '\r\n\r\n' +
      '--' + batas + '\r\n' +
      'Content-Location: file:///C:/notula/logo.' + ext + '\r\n' +
      'Content-Transfer-Encoding: base64\r\n' +
      'Content-Type: ' + mime + '\r\n\r\n' +
      b64Wrapped + '\r\n' +
      '--' + batas + '--\r\n';
  }
  function layarDetail(rapatId, sorot, seq) {
    return tunggu(Data.ambil('rapat.detail', { RapatID: rapatId }), 'register').then(function (r) {
      if (!masih(seq)) return;
      if (!r.success) { kerangka('<div class="bungkus"><div class="pesan bahaya">' + esc(r.message) + '</div></div>', 'register'); return; }
      var d = r.data, rapat = d.rapat;
      var tampilTranskrip = !!sorot;
      kerangka('<div class="bungkus">' +
        kepala('Dokumen Notula', rapat.Judul_Rapat, '') +
        '<div class="baris" style="margin-bottom:16px">' +
        (pemilik(rapat) ? '<button class="tombol utama" id="x-sunting">Sunting / tinjau</button>' : '') +
        '<button class="tombol" id="x-cetak">Cetak / PDF</button>' +
        '<button class="tombol" id="x-word">Unduh Word (.doc)</button>' +
        '<label class="terima"><input type="checkbox" id="x-transkrip"' + (tampilTranskrip ? ' checked' : '') + '> Sertakan lampiran transkrip</label>' +
        (pemilik(rapat) ? '<span style="flex:1"></span><button class="tombol bahaya" id="x-hapus">Hapus rapat</button>' : '') +
        '</div><div id="x-dokumen">' + bangunDokumen(d, tampilTranskrip, sorot) + '</div></div>', 'register');
      var sorotan = $('#segmen-sorot');
      if (sorotan) sorotan.scrollIntoView({ block: 'center' });
      var s = $('#x-sunting'); if (s) s.onclick = function () { pergi('tinjau/' + rapatId); };
      $('#x-transkrip').onchange = function () {
        $('#x-dokumen').innerHTML = bangunDokumen(d, this.checked, sorot);
      };
      $('#x-cetak').onclick = function () {
        var tombol = this;
        sibuk(tombol, function () {
          return Api.call('ekspor.catat', { RapatID: rapatId, format: 'PDF' }).then(function (x) {
            if (!x.success) { galat(x); return; }
            $('#cetak').innerHTML = bangunDokumen(d, $('#x-transkrip').checked, '');
            window.print();
          });
        });
      };
      $('#x-word').onclick = function () {
        sibuk(this, function () {
          return Api.call('ekspor.catat', { RapatID: rapatId, format: 'Word' }).then(function (x) {
            if (!x.success) { galat(x); return; }
            var logoData = atur('KOP_LOGO_DATA');
            var mLogo = /^data:(image\/(?:png|jpeg|jpg|webp));base64,/i.exec(logoData);
            var ext = mLogo ? (mLogo[1].indexOf('png') >= 0 ? 'png' : mLogo[1].indexOf('webp') >= 0 ? 'webp' : 'jpg') : '';
            var bodyHtml = bangunDokumen(d, $('#x-transkrip').checked, '', { logoSrc: mLogo ? 'file:///C:/notula/logo.' + ext : '' });
            var isi = buatWordMhtml(rapat.Judul_Rapat, bodyHtml, logoData);
            var blob = new Blob([isi], { type: 'application/msword;charset=utf-8' });
            var a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = 'Notula-' + rapat.RapatID + '-' +
              rapat.Judul_Rapat.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 60) + '.doc';
            a.click();
            setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
          });
        });
      };
      var h = $('#x-hapus');
      if (h) h.onclick = function () {
        konfirmasi('<p>Pindahkan <b>' + esc(rapat.Judul_Rapat) + '</b> ke rapat terhapus? Admin dapat memulihkannya. ' +
          'Audio lokal di perangkat notulis tidak dapat dihapus server.</p>', { bahaya: true, ok: 'Hapus rapat' })
          .then(function (ya) {
            if (!ya) return;
            Api.call('rapat.hapus', { RapatID: rapatId }, {
              sesudah: [['rapat.list', {}], ['dashboard', {}]]
            }).then(function (x) {
              if (x.success) { toast('Rapat dipindahkan ke terhapus.'); pergi('register'); }
              else galat(x);
            });
          });
      };
    });
  }

  /* ---------------- tugas saya ---------------- */
  function layarTugas(seq) {
    return tunggu(Data.ambil('tugas.list', { saya: true }), 'tugas').then(function (r) {
      if (!masih(seq)) return;
      if (!r.success) { kerangka('<div class="bungkus"><div class="pesan bahaya">' + esc(r.message) + '</div></div>', 'tugas'); return; }
      var daftar = r.data.tugas || [];
      kerangka('<div class="bungkus">' +
        kepala('Tindak Lanjut', 'Tugas Saya', 'Action item atas nama Anda lintas rapat. Status dapat diubah langsung; isi tugas milik notulis rapat.') +
        '<section class="kartu">' + (daftar.length
          ? '<div class="gulir-x"><table class="tabel"><thead><tr><th>No.</th><th>Tugas</th><th>Tenggat</th><th>Status</th></tr></thead><tbody>' +
            daftar.map(function (t, i) {
              return '<tr><td class="no-kolom">' + (i + 1) + '</td>' +
                '<td><b>' + esc(t.Deskripsi_Tugas) + '</b><div class="meta">' +
                '<button class="tautan-judul" style="font-size:12.5px" data-rapat="' + esc(t.RapatID) + '">' + esc(t.Judul_Rapat || t.RapatID) + '</button></div></td>' +
                '<td>' + esc(t.Tenggat_Waktu ? tanggalId(t.Tenggat_Waktu) : '—') + '</td>' +
                '<td><select class="isian" data-status-tugas="' + esc(t.ActionItemID) + '" style="min-height:40px;width:auto">' +
                ['Belum Mulai', 'Berjalan', 'Selesai'].map(function (s) {
                  return '<option' + (t.Status_Tugas === s ? ' selected' : '') + '>' + s + '</option>';
                }).join('') + '</select></td></tr>';
            }).join('') + '</tbody></table></div>'
          : '<div class="kosong">Belum ada tugas atas nama Anda.</div>') + '</section></div>', 'tugas');
      pasangTautanRapat();
      $$('[data-status-tugas]').forEach(function (sel) {
        sel.onchange = function () {
          sel.disabled = true;
          Api.call('tugas.status', { ActionItemID: sel.dataset.statusTugas, Status_Tugas: sel.value }, {
            sesudah: [['dashboard', {}], ['tugas.list', { saya: true }]]
          }).then(function (x) {
            sel.disabled = false;
            if (x.success) { toast('Status tugas tersimpan.'); }
            else { galat(x); render(); }
          });
        };
      });
    });
  }

  /* ---------------- cari & tanya AI ---------------- */
  function layarCari() {
    kerangka('<div class="bungkus">' +
      kepala('Penelusuran Arsip', 'Cari & Tanya AI', 'Server menyaring hak akses lebih dulu, baru mencari. Tanya AI memakai kata kunci dan konteks terbatas — bukan RAG embeddings — dan wajib berujukan.') +
      '<div class="mode-tab"><button id="c-mode-kata" class="' + (S.modeCari === 'kata' ? 'aktif' : '') + '">Kata kunci</button>' +
      '<button id="c-mode-tanya" class="' + (S.modeCari === 'tanya' ? 'aktif' : '') + '">Tanya AI</button></div>' +
      '<form class="tanya-kotak" id="c-form"><input class="isian" id="c-q" autocomplete="off" placeholder="' +
      (S.modeCari === 'kata' ? 'Semua kata harus muncul, mis. jadwal piket' : 'Tanyakan sesuatu dari arsip rapat Anda…') + '">' +
      '<button class="tombol gelap" id="c-kirim">' + (S.modeCari === 'kata' ? 'Cari' : 'Tanya AI') + '</button></form>' +
      '<div id="c-hasil"><div class="kosong">Belum ada penelusuran.</div></div></div>', 'cari');
    $('#c-mode-kata').onclick = function () { S.modeCari = 'kata'; render(); };
    $('#c-mode-tanya').onclick = function () { S.modeCari = 'tanya'; render(); };
    $('#c-form').onsubmit = function (e) {
      e.preventDefault();
      var q = $('#c-q').value.trim(); if (!q) return;
      $('#c-hasil').innerHTML = '<div class="memuat">' + (S.modeCari === 'kata' ? 'Mencari…' : 'AI membaca konteks yang Anda berhak akses…') + '</div>';
      sibuk($('#c-kirim'), function () {
        return S.modeCari === 'kata'
          ? Api.call('cari', { q: q }, { langsung: true }).then(function (r) {
              if (!r.success) { $('#c-hasil').innerHTML = '<div class="pesan bahaya">' + esc(r.message) + '</div>'; return; }
              var hasil = r.data.hasil || [];
              $('#c-hasil').innerHTML = '<section class="kartu"><div class="badan">' + (hasil.length
                ? hasil.map(function (h) {
                    return '<div class="hasil-cari"><button class="tautan-judul" data-rapat="' + esc(h.rapat.RapatID) + '">' +
                      esc(h.rapat.Judul_Rapat) + '</button><div class="meta">' + esc(tanggalId(h.rapat.Tanggal)) +
                      ' · ' + esc(h.rapat.RapatID) + '</div>' +
                      (h.cuplikan || []).map(function (c) {
                        return '<button class="rujukan" data-ke="' + esc(h.rapat.RapatID) + '/' + esc(c.TranskripID || c.Waktu_Detik || '') + '">' +
                          '<span class="stempel">' + esc(c.Waktu_Detik == null ? c.jenis : jam(c.Waktu_Detik)) + '</span>' +
                          '<span>' + esc(c.teks) + '</span></button>';
                      }).join('') + '</div>';
                  }).join('')
                : '<div class="kosong">Tidak ditemukan pada rapat yang Anda berhak akses.</div>') + '</div></section>';
              pasangTautanRapat(); pasangKeSegmen();
            })
          : Api.call('ai.tanya', { pertanyaan: q }).then(function (r) {
              if (!r.success) { $('#c-hasil').innerHTML = '<div class="pesan">' + esc(r.message) + '</div>'; return; }
              var d = r.data;
              $('#c-hasil').innerHTML = '<section class="kartu"><div class="kepala-kartu"><h2>Jawaban AI</h2>' +
                (d.ditemukan ? '<span class="pil hijau">berujukan</span>' : '<span class="pil">tidak ditemukan</span>') +
                '</div><div class="badan"><p class="jawaban">' + esc(d.jawaban || 'Tidak ditemukan dalam arsip yang Anda berhak akses.').replace(/\n/g, '<br>') + '</p>' +
                (d.terpotong ? '<div class="pesan jarak-kecil">Kandidat konteks melebihi batas dan dipotong server; jawaban hanya dari konteks di bawah.</div>' : '') +
                ((d.rujukan || []).length ? '<h3 class="jarak" style="color:var(--hijau-tua)">Rujukan</h3>' +
                  d.rujukan.map(function (x) {
                    return '<button class="rujukan" data-ke="' + esc(x.RapatID) + '/' + esc(x.TranskripID || x.Waktu_Detik || '') + '">' +
                      '<span class="stempel">' + esc(x.Waktu_Detik == null ? x.RapatID : jam(x.Waktu_Detik)) + '</span>' +
                      '<span><b>' + esc(x.Judul_Rapat) + '</b> · ' + esc(tanggalId(x.Tanggal)) +
                      (x.cuplikan ? '<br><span class="samar">' + esc(x.cuplikan) + '</span>' : '') + '</span></button>';
                  }).join('') : '') +
                ((d.konteks || []).length ? '<p class="bantuan jarak"><b>Rapat dijadikan konteks:</b> ' +
                  d.konteks.map(function (x) { return esc(x.Judul_Rapat) + ' (' + esc(tanggalId(x.Tanggal)) + ')'; }).join(' · ') + '</p>' : '') +
                '<p class="bantuan">Pertanyaan dengan kata yang sangat berbeda dari transkrip dapat meleset. Periksa rujukan sebelum memakai jawaban.</p>' +
                '</div></section>';
              pasangKeSegmen();
            });
      });
    };
  }
  function pasangKeSegmen() {
    $$('[data-ke]').forEach(function (b) {
      b.onclick = function () {
        var p = b.dataset.ke.split('/');
        pergi('detail/' + p[0] + (p[1] ? '/' + p[1] : ''));
      };
    });
  }

  /* ---------------- tata kelola (Admin) ---------------- */
  function layarAdmin(seq) {
    if (!S.me || S.me.Role !== 'Admin') {
      kerangka('<div class="bungkus"><div class="pesan">Tata kelola khusus Admin. Penegakannya di server pada setiap action.</div></div>', '');
      return;
    }
    /* Empat baca pada tik yang sama = satu batch, satu perjalanan. */
    return tunggu(Promise.all([
      Data.ambil('user.list', {}), Data.ambil('pengaturan.list', {}),
      Data.ambil('audit.list', { halaman: 1, perHalaman: 50 }),
      Data.ambil('rapat.list', { terhapus: true })
    ]), 'admin').then(function (x) {
      if (!masih(seq)) return;
      var gagal = x.filter(function (r) { return !r.success; })[0];
      if (gagal) { kerangka('<div class="bungkus"><div class="pesan bahaya">' + esc(gagal.message) + '</div></div>', 'admin'); return; }
      S.admin = { pengguna: x[0].data.pengguna || [], pengaturan: x[1].data.pengaturan || {},
                  audit: x[2].data, terhapus: x[3].data.rapat || [], halamanAudit: 1, aksiAudit: '' };
      gambarAdmin();
    });
  }
  function gambarAdmin() {
    var tab = [['pengguna', 'Pengguna'], ['pengaturan', 'Pengaturan'], ['ai', 'Penyedia AI'],
               ['wa', 'WhatsApp'], ['crm', 'CRM & Blast'],
               ['audit', 'Audit Log'], ['terhapus', 'Rapat Terhapus']];
    kerangka('<div class="bungkus">' +
      kepala('Tata Kelola Sistem', 'Tata Kelola', 'Kata sandi, kunci AI, dan rahasia tidak pernah ditampilkan utuh di layar ini.') +
      '<div class="tab-baris">' + tab.map(function (t) {
        return '<button data-tab="' + t[0] + '" class="' + (S.tabAdmin === t[0] ? 'aktif' : '') + '">' + t[1] + '</button>';
      }).join('') + '</div><div id="a-isi" class="jarak"></div></div>', 'admin');
    $$('[data-tab]').forEach(function (b) {
      b.onclick = function () { S.tabAdmin = b.dataset.tab; gambarAdmin(); };
    });
    ({ pengguna: adminPengguna, pengaturan: adminPengaturan, ai: adminAi,
       wa: adminWa, crm: adminCrm,
       audit: adminAudit, terhapus: adminTerhapus })[S.tabAdmin]();
  }
  function adminPengguna() {
    var daftar = S.admin.pengguna;
    $('#a-isi').innerHTML = '<div class="kolom2" style="margin-top:0">' +
      '<section class="kartu"><div class="kepala-kartu"><h2>Register Pengguna Terdaftar</h2></div>' +
      '<div class="gulir-x"><table class="tabel"><thead><tr><th>No.</th><th>Pengguna</th><th>Peran</th><th>Status</th><th></th></tr></thead><tbody>' +
      daftar.map(function (u, i) {
        return '<tr><td class="no-kolom">' + (i + 1) + '</td><td><b>' + esc(u.Nama_Lengkap) + '</b>' +
          '<div class="meta mono">' + esc(u.Username) + ' · ' + esc(u.UserID) + '</div>' +
          (u.Email ? '<div class="meta">' + esc(u.Email) + '</div>' : '') +
          (u.No_WA ? '<div class="meta">WA ' + esc(u.No_WA) + '</div>' : '') + '</td>' +
          '<td>' + esc(u.Role) + '</td><td><span class="pil ' + (benar(u.Status) ? 'hijau' : 'abu') + '">' +
          (benar(u.Status) ? 'Aktif' : 'Nonaktif') + '</span></td>' +
          '<td><div class="baris"><button class="tombol kecil" data-ubah-user="' + esc(u.UserID) + '">Ubah</button>' +
          '<button class="tombol kecil" data-reset="' + esc(u.UserID) + '">Reset sandi</button>' +
          (benar(u.Status) ? '<button class="tombol kecil bahaya" data-nonaktif="' + esc(u.UserID) + '">Nonaktifkan</button>' : '') +
          '</div></td></tr>';
      }).join('') + '</tbody></table></div></section>' +
      '<section class="kartu"><div class="kepala-kartu"><h2 id="a-user-judul">Tambah Pengguna</h2></div><div class="badan">' +
      '<form id="a-form-user"><input type="hidden" id="a-user-id">' +
      '<label class="lap">Nama lengkap</label><input class="isian" id="a-user-nama" required>' +
      '<label class="lap">Nama pengguna</label><input class="isian" id="a-user-username" required autocomplete="off">' +
      '<div class="grid2"><div><label class="lap">Peran</label><select class="isian" id="a-user-role">' +
      '<option>Admin</option><option>Notulis</option><option selected>Peserta</option></select></div>' +
      '<div><label class="lap">Status</label><select class="isian" id="a-user-status">' +
      '<option value="TRUE">Aktif</option><option value="FALSE">Nonaktif</option></select></div></div>' +
      '<label class="lap">No. WhatsApp <span class="samar">(opsional)</span></label>' +
      '<input class="isian" id="a-user-wa" type="tel" inputmode="tel" autocomplete="off" placeholder="081234567890">' +
      '<p class="bantuan">Format 08… atau +62…, dinormalkan server menjadi 08…. Kosongkan agar pengguna ini ' +
      'tidak menerima notifikasi WA transaksional. Nomor hanya tampil di register Admin ini.</p>' +
      '<label class="lap">Email Google <span class="samar">(opsional, untuk Masuk dengan Google OAuth 2.0)</span></label>' +
      '<input class="isian" id="a-user-email" type="email" autocomplete="off" placeholder="nama@gmail.com">' +
      '<p class="bantuan">Hanya email yang terdaftar di sini yang diizinkan masuk lewat tombol Google.</p>' +
      '<label class="lap">Kata sandi <span class="samar">(min. 8 karakter; pengguna baru, kosongkan saat mengubah)</span></label>' +
      '<input class="isian" id="a-user-sandi" type="password" autocomplete="new-password">' +
      '<div class="baris jarak"><button class="tombol utama" id="a-user-simpan">Simpan pengguna</button>' +
      '<button type="button" class="tombol" id="a-user-batal">Bersihkan</button></div></form></div></section></div>';
    var bersih = function () {
      $('#a-form-user').reset(); $('#a-user-id').value = ''; $('#a-user-judul').textContent = 'Tambah Pengguna';
    };
    $('#a-user-batal').onclick = bersih;
    $$('[data-ubah-user]').forEach(function (b) {
      b.onclick = function () {
        var u = daftar.filter(function (x) { return x.UserID === b.dataset.ubahUser; })[0];
        $('#a-user-id').value = u.UserID; $('#a-user-nama').value = u.Nama_Lengkap;
        $('#a-user-username').value = u.Username; $('#a-user-role').value = u.Role;
        $('#a-user-status').value = benar(u.Status) ? 'TRUE' : 'FALSE'; $('#a-user-sandi').value = '';
        $('#a-user-wa').value = u.No_WA || '';
        $('#a-user-email').value = u.Email || '';
        $('#a-user-judul').textContent = 'Ubah ' + u.Nama_Lengkap;
      };
    });
    $$('[data-nonaktif]').forEach(function (b) {
      b.onclick = function () {
        konfirmasi('<p>Nonaktifkan pengguna ini? Sesinya dicabut dan login ditolak.</p>', { bahaya: true, ok: 'Nonaktifkan' })
          .then(function (ya) {
            if (ya) Api.call('user.nonaktifkan', { UserID: b.dataset.nonaktif }, {
              sesudah: muatUntukRute('admin')
            }).then(function (x) {
              if (x.success) { render(); } else galat(x);
            });
          });
      };
    });
    $$('[data-reset]').forEach(function (b) {
      b.onclick = function () {
        var u = daftar.filter(function (x) { return x.UserID === b.dataset.reset; })[0];
        var m = bukaModal('<h2>Reset kata sandi</h2><p>Untuk <b>' + esc(u.Nama_Lengkap) + '</b>. Sesi lamanya dicabut.</p>' +
          '<label class="lap">Kata sandi baru <span class="samar">(min. 8 karakter)</span></label><input class="isian" id="m-sandi" type="password" autocomplete="new-password">' +
          '<div class="kaki-modal"><button class="tombol" data-batal>Batal</button><button class="tombol utama" data-ok>Reset</button></div>');
        $('[data-batal]', m).onclick = tutupModal;
        $('[data-ok]', m).onclick = function () {
          var v = $('#m-sandi').value;
          if (!v) { toast('Isi kata sandi baru.'); return; }
          Api.call('user.resetSandi', { UserID: u.UserID, password: v }).then(function (x) {
            tutupModal(); x.success ? toast('Kata sandi direset.') : galat(x);
          });
        };
      };
    });
    $('#a-form-user').onsubmit = function (e) {
      e.preventDefault();
      var d = { Username: $('#a-user-username').value.trim(), Nama_Lengkap: $('#a-user-nama').value.trim(),
                Role: $('#a-user-role').value, Status: $('#a-user-status').value,
                No_WA: $('#a-user-wa').value.trim(), Email: $('#a-user-email').value.trim() };
      if ($('#a-user-id').value) d.UserID = $('#a-user-id').value;
      if ($('#a-user-sandi').value) d.password = $('#a-user-sandi').value;
      sibuk($('#a-user-simpan'), function () {
        return Api.call('user.simpan', d, { sesudah: muatUntukRute('admin') }).then(function (x) {
          if (x.success) { toast('Pengguna tersimpan.'); render(); }
          else galat(x);
        });
      });
    };
  }
  function adminPengaturan() {
    var p = S.admin.pengaturan;
    function lap(kunci, label, ket, jenis) {
      var tipe = { angka: ' type="number" min="0"', email: ' type="email"',
                   tel: ' type="tel"', url: ' type="url" inputmode="url"' }[jenis] || '';
      return '<label class="lap">' + esc(label) + '</label>' +
        (jenis === 'area' ? '<textarea class="isian kecil" data-atur="' + kunci + '">' + esc(p[kunci] || '') + '</textarea>'
          : '<input class="isian" data-atur="' + kunci + '" value="' + esc(p[kunci] || '') + '"' + tipe + '>') +
        (ket ? '<p class="bantuan">' + esc(ket) + '</p>' : '');
    }
    $('#a-isi').innerHTML = '<section class="kartu"><div class="kepala-kartu"><h2>Pengaturan Aplikasi</h2></div><div class="badan">' +
      '<form id="a-form-atur">' +

      '<h3 class="judul-bagian"><span class="romawi">I.</span>Identitas dan Kop</h3>' +
      '<div class="grid2"><div>' +
      lap('NAMA_APLIKASI', 'Nama aplikasi') +
      lap('TAGLINE_HEADER', 'Tagline kop', 'Kosong = tagline bawaan: ' + TAGLINE_BAWAAN) +
      '</div><div>' +
      lap('NAMA_INSTANSI', 'Nama instansi', 'Kosongkan bila belum diputuskan; kode tidak mengarang nama.') +
      lap('APP_URL', 'Alamat aplikasi (APP_URL)',
        'Alamat publik aplikasi ini, dipakai variabel {link} pada pesan WhatsApp. Hanya http/https.', 'url') +
      '</div></div>' +
      lap('GOOGLE_CLIENT_ID', 'Google OAuth 2.0 Client ID (opsional)',
        'Contoh: 1234567890-xxxx.apps.googleusercontent.com. Kosong = tombol Masuk dengan Google disembunyikan.') +

      '<h3 class="judul-bagian jarak"><span class="romawi">II.</span>Footer</h3>' +
      '<p class="bantuan">Field yang dikosongkan tidak tampil sama sekali di footer. Isi hanya kontak resmi yang sudah dipastikan.</p>' +
      '<div class="grid2"><div>' +
      lap('FOOTER_DESKRIPSI', 'Deskripsi singkat', '', 'area') +
      lap('FOOTER_TELEPON', 'Telepon', '', 'tel') +
      '</div><div>' +
      lap('FOOTER_ALAMAT', 'Alamat', '', 'area') +
      lap('FOOTER_EMAIL', 'Email', '', 'email') +
      '</div></div>' +
      lap('FOOTER_HAK_CIPTA', 'Hak cipta', 'Contoh isian: © 2026 Nama Instansi. Kosong = tidak tampil.') +
      '<label class="lap">Tautan penting <span class="samar" id="a-tautan-jumlah"></span></label>' +
      '<div id="a-tautan" class="tumpuk-kecil"></div>' +
      '<p class="bantuan" id="a-tautan-kosong">Belum ada tautan penting.</p>' +
      '<button type="button" class="tombol kecil jarak-kecil" id="a-tautan-tambah">+ Tambah tautan</button>' +
      '<p class="bantuan">Maksimal 8 tautan, alamat hanya http/https. Tautan dibuka di tab baru.</p>' +

      '<h3 class="judul-bagian jarak"><span class="romawi">III.</span>Kebijakan Rapat</h3>' +
      '<div class="grid2"><div>' +
      '<label class="lap">Bahasa bawaan</label><select class="isian" data-atur="BAHASA_DEFAULT">' +
      '<option value="id-ID"' + (p.BAHASA_DEFAULT !== 'en-US' ? ' selected' : '') + '>Bahasa Indonesia (id-ID)</option>' +
      '<option value="en-US"' + (p.BAHASA_DEFAULT === 'en-US' ? ' selected' : '') + '>English (en-US)</option></select>' +
      '<label class="lap">Mode audio lokal</label><select class="isian" data-atur="IZIN_AUDIO_LOKAL">' +
      '<option value="TRUE"' + (benar(p.IZIN_AUDIO_LOKAL) ? ' selected' : '') + '>Diizinkan kebijakan</option>' +
      '<option value="FALSE"' + (!benar(p.IZIN_AUDIO_LOKAL) ? ' selected' : '') + '>Tidak diizinkan</option></select>' +
      '</div><div>' +
      lap('RETENSI_AUDIO_HARI', 'Retensi audio di perangkat (hari)', 'Lewat batas, aplikasi meminta pengguna menghapus atau mengunduh.', 'angka') +
      lap('HARI_PENGINGAT_TENGGAT', 'Pengingat tenggat (hari sebelum)', '', 'angka') +
      '</div></div>' +
      lap('TEKS_IZIN_REKAM', 'Teks izin perekaman',
        'Harus menyebut suara ke layanan browser, teks ke penyedia AI, dan audio lokal dengan bahasa yang dipahami peserta.', 'area') +

      '<h3 class="judul-bagian jarak"><span class="romawi">IV.</span>Template Dokumen Resmi (NOTULA)</h3>' +
      '<p class="bantuan">Dipakai pada tampilan dokumen, Cetak / PDF, dan Unduh Word (.doc) bergaya surat dinas (font Arial).</p>' +
      '<label class="lap">Logo kop surat (PNG / JPG / WebP)</label>' +
      '<div class="baris" style="align-items:center;gap:14px;flex-wrap:wrap">' +
      '<div id="a-logo-preview" style="width:76px;height:76px;border:1px solid var(--garis);border-radius:4px;background:#fff;display:flex;align-items:center;justify-content:center;overflow:hidden;flex:none">' +
      (p.KOP_LOGO_DATA ? '<img src="' + esc(p.KOP_LOGO_DATA) + '" alt="Logo kop" style="max-width:70px;max-height:70px;object-fit:contain">' : '<span class="samar kecil-teks">Kosong</span>') +
      '</div>' +
      '<div class="tumbuh" style="min-width:220px">' +
      '<input type="file" id="a-logo-file" accept="image/png,image/jpeg,image/webp" class="isian" style="padding:8px">' +
      '<input type="hidden" data-atur="KOP_LOGO_DATA" id="a-logo-data" value="' + esc(p.KOP_LOGO_DATA || '') + '">' +
      '<div class="baris jarak-kecil"><span class="bantuan" id="a-logo-info" style="margin:0">' +
      (p.KOP_LOGO_DATA ? 'Logo tersimpan (' + Math.round(p.KOP_LOGO_DATA.length / 1024) + ' KB).' : 'Otomatis diperkecil ke maks. 180×180 px agar rapi di Word/PDF & ringan di database.') +
      '</span><button type="button" class="tombol kecil bahaya" id="a-logo-hapus"' + (p.KOP_LOGO_DATA ? '' : ' hidden') + '>Hapus logo</button></div>' +
      '</div></div>' +
      '<div class="baris" style="margin-top:12px"><label class="lap tumbuh" style="margin:0">Baris kop surat (satu baris per tingkat instansi, huruf kapital)</label>' +
      '<button type="button" class="tombol kecil" id="a-kop-isi">Isi format kop PTUN Palembang</button></div>' +
      '<textarea class="isian" id="a-kop-baris" data-atur="KOP_BARIS" style="min-height:115px;margin-top:6px" placeholder="Ketik baris kop di sini (teks abu-abu ini hanya contoh, belum tersimpan)…">' + esc(p.KOP_BARIS || '') + '</textarea>' +
      '<p class="bantuan">Bila dikosongkan, kop hanya menampilkan 1 baris Nama Instansi dari Bagian I.</p>' +
      '<label class="lap">Alamat, situs, dan email pada kop surat</label>' +
      '<textarea class="isian kecil" id="a-kop-sub" data-atur="KOP_SUB" placeholder="Ketik alamat, website, dan email kop surat di sini…">' + esc(p.KOP_SUB || '') + '</textarea>' +
      '<div class="grid2"><div>' +
      lap('NOTULA_KOTA', 'Kota pengesahan (tanda tangan)', 'Contoh: Palembang') +
      lap('NOTULA_PIMPINAN_JABATAN', 'Jabatan pimpinan default', 'Contoh: Ketua PTUN Palembang') +
      '</div><div>' +
      lap('NOTULA_PIMPINAN_NAMA', 'Nama pimpinan default', 'Contoh: M. Usahawan, S.H., M.H.') +
      '</div></div>' +

      '<button class="tombol utama jarak" id="a-atur-simpan">Simpan pengaturan</button>' +
      '<p class="bantuan">Tidak ada kunci API atau rahasia di pengaturan ini; kunci AI dan token WhatsApp hanya di Script Properties.</p>' +
      '</form></div></section>';

    function segarkanTautan() {
      var n = $$('.tautan-baris').length;
      $('#a-tautan-tambah').disabled = n >= 8;
      $('#a-tautan-jumlah').textContent = '(' + n + ' dari 8)';
      $('#a-tautan-kosong').hidden = !!n;
    }
    function tambahBarisTautan(t) {
      if ($$('.tautan-baris').length >= 8) return;
      var d = document.createElement('div');
      d.className = 'tautan-baris';
      d.innerHTML = '<input class="isian" data-tautan-label placeholder="Label, mis. Situs Resmi" value="' + esc((t || {}).label || '') + '">' +
        '<input class="isian" data-tautan-url type="url" inputmode="url" placeholder="https://…" value="' + esc((t || {}).url || '') + '">' +
        '<button type="button" class="tombol kecil bahaya" data-hapus-tautan>Hapus</button>';
      $('#a-tautan').appendChild(d);
      $('[data-hapus-tautan]', d).onclick = function () { d.remove(); segarkanTautan(); };
      segarkanTautan();
    }
    daftarTautan(p.FOOTER_TAUTAN_JSON).forEach(tambahBarisTautan);
    segarkanTautan();
    $('#a-tautan-tambah').onclick = function () { tambahBarisTautan(null); };

    function setPreviewLogo(dataUrl) {
      $('#a-logo-data').value = dataUrl || '';
      $('#a-logo-preview').innerHTML = dataUrl
        ? '<img src="' + esc(dataUrl) + '" alt="Logo kop" style="max-width:70px;max-height:70px;object-fit:contain">'
        : '<span class="samar kecil-teks">Kosong</span>';
      $('#a-logo-hapus').hidden = !dataUrl;
      $('#a-logo-info').textContent = dataUrl
        ? 'Logo siap disimpan (' + Math.round(dataUrl.length / 1024) + ' KB). Klik Simpan pengaturan di bawah.'
        : 'Logo dihapus. Klik Simpan pengaturan untuk menyimpan perubahan.';
    }
    function olahLogoFile(file) {
      return new Promise(function (ok, gagal) {
        var fr = new FileReader();
        fr.onload = function () {
          var img = new Image();
          img.onload = function () {
            function renderUkuran(maks, tipe, kualitas) {
              var scale = Math.min(1, maks / Math.max(img.width || 1, img.height || 1));
              var w = Math.max(1, Math.round(img.width * scale));
              var h = Math.max(1, Math.round(img.height * scale));
              var c = document.createElement('canvas');
              c.width = w; c.height = h;
              var ctx2 = c.getContext('2d');
              if (tipe === 'image/jpeg') { ctx2.fillStyle = '#ffffff'; ctx2.fillRect(0, 0, w, h); }
              ctx2.drawImage(img, 0, 0, w, h);
              return c.toDataURL(tipe, kualitas);
            }
            var out = renderUkuran(180, 'image/png');
            if (out.length > 42000) out = renderUkuran(140, 'image/png');
            if (out.length > 42000) out = renderUkuran(180, 'image/jpeg', 0.85);
            if (out.length > 42000) out = renderUkuran(140, 'image/jpeg', 0.78);
            if (out.length > 44000) { gagal(new Error('Gambar terlalu kompleks untuk disimpan. Gunakan logo PNG/JPG sederhana.')); return; }
            ok(out);
          };
          img.onerror = function () { gagal(new Error('File bukan gambar yang valid.')); };
          img.src = fr.result;
        };
        fr.onerror = function () { gagal(new Error('Gagal membaca file gambar.')); };
        fr.readAsDataURL(file);
      });
    }
    $('#a-logo-file').onchange = function () {
      var f = this.files && this.files[0];
      if (!f) return;
      if (!/^image\/(png|jpeg|jpg|webp)$/i.test(f.type)) {
        toast('Hanya mendukung gambar PNG, JPG, atau WebP.');
        this.value = '';
        return;
      }
      olahLogoFile(f).then(function (dataUrl) {
        setPreviewLogo(dataUrl);
      }).catch(function (err) {
        toast((err && err.message) || 'Logo gagal diproses.');
      });
    };
    $('#a-logo-hapus').onclick = function () {
      $('#a-logo-file').value = '';
      setPreviewLogo('');
    };
    var btnKopIsi = $('#a-kop-isi');
    if (btnKopIsi) {
      btnKopIsi.onclick = function () {
        $('#a-kop-baris').value =
          'MAHKAMAH AGUNG REPUBLIK INDONESIA\n' +
          'DIREKTORAT JENDERAL BADAN PERADILAN MILITER\n' +
          'DAN PERADILAN TATA USAHA NEGARA\n' +
          'PENGADILAN TINGGI TATA USAHA NEGARA PALEMBANG\n' +
          'PENGADILAN TATA USAHA NEGARA PALEMBANG';
        $('#a-kop-sub').value =
          'Jalan Jendral Ahmad Yani No. 67 Plaju Palembang, Provinsi Sumatera Selatan 30266,\n' +
          'https://www.ptun-palembang.go.id, ptun.palembang@ptun.org';
        toast('Format kop surat diisikan. Klik Simpan pengaturan di bawah.');
      };
    }

    $('#a-form-atur').onsubmit = function (e) {
      e.preventDefault();
      var d = {};
      $$('[data-atur]').forEach(function (f) { d[f.dataset.atur] = f.value.trim(); });
      var tautan = $$('.tautan-baris').map(function (b) {
        return { label: $('[data-tautan-label]', b).value.trim(), url: $('[data-tautan-url]', b).value.trim() };
      }).filter(function (t) { return t.label || t.url; });
      if (tautan.length > 8 || tautan.some(function (t) { return !t.label || !urlAman(t.url); })) {
        toast('Tautan penting: label wajib diisi dan alamat hanya http/https (maksimal 8).'); return;
      }
      if (d.APP_URL && !urlAman(d.APP_URL)) { toast('Alamat aplikasi hanya http/https.'); return; }
      if (d.FOOTER_EMAIL && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.FOOTER_EMAIL)) {
        toast('Email footer tidak valid.'); return;
      }
      d.FOOTER_TAUTAN_JSON = JSON.stringify(tautan);
      sibuk($('#a-atur-simpan'), function () {
        return Api.call('pengaturan.simpan', { pengaturan: d }).then(function (x) {
          if (!x.success) { galat(x); return; }
          if (!x.data || !x.data.pengaturan) {
            toast('Server tidak mengembalikan pengaturan terbaca ulang; layar tidak diubah. Muat ulang untuk memeriksa.'); return;
          }
          /* Gambar ulang dari respons terbaca ulang server, bukan isian
             formulir — supaya tidak ada sukses semu. */
          S.admin.pengaturan = x.data.pengaturan;
          S.pengaturan = Object.assign({}, S.pengaturan, S.admin.pengaturan);
          Data.lupakan('pengaturan.list', 'dashboard');
          document.title = namaApp(); simpanCachePublik();
          toast('Pengaturan tersimpan dan terbaca ulang dari server.'); gambarAdmin();
        });
      });
    };
  }
  /* ---------------- WhatsApp (Admin) ---------------- */
  function pilAntrean(s) {
    var k = s === 'Terkirim' ? 'hijau' : s === 'Gagal' ? 'merah' : s === 'Batal' ? 'abu' : '';
    return '<span class="pil ' + k + '">' + esc(s || 'Antri') + '</span>';
  }
  function kebijakanWa() {
    return '<div class="pesan"><b>Kebijakan pengiriman.</b> Opt-out CRM hanya mengeluarkan kontak dari ' +
      'blast/broadcast. Notifikasi transaksional ke pengguna berhenti bila No. WA pengguna dikosongkan, ' +
      'saklar global mati, atau event-nya mati. Isi transkrip, ringkasan, keputusan, dan deskripsi tugas ' +
      '<b>tidak pernah dikirim</b> lewat WhatsApp — pesan hanya memuat judul, tanggal/tenggat, dan tautan aplikasi.</div>';
  }
  function adminWa() {
    if (!S.admin.wa) {
      $('#a-isi').innerHTML = '<div class="memuat">Memuat pengaturan WhatsApp…</div>';
      Promise.all([Api.call('wa.pengaturan', {}), Api.call('wa.antrean', {})]).then(function (x) {
        if (!x[0].success) {
          if (S.tabAdmin === 'wa' && $('#a-isi')) {
            $('#a-isi').innerHTML = '<div class="pesan bahaya">' + esc(x[0].message || 'Pengaturan WhatsApp gagal dimuat.') +
              '</div><p class="jarak-kecil"><button class="tombol kecil" id="w-ulang">Coba lagi</button></p>';
            $('#w-ulang').onclick = adminWa;
          }
          return;
        }
        S.admin.wa = x[0].data || {};
        S.admin.antrean = x[1].success ? (x[1].data.antrean || []) : [];
        S.admin.antreanStatus = '';
        if (S.tabAdmin === 'wa' && $('#a-isi')) gambarWa();
      });
      return;
    }
    gambarWa();
  }
  function gambarStatusWa() {
    var w = S.admin.wa, el = $('#w-status'); if (!el) return;
    el.innerHTML =
      '<div class="baris"><span class="pil ' + (benar(w.aktif) ? 'hijau' : 'abu') + '">' +
      (benar(w.aktif) ? 'Notifikasi WA aktif' : 'Notifikasi WA mati') + '</span>' +
      '<span class="pil ' + (w.tokenAda ? 'hijau' : '') + '">' +
      (w.tokenAda ? 'Token Fonnte tersimpan' : 'Token Fonnte belum ada') + '</span>' +
      (w.tokenAda && w.tokenSamar ? '<span class="mono kecil-teks" id="w-token-samar">' + esc(w.tokenSamar) + '</span>' : '') + '</div>' +
      '<p class="bantuan">Saklar global bawaan <b>mati</b>; tidak ada pesan yang terkirim sebelum Admin ' +
      'mengisikan token dan mengaktifkannya sendiri. Token hanya disimpan server di Script Properties, ' +
      'tidak pernah ditampilkan utuh atau disimpan di browser ini.</p>' +
      '<p class="bantuan">Alamat aplikasi untuk {link}: ' +
      (w.appUrl ? '<span class="mono">' + esc(w.appUrl) + '</span>'
        : '<b>belum diisi</b> — isi APP_URL di tab Pengaturan agar tautan pesan tidak kosong.') + '</p>' +
      '<label class="lap">Token Fonnte baru</label>' +
      '<div class="baris"><input class="isian tumbuh" id="w-token" type="password" autocomplete="off" ' +
      'placeholder="' + (w.tokenAda ? 'Isi hanya bila mengganti token' : 'Tempel token Fonnte') + '">' +
      '<button class="tombol utama" id="w-token-simpan">Simpan token</button>' +
      (w.tokenAda ? '<button class="tombol bahaya" id="w-token-hapus">Hapus token</button>' : '') + '</div>';
    $('#w-token-simpan').onclick = function () {
      var nilai = $('#w-token').value.trim();
      $('#w-token').value = '';
      if (!nilai) { toast('Token kosong tidak disimpan.'); return; }
      sibuk(this, function () {
        return Api.call('wa.token', { nilai: nilai }).then(function (x) {
          nilai = '';
          if (!x.success) { galat(x); return; }
          S.admin.wa.tokenAda = !!(x.data || {}).tokenAda;
          S.admin.wa.tokenSamar = (x.data || {}).tokenSamar || '';
          toast('Token tersimpan di server.'); gambarStatusWa();
        });
      });
    };
    var hapus = $('#w-token-hapus');
    if (hapus) hapus.onclick = function () {
      konfirmasi('<p>Hapus token Fonnte dari server? Semua pengiriman WhatsApp berhenti sampai token baru diisi.</p>',
        { bahaya: true, ok: 'Hapus token' }).then(function (ya) {
          if (!ya) return;
          Api.call('wa.token', { nilai: '__HAPUS__' }).then(function (x) {
            if (!x.success) { galat(x); return; }
            S.admin.wa.tokenAda = !!(x.data || {}).tokenAda;
            S.admin.wa.tokenSamar = (x.data || {}).tokenSamar || '';
            toast('Token dihapus.'); gambarStatusWa();
          });
        });
    };
  }
  function gambarAntrean() {
    var el = $('#w-antrean'); if (!el) return;
    var daftar = S.admin.antrean || [];
    el.innerHTML = daftar.length
      ? '<div class="gulir-x"><table class="tabel"><thead><tr><th>Dibuat</th><th>Penerima</th><th>Event</th>' +
        '<th>Pesan</th><th>Status</th><th>Percobaan</th></tr></thead><tbody>' +
        daftar.map(function (a) {
          var pesan = String(a.Pesan || '');
          return '<tr><td class="mono kecil-teks">' + esc(a.DibuatPada || '') + '</td>' +
            '<td><b>' + esc(a.NamaPenerima || '—') + '</b><div class="meta mono">' + esc(a.Tujuan || '') + '</div></td>' +
            '<td class="mono kecil-teks">' + esc(a.Event || a.BlastID || '') + '</td>' +
            '<td class="kecil-teks">' + esc(pesan.length > 140 ? pesan.slice(0, 140) + '…' : pesan) +
            (a.Respon ? '<div class="meta">' + esc(String(a.Respon).slice(0, 140)) + '</div>' : '') + '</td>' +
            '<td>' + pilAntrean(a.Status) + '</td><td>' + esc(a.Percobaan == null ? 0 : a.Percobaan) + '</td></tr>';
        }).join('') + '</tbody></table></div>'
      : '<div class="kosong">Antrean kosong untuk saringan ini.</div>';
  }
  function muatAntrean() {
    var d = S.admin.antreanStatus ? { status: S.admin.antreanStatus } : {};
    return Api.call('wa.antrean', d).then(function (x) {
      if (x.success) { S.admin.antrean = x.data.antrean || []; gambarAntrean(); } else galat(x);
    });
  }
  function gambarWa() {
    var w = S.admin.wa;
    $('#a-isi').innerHTML = '<div class="tumpuk">' + kebijakanWa() +
      '<section class="kartu"><div class="kepala-kartu"><h2><span class="nomor-bagian">Bagian I</span>Status dan Token Fonnte</h2></div>' +
      '<div class="badan" id="w-status"></div></section>' +

      '<section class="kartu"><div class="kepala-kartu"><h2><span class="nomor-bagian">Bagian II</span>Saklar Global dan Matriks Kejadian</h2></div>' +
      '<div class="badan">' +
      '<label class="saklar-baris"><input type="checkbox" id="w-aktif"' + (benar(w.aktif) ? ' checked' : '') + '>' +
      '<span><b>Aktifkan notifikasi WhatsApp</b><small>Bawaan mati. Selama mati, tidak ada notifikasi ' +
      'transaksional yang diantrekan; pesan uji eksplisit di bawah tetap dapat dikirim bila token ada.</small></span></label>' +
      '<div class="tumpuk jarak">' + (w.events || []).map(function (e) {
        return '<div class="event-wa" data-event="' + esc(e.key) + '">' +
          '<div class="baris"><b class="tumbuh">' + esc(e.label || e.key) +
          ' <span class="mono kecil-teks samar">' + esc(e.key) + '</span></b>' +
          '<label class="terima"><input type="checkbox" data-event-aktif' + (e.aktif ? ' checked' : '') + '> Aktif</label></div>' +
          '<label class="lap">Template pesan</label>' +
          '<textarea class="isian kecil" data-event-pesan>' + esc(e.pesan || '') + '</textarea>' +
          '<p class="bantuan">Variabel: ' + (e.vars || []).map(function (v) {
            var s = String(v); return '<span class="kode">' + esc(s.charAt(0) === '{' ? s : '{' + s + '}') + '</span>';
          }).join(' ') + '</p></div>';
      }).join('') + '</div>' +
      '<button class="tombol utama jarak" id="w-simpan">Simpan saklar dan matriks</button>' +
      '<p class="bantuan">Sesudah disimpan, layar digambar ulang dari pengaturan terbaca ulang server.</p>' +
      '</div></section>' +

      '<section class="kartu"><div class="kepala-kartu"><h2><span class="nomor-bagian">Bagian III</span>Uji Kirim</h2></div>' +
      '<div class="badan"><p class="kecil-teks samar">Mengirim satu pesan uji ke nomor yang Anda ketik sendiri di sini. ' +
      'Boleh walau saklar global mati, tetapi token wajib ada.</p>' +
      '<label class="lap">Nomor tujuan uji</label>' +
      '<div class="baris"><input class="isian tumbuh" id="w-uji-nomor" type="tel" inputmode="tel" autocomplete="off" placeholder="081234567890">' +
      '<button class="tombol" id="w-uji">Kirim pesan uji</button></div></div></section>' +

      '<section class="kartu"><div class="kepala-kartu"><h2><span class="nomor-bagian">Bagian IV</span>Antrean Notifikasi Terakhir</h2></div>' +
      '<div class="badan"><div class="baris"><select class="isian" id="w-antrean-status" style="width:auto" aria-label="Status antrean">' +
      ['', 'Antri', 'Terkirim', 'Gagal', 'Batal'].map(function (s) {
        return '<option value="' + s + '"' + (S.admin.antreanStatus === s ? ' selected' : '') + '>' +
          (s || 'Semua status') + '</option>';
      }).join('') + '</select><button class="tombol kecil" id="w-antrean-muat">Muat ulang</button></div></div>' +
      '<div id="w-antrean"></div></section></div>';
    gambarStatusWa();
    gambarAntrean();
    $('#w-simpan').onclick = function () {
      var events = $$('[data-event]').map(function (b) {
        return { key: b.dataset.event, aktif: $('[data-event-aktif]', b).checked,
                 pesan: $('[data-event-pesan]', b).value.trim() };
      });
      if (events.some(function (e) { return e.aktif && !e.pesan; })) {
        toast('Template event yang aktif tidak boleh kosong.'); return;
      }
      sibuk(this, function () {
        return Api.call('wa.simpanPengaturan',
          { aktif: $('#w-aktif').checked ? 'TRUE' : 'FALSE', events: events }).then(function (x) {
            if (!x.success) { galat(x); return; }
            if (!x.data || !x.data.events) {
              toast('Server tidak mengembalikan pengaturan WA terbaca ulang; layar tidak diubah.'); return;
            }
            S.admin.wa = x.data;
            toast('Pengaturan WhatsApp tersimpan dan terbaca ulang dari server.'); gambarWa();
          });
      });
    };
    $('#w-uji').onclick = function () {
      var nomor = $('#w-uji-nomor').value.trim(), tombol = this;
      if (!nomor) { toast('Ketik nomor tujuan uji dulu.'); return; }
      konfirmasi('<p>Kirim <b>satu pesan uji</b> WhatsApp ke <b>' + esc(nomor) + '</b> sekarang?</p>',
        { judul: 'Uji kirim WhatsApp', ok: 'Ya, kirim uji' }).then(function (ya) {
          if (!ya) return;
          sibuk(tombol, function () {
            return Api.call('wa.uji', { nomor: nomor }).then(function (x) {
              if (x.success) { toast('Pesan uji dikirim ke ' + nomor + '.'); return muatAntrean(); }
              galat(x);
            });
          });
        });
    };
    $('#w-antrean-status').onchange = function () { S.admin.antreanStatus = this.value; muatAntrean(); };
    $('#w-antrean-muat').onclick = function () { sibuk(this, muatAntrean); };
  }

  /* ---------------- CRM & blast (Admin) ---------------- */
  function normalSegmen(a) {
    return (a || []).map(function (s) {
      return String(typeof s === 'string' ? s : (s && (s.Segmen || s.nama || s.label)) || '').trim();
    }).filter(Boolean);
  }
  function adminCrm() {
    if (!S.admin.crm) {
      $('#a-isi').innerHTML = '<div class="memuat">Memuat CRM…</div>';
      Promise.all([Api.call('crm.list', {}), Api.call('blast.list', {})]).then(function (x) {
        var gagal = x.filter(function (r) { return !r.success; })[0];
        if (gagal) {
          if (S.tabAdmin === 'crm' && $('#a-isi')) {
            $('#a-isi').innerHTML = '<div class="pesan bahaya">' + esc(gagal.message || 'CRM gagal dimuat.') +
              '</div><p class="jarak-kecil"><button class="tombol kecil" id="crm-ulang">Coba lagi</button></p>';
            $('#crm-ulang').onclick = adminCrm;
          }
          return;
        }
        S.admin.crm = { kontak: x[0].data.kontak || [], segmen: normalSegmen(x[0].data.segmen),
          filter: {}, blast: x[1].data.blast || [], pratinjau: null,
          form: { judul: '', pesan: '', segmen: '', tag: '', statusWA: '', ukuranBatch: '20', jedaDetik: '5' } };
        if (S.tabAdmin === 'crm' && $('#a-isi')) gambarCrm();
      });
      return;
    }
    gambarCrm();
  }
  function gambarCrm() {
    $('#a-isi').innerHTML = '<div class="tumpuk">' + kebijakanWa() +
      '<div id="crm-kontak"></div><div id="crm-blast-form"></div><div id="crm-blast-daftar"></div></div>';
    gambarKontak(); gambarBlastForm(); gambarBlastDaftar();
  }
  function muatKontak() {
    var C = S.admin.crm, d = {};
    Object.keys(C.filter).forEach(function (k) { if (C.filter[k]) d[k] = C.filter[k]; });
    tangkapBlast();
    return Api.call('crm.list', d).then(function (x) {
      if (!x.success) { galat(x); return; }
      var segmenBaru = normalSegmen(x.data.segmen);
      var berubah = JSON.stringify(segmenBaru) !== JSON.stringify(C.segmen);
      C.kontak = x.data.kontak || []; C.segmen = segmenBaru;
      gambarKontak();
      if (berubah) gambarBlastForm();
    });
  }
  function opsiSegmen(terpilih, labelSemua) {
    var daftar = S.admin.crm.segmen.slice();
    if (terpilih && daftar.indexOf(terpilih) < 0) daftar.push(terpilih);
    return '<option value="">' + esc(labelSemua) + '</option>' + daftar.map(function (s) {
      return '<option value="' + esc(s) + '"' + (s === terpilih ? ' selected' : '') + '>' + esc(s) + '</option>';
    }).join('');
  }
  function opsiStatusWa(terpilih) {
    return '<option value="">Semua status WA</option>' + ['Terdaftar', 'Tidak Terdaftar'].map(function (s) {
      return '<option' + (s === terpilih ? ' selected' : '') + '>' + s + '</option>';
    }).join('');
  }
  function gambarKontak() {
    var C = S.admin.crm, el = $('#crm-kontak'); if (!el) return;
    var f = C.filter;
    el.innerHTML = '<section class="kartu"><div class="kepala-kartu">' +
      '<h2><span class="nomor-bagian">Bagian I</span>Kontak CRM</h2>' +
      '<button class="tombol kecil" id="crm-sinkron">Sinkron pengguna</button>' +
      '<button class="tombol kecil" id="crm-validasi">Validasi WA</button>' +
      '<button class="tombol kecil utama" id="crm-tambah">+ Kontak manual</button></div>' +
      '<div class="badan" style="padding-bottom:4px"><form class="saringan" id="crm-saring" style="border:0;padding:0;margin:0">' +
      '<input class="isian cari-kotak" id="crm-cari" placeholder="Cari nama, nomor, email, tag…" value="' + esc(f.cari || '') + '">' +
      '<select class="isian" id="crm-segmen" aria-label="Segmen">' + opsiSegmen(f.segmen || '', 'Semua segmen') + '</select>' +
      '<select class="isian" id="crm-status" aria-label="Status WA">' + opsiStatusWa(f.statusWA || '') + '</select>' +
      '<select class="isian" id="crm-optout" aria-label="Opt-out">' +
      '<option value="">Opt-out: semua</option>' +
      '<option value="YA"' + (f.optOut === 'YA' ? ' selected' : '') + '>Opt-out saja</option>' +
      '<option value="TIDAK"' + (f.optOut === 'TIDAK' ? ' selected' : '') + '>Bukan opt-out</option></select>' +
      '<button class="tombol utama">Saring</button>' +
      '<button type="button" class="tombol" id="crm-bersih">Bersihkan</button></form>' +
      '<p class="bantuan">' + C.kontak.length + ' kontak tampil. Sinkron pengguna tidak menimpa tag, catatan, dan opt-out buatan Admin. ' +
      'Validasi WA memeriksa maksimal 50 kontak tampil dan butuh token Fonnte.</p></div>' +
      (C.kontak.length
        ? '<div class="gulir-x"><table class="tabel"><thead><tr><th>Kontak</th><th>No. WA</th><th>Segmen / Tag</th>' +
          '<th>Status WA</th><th>Opt-out</th><th></th></tr></thead><tbody>' +
          C.kontak.map(function (k) {
            return '<tr><td><b>' + esc(k.Nama) + '</b>' +
              (k.Email ? '<div class="meta">' + esc(k.Email) + '</div>' : '') +
              (k.Catatan ? '<div class="meta">' + esc(k.Catatan) + '</div>' : '') + '</td>' +
              '<td class="mono kecil-teks">' + esc(k.NoWA || '—') + '</td>' +
              '<td>' + esc(k.Segmen || '—') + (k.Tag ? '<div class="meta">' + esc(k.Tag) + '</div>' : '') + '</td>' +
              '<td><span class="pil ' + (k.StatusWA === 'Terdaftar' ? 'hijau' : k.StatusWA ? 'merah' : 'abu') + '">' +
              esc(k.StatusWA || 'Belum dicek') + '</span></td>' +
              '<td>' + (benar(k.OptOut) ? '<span class="pil merah">Opt-out</span>' : '<span class="samar">—</span>') + '</td>' +
              '<td><div class="baris"><button class="tombol kecil" data-ubah-kontak="' + esc(k.KontakID) + '">Ubah</button>' +
              '<button class="tombol kecil" data-interaksi="' + esc(k.KontakID) + '">Interaksi</button>' +
              '<button class="tombol kecil bahaya" data-hapus-kontak="' + esc(k.KontakID) + '">Hapus</button></div></td></tr>';
          }).join('') + '</tbody></table></div>'
        : '<div class="kosong">Tidak ada kontak untuk saringan ini.</div>') + '</section>';
    $('#crm-saring').onsubmit = function (e) {
      e.preventDefault();
      C.filter = { cari: $('#crm-cari').value.trim(), segmen: $('#crm-segmen').value,
                   statusWA: $('#crm-status').value, optOut: $('#crm-optout').value };
      muatKontak();
    };
    $('#crm-bersih').onclick = function () { C.filter = {}; muatKontak(); };
    $('#crm-sinkron').onclick = function () {
      sibuk(this, function () {
        return Api.call('crm.sinkron', {}).then(function (x) {
          if (!x.success) { galat(x); return; }
          var d = x.data || {};
          toast('Sinkron selesai: ' + (d.ditambah || 0) + ' ditambah, ' + (d.diperbarui || 0) +
            ' diperbarui, ' + (d.dilewati || 0) + ' dilewati.');
          return muatKontak();
        });
      });
    };
    $('#crm-validasi').onclick = function () {
      var ids = C.kontak.slice(0, 50).map(function (k) { return k.KontakID; }), tombol = this;
      if (!ids.length) { toast('Tidak ada kontak untuk divalidasi.'); return; }
      konfirmasi('<p>Periksa status WhatsApp <b>' + ids.length + ' kontak</b> yang tampil lewat Fonnte? ' +
        'Tidak ada pesan yang dikirim.</p>', { judul: 'Validasi nomor WA', ok: 'Ya, validasi' }).then(function (ya) {
          if (!ya) return;
          sibuk(tombol, function () {
            return Api.call('crm.validasi', { ids: ids }).then(function (x) {
              if (!x.success) { galat(x); return; }
              var d = x.data || {};
              toast('Validasi: ' + (d.diperiksa || 0) + ' diperiksa, ' + (d.terdaftar || 0) +
                ' terdaftar, ' + (d.tidakTerdaftar || 0) + ' tidak terdaftar.');
              return muatKontak();
            });
          });
        });
    };
    $('#crm-tambah').onclick = function () { modalKontak(null); };
    var cari = function (id) { return C.kontak.filter(function (k) { return k.KontakID === id; })[0]; };
    $$('[data-ubah-kontak]').forEach(function (b) {
      b.onclick = function () { modalKontak(cari(b.dataset.ubahKontak)); };
    });
    $$('[data-interaksi]').forEach(function (b) {
      b.onclick = function () { modalInteraksi(cari(b.dataset.interaksi)); };
    });
    $$('[data-hapus-kontak]').forEach(function (b) {
      b.onclick = function () {
        var k = cari(b.dataset.hapusKontak);
        konfirmasi('<p>Hapus kontak <b>' + esc(k.Nama) + '</b> dari CRM? Pengguna aplikasi dan riwayat rapat tidak ikut terhapus.</p>',
          { bahaya: true, ok: 'Hapus kontak' }).then(function (ya) {
            if (ya) Api.call('crm.hapus', { KontakID: k.KontakID }).then(function (x) {
              if (x.success) { toast('Kontak dihapus.'); muatKontak(); } else galat(x);
            });
          });
      };
    });
  }
  function modalKontak(k) {
    k = k || {};
    var m = bukaModal('<h2>' + (k.KontakID ? 'Ubah Kontak' : 'Kontak Manual') + '</h2>' +
      '<label class="lap">Nama *</label><input class="isian" id="m-k-nama" value="' + esc(k.Nama || '') + '">' +
      '<label class="lap">No. WhatsApp *</label><input class="isian" id="m-k-wa" type="tel" inputmode="tel" ' +
      'placeholder="081234567890" value="' + esc(k.NoWA || '') + '">' +
      '<p class="bantuan">Format 08… atau +62….</p>' +
      '<label class="lap">Email</label><input class="isian" id="m-k-email" type="email" value="' + esc(k.Email || '') + '">' +
      '<div class="grid2"><div><label class="lap">Segmen</label>' +
      '<input class="isian" id="m-k-segmen" value="' + esc(k.Segmen || '') + '" placeholder="mis. Pegawai"></div>' +
      '<div><label class="lap">Tag</label><input class="isian" id="m-k-tag" value="' + esc(k.Tag || '') + '" placeholder="pisahkan koma"></div></div>' +
      '<label class="lap">Catatan</label><textarea class="isian kecil" id="m-k-catatan">' + esc(k.Catatan || '') + '</textarea>' +
      '<label class="centang"><input type="checkbox" id="m-k-optout"' + (benar(k.OptOut) ? ' checked' : '') + '>' +
      '<span>Opt-out blast — kontak ini dikeluarkan dari blast/broadcast (notifikasi transaksional pengguna tidak berubah)</span></label>' +
      '<div id="m-k-galat"></div>' +
      '<div class="kaki-modal"><button class="tombol" data-batal>Batal</button>' +
      '<button class="tombol utama" data-ok>Simpan kontak</button></div>');
    $('[data-batal]', m).onclick = tutupModal;
    $('[data-ok]', m).onclick = function () {
      var nama = $('#m-k-nama').value.trim(), wa = $('#m-k-wa').value.trim(), email = $('#m-k-email').value.trim();
      var galatIsi = !nama ? 'Nama wajib diisi.'
        : !/^(\+?62|0)8\d{7,13}$/.test(wa.replace(/[\s.-]/g, '')) ? 'No. WhatsApp harus format 08… atau +62….'
        : email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? 'Email tidak valid.' : '';
      if (galatIsi) { $('#m-k-galat').innerHTML = '<div class="galat">' + esc(galatIsi) + '</div>'; return; }
      var d = { Nama: nama, NoWA: wa, Email: email, Segmen: $('#m-k-segmen').value.trim(),
                Tag: $('#m-k-tag').value.trim(), Catatan: $('#m-k-catatan').value.trim(),
                OptOut: $('#m-k-optout').checked ? 'YA' : 'TIDAK' };
      if (k.KontakID) d.KontakID = k.KontakID;
      sibuk(this, function () {
        return Api.call('crm.simpan', d).then(function (x) {
          if (!x.success) { galat(x); return; }
          tutupModal(); toast('Kontak tersimpan.'); return muatKontak();
        });
      });
    };
  }
  function modalInteraksi(k) {
    var m = bukaModal('<h2>Interaksi — ' + esc(k.Nama) + '</h2>' +
      '<div id="m-interaksi-daftar"><div class="memuat">Memuat riwayat…</div></div>' +
      '<label class="lap">Catatan interaksi baru</label>' +
      '<textarea class="isian kecil" id="m-i-ringkasan" placeholder="Ringkasan singkat, tanpa isi transkrip rapat"></textarea>' +
      '<label class="lap">Kanal</label><select class="isian" id="m-i-kanal">' +
      '<option>WhatsApp</option><option>Telepon</option><option>Email</option><option>Tatap muka</option><option>Lainnya</option></select>' +
      '<div class="kaki-modal"><button class="tombol" data-batal>Tutup</button>' +
      '<button class="tombol utama" data-ok>Tambah interaksi</button></div>');
    function muat() {
      return Api.call('crm.interaksi', { KontakID: k.KontakID }).then(function (x) {
        var el = $('#m-interaksi-daftar'); if (!el) return;
        if (!x.success) { el.innerHTML = '<div class="pesan bahaya">' + esc(x.message || 'Riwayat gagal dimuat.') + '</div>'; return; }
        var daftar = x.data.interaksi || [];
        el.innerHTML = daftar.length ? daftar.map(function (i) {
          return '<div class="tugas-baris"><div style="flex:1"><div class="judul-t">' + esc(i.Ringkasan || '') + '</div>' +
            '<div class="meta">' + esc(i.Tanggal || '') + (i.Kanal ? ' · ' + esc(i.Kanal) : '') +
            (i.Oleh ? ' · ' + esc(namaUser(i.Oleh) || i.Oleh) : '') + '</div></div></div>';
        }).join('') : '<div class="kosong">Belum ada interaksi tercatat.</div>';
      });
    }
    $('[data-batal]', m).onclick = tutupModal;
    $('[data-ok]', m).onclick = function () {
      var ringkasan = $('#m-i-ringkasan').value.trim();
      if (!ringkasan) { toast('Isi ringkasan interaksi dulu.'); return; }
      sibuk(this, function () {
        return Api.call('crm.interaksiTambah',
          { KontakID: k.KontakID, Ringkasan: ringkasan, Kanal: $('#m-i-kanal').value }).then(function (x) {
            if (!x.success) { galat(x); return; }
            $('#m-i-ringkasan').value = ''; toast('Interaksi tercatat.'); return muat();
          });
      });
    };
    muat();
  }
  function sasaranBlast() {
    var f = S.admin.crm.form, s = {};
    if (f.segmen) s.segmen = f.segmen;
    if (f.tag.trim()) s.tag = f.tag.trim();
    if (f.statusWA) s.statusWA = f.statusWA;
    return s;
  }
  function tangkapBlast() {
    if (!S.admin || !S.admin.crm || !$('#bl-judul')) return;
    S.admin.crm.form = { judul: $('#bl-judul').value, pesan: $('#bl-pesan').value,
      segmen: $('#bl-segmen').value, tag: $('#bl-tag').value, statusWA: $('#bl-status').value,
      ukuranBatch: $('#bl-batch').value, jedaDetik: $('#bl-jeda').value };
  }
  function gambarPratinjau() {
    var C = S.admin.crm, el = $('#bl-pratinjau'); if (!el) return;
    var p = C.pratinjau;
    el.innerHTML = p
      ? '<div class="pesan' + (p.total ? ' ok' : '') + '"><b>Pratinjau server:</b> ' + esc(p.total) +
        ' kontak akan menerima blast ini · ' + esc(p.optOut || 0) + ' opt-out dikecualikan · ' +
        esc(p.tanpaNomor || 0) + ' tanpa nomor.' +
        (p.total ? '' : ' Tidak ada penerima — ubah sasaran lalu pratinjau lagi.') + '</div>'
      : '<p class="bantuan">Pratinjau jumlah penerima dari server wajib sebelum blast dapat dikirim. ' +
        'Mengubah sasaran membatalkan pratinjau.</p>';
    var kirim = $('#bl-kirim');
    if (kirim) kirim.disabled = !(p && p.total > 0);
  }
  function gambarBlastForm() {
    var C = S.admin.crm, f = C.form, el = $('#crm-blast-form'); if (!el) return;
    el.innerHTML = '<section class="kartu"><div class="kepala-kartu">' +
      '<h2><span class="nomor-bagian">Bagian II</span>Blast WhatsApp</h2></div><div class="badan">' +
      '<label class="lap">Judul blast *</label><input class="isian" id="bl-judul" value="' + esc(f.judul) + '">' +
      '<label class="lap">Pesan *</label><textarea class="isian" id="bl-pesan">' + esc(f.pesan) + '</textarea>' +
      '<p class="bantuan">Variabel: <span class="kode">{nama}</span> <span class="kode">{instansi}</span> ' +
      '<span class="kode">{aplikasi}</span> <span class="kode">{link}</span>. Jangan masukkan isi transkrip atau notulen.</p>' +
      '<div class="grid2"><div><label class="lap">Segmen sasaran</label>' +
      '<select class="isian" id="bl-segmen">' + opsiSegmen(f.segmen, 'Semua segmen') + '</select>' +
      '<label class="lap">Status WA sasaran</label>' +
      '<select class="isian" id="bl-status">' + opsiStatusWa(f.statusWA) + '</select></div>' +
      '<div><label class="lap">Tag sasaran</label>' +
      '<input class="isian" id="bl-tag" value="' + esc(f.tag) + '" placeholder="Kosong = semua tag">' +
      '<div class="grid2"><div><label class="lap">Ukuran batch</label><select class="isian" id="bl-batch">' +
      ['10', '20', '50'].map(function (n) {
        return '<option value="' + n + '"' + (String(f.ukuranBatch) === n ? ' selected' : '') + '>' + n + ' pesan</option>';
      }).join('') + '</select></div>' +
      '<div><label class="lap">Jeda antar pesan (detik, 0–60)</label>' +
      '<input class="isian" id="bl-jeda" type="number" min="0" max="60" value="' + esc(f.jedaDetik) + '"></div></div>' +
      '</div></div>' +
      '<div id="bl-pratinjau" class="jarak-kecil"></div>' +
      '<div class="baris jarak"><button class="tombol" id="bl-cek">Pratinjau sasaran</button>' +
      '<button class="tombol gelap" id="bl-kirim" disabled>Kirim blast</button></div>' +
      '</div></section>';
    gambarPratinjau();
    ['#bl-segmen', '#bl-tag', '#bl-status'].forEach(function (id) {
      $(id).addEventListener('input', function () {
        tangkapBlast();
        if (C.pratinjau && C.pratinjau.kunci !== JSON.stringify(sasaranBlast())) {
          C.pratinjau = null; gambarPratinjau();
        }
      });
      $(id).addEventListener('change', function () { $(id).dispatchEvent(new Event('input')); });
    });
    $('#bl-cek').onclick = function () {
      tangkapBlast();
      var sasaran = sasaranBlast();
      sibuk(this, function () {
        return Api.call('blast.pratinjau', { sasaran: sasaran }).then(function (x) {
          if (!x.success) { galat(x); return; }
          C.pratinjau = { total: Number(x.data.total) || 0, optOut: x.data.optOut,
                          tanpaNomor: x.data.tanpaNomor, kunci: JSON.stringify(sasaran) };
          gambarPratinjau();
        });
      });
    };
    $('#bl-kirim').onclick = function () {
      tangkapBlast();
      var tombol = this, sasaran = sasaranBlast();
      if (!C.pratinjau || C.pratinjau.kunci !== JSON.stringify(sasaran)) {
        C.pratinjau = null; gambarPratinjau();
        toast('Pratinjau sasaran dari server wajib sebelum mengirim.'); return;
      }
      if (!C.form.judul.trim() || !C.form.pesan.trim()) { toast('Judul dan pesan blast wajib diisi.'); return; }
      var jeda = Number(C.form.jedaDetik);
      if (!isFinite(jeda) || jeda < 0) { toast('Jeda antar pesan tidak valid.'); return; }
      konfirmasi('<p>Kirim blast <b>' + esc(C.form.judul.trim()) + '</b> ke <b>' + esc(C.pratinjau.total) +
        ' kontak</b> menurut pratinjau server?</p><p class="bantuan">Batch ' + esc(C.form.ukuranBatch) +
        ' pesan, jeda ' + esc(jeda) + ' detik. Kontak opt-out dan tanpa nomor tidak ikut. ' +
        'Pesan yang sudah terkirim tidak dapat ditarik; sisa antrean dapat dihentikan.</p>',
        { judul: 'Konfirmasi blast WhatsApp', ok: 'Ya, kirim ke ' + C.pratinjau.total + ' kontak' }).then(function (ya) {
          if (!ya) return;
          sibuk(tombol, function () {
            return Api.call('blast.buat', { judul: C.form.judul.trim(), pesan: C.form.pesan.trim(),
              sasaran: sasaran, ukuranBatch: Number(C.form.ukuranBatch), jedaDetik: jeda,
              konfirmasi: true }).then(function (x) {
                if (!x.success) { galat(x); return; }
                C.pratinjau = null; C.form.judul = ''; C.form.pesan = '';
                toast('Blast dibuat untuk ' + ((x.data || {}).total == null ? '?' : x.data.total) + ' kontak dan masuk antrean.');
                gambarBlastForm();
                return muatBlast();
              });
          });
        });
    };
  }
  function muatBlast() {
    return Api.call('blast.list', {}).then(function (x) {
      if (x.success) { S.admin.crm.blast = x.data.blast || []; gambarBlastDaftar(); } else galat(x);
    });
  }
  function gambarBlastDaftar() {
    var C = S.admin.crm, el = $('#crm-blast-daftar'); if (!el) return;
    el.innerHTML = '<section class="kartu"><div class="kepala-kartu">' +
      '<h2><span class="nomor-bagian">Bagian III</span>Riwayat Blast</h2>' +
      '<button class="tombol kecil" id="bl-muat">Muat ulang</button></div>' +
      (C.blast.length
        ? '<div class="gulir-x"><table class="tabel"><thead><tr><th>Blast</th><th>Total</th><th>Terkirim / Gagal</th>' +
          '<th>Batch / Jeda</th><th>Status</th><th></th></tr></thead><tbody>' +
          C.blast.map(function (b) {
            return '<tr><td><b>' + esc(b.Judul || b.BlastID) + '</b><div class="meta mono">' +
              esc(b.BlastID || '') + (b.Tanggal ? ' · ' + esc(b.Tanggal) : '') + '</div></td>' +
              '<td>' + esc(b.Total == null ? 0 : b.Total) + '</td>' +
              '<td>' + esc(b.Terkirim == null ? 0 : b.Terkirim) + ' / ' + esc(b.Gagal == null ? 0 : b.Gagal) + '</td>' +
              '<td>' + esc(b.UkuranBatch || '—') + ' / ' + esc(b.JedaDetik == null ? '—' : b.JedaDetik + ' dtk') + '</td>' +
              '<td><span class="pil ' + (b.Status === 'Selesai' ? 'hijau' : b.Status === 'Dihentikan' ? 'abu' : '') + '">' +
              esc(b.Status || 'Berjalan') + '</span></td>' +
              '<td>' + (b.Status === 'Berjalan'
                ? '<button class="tombol kecil bahaya" data-hentikan="' + esc(b.BlastID) + '">Hentikan</button>' : '') +
              '</td></tr>';
          }).join('') + '</tbody></table></div>'
        : '<div class="kosong">Belum ada blast.</div>') + '</section>';
    $('#bl-muat').onclick = function () { sibuk(this, muatBlast); };
    $$('[data-hentikan]').forEach(function (b) {
      b.onclick = function () {
        var blast = C.blast.filter(function (x) { return x.BlastID === b.dataset.hentikan; })[0] || {};
        konfirmasi('<p>Hentikan blast <b>' + esc(blast.Judul || b.dataset.hentikan) + '</b>? ' +
          'Antrean yang belum terkirim dibatalkan; pesan yang sudah terkirim tidak dapat ditarik.</p>',
          { bahaya: true, ok: 'Hentikan blast' }).then(function (ya) {
            if (ya) Api.call('blast.hentikan', { BlastID: b.dataset.hentikan }).then(function (x) {
              if (x.success) { toast('Blast dihentikan.'); muatBlast(); } else galat(x);
            });
          });
      };
    });
  }
  function adminAi() {
    $('#a-isi').innerHTML = '<div id="a-panel-ai"></div>' +
      '<p class="bantuan jarak">Paket gratis dapat memakai data untuk melatih model. Periksa kebijakan data penyedia ' +
      'sebelum mengirim transkrip rapat sungguhan. Tanpa penyedia aktif, alur manual tetap penuh.</p>';
    AiSetup.pasang($('#a-panel-ai'), {
      api: function (aksi, data, op) { return Api.call(aksi, data, op); },
      toast: function (pesan) { toast(pesan); },
      konfirmasi: function (html, op) { return konfirmasi(html, op || {}); },
      saatBerubah: function () { Data.lupakan('dashboard'); }
    });
  }
  function adminAudit() {
    var d = S.admin.audit || { log: [], total: 0 };
    $('#a-isi').innerHTML = '<form class="saringan" id="a-saring-audit">' +
      '<input class="isian cari-kotak" id="a-aksi" placeholder="Saring aksi, mis. RAPAT_HAPUS atau rapat" value="' + esc(S.admin.aksiAudit) + '">' +
      '<button class="tombol utama">Saring</button><span class="samar kecil-teks">' + esc(d.total || 0) + ' catatan · halaman ' + S.admin.halamanAudit + '</span></form>' +
      '<section class="kartu"><div class="gulir-x"><table class="tabel"><thead><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th><th>Objek</th><th>Rincian</th></tr></thead><tbody>' +
      ((d.log || []).length ? d.log.map(function (l) {
        return '<tr><td class="mono kecil-teks">' + esc(l.Waktu) + '</td><td>' + esc(namaUser(l.UserID) || l.UserID) + '</td>' +
          '<td><b>' + esc(l.Aksi) + '</b></td><td>' + esc(l.Objek) + '</td><td>' + esc(l.Rincian) + '</td></tr>';
      }).join('') : '<tr><td colspan="5"><div class="kosong">Tidak ada catatan.</div></td></tr>') +
      '</tbody></table></div></section>' +
      '<div class="baris jarak"><button class="tombol kecil" id="a-audit-sebelum"' + (S.admin.halamanAudit <= 1 ? ' disabled' : '') + '>Sebelumnya</button>' +
      '<button class="tombol kecil" id="a-audit-berikut"' + (S.admin.halamanAudit * 50 >= (d.total || 0) ? ' disabled' : '') + '>Berikutnya</button></div>';
    function muat(halaman) {
      var p = { halaman: halaman, perHalaman: 50 };
      if (S.admin.aksiAudit) p.aksi = S.admin.aksiAudit;
      Data.ambil('audit.list', p).then(function (x) {
        if (x.success) { S.admin.audit = x.data; S.admin.halamanAudit = halaman; adminAudit(); } else galat(x);
      });
    }
    $('#a-saring-audit').onsubmit = function (e) {
      e.preventDefault(); S.admin.aksiAudit = $('#a-aksi').value.trim(); muat(1);
    };
    $('#a-audit-sebelum').onclick = function () { muat(S.admin.halamanAudit - 1); };
    $('#a-audit-berikut').onclick = function () { muat(S.admin.halamanAudit + 1); };
  }
  function adminTerhapus() {
    var daftar = S.admin.terhapus;
    $('#a-isi').innerHTML = '<section class="kartu"><div class="kepala-kartu"><h2>Rapat Terhapus</h2></div>' +
      (daftar.length ? '<div class="gulir-x"><table class="tabel"><thead><tr><th>No.</th><th>Rapat</th><th>Dihapus</th><th></th></tr></thead><tbody>' +
        daftar.map(function (r, i) {
          return '<tr><td class="no-kolom">' + (i + 1) + '</td><td><b>' + esc(r.Judul_Rapat) + '</b>' +
            '<div class="meta mono">' + esc(r.RapatID) + ' · ' + esc(tanggalId(r.Tanggal)) + '</div></td>' +
            '<td>' + esc(namaUser(r.Dihapus_Oleh) || r.Dihapus_Oleh || '—') +
            '<div class="meta mono">' + esc(r.Dihapus_Pada || '') + '</div></td>' +
            '<td><div class="baris"><button class="tombol kecil utama" data-pulih="' + esc(r.RapatID) + '">Pulihkan</button>' +
            '<button class="tombol kecil bahaya" data-permanen="' + esc(r.RapatID) + '">Hapus permanen</button></div></td></tr>';
        }).join('') + '</tbody></table></div>'
        : '<div class="kosong">Tidak ada rapat terhapus.</div>') + '</section>' +
      '<p class="bantuan jarak">Hapus permanen membersihkan transkrip dan tindak lanjut rapat itu. Audio lokal di perangkat notulis tidak dapat dihapus server.</p>';
    $$('[data-pulih]').forEach(function (b) {
      b.onclick = function () {
        sibuk(b, function () {
          return Api.call('rapat.pulih', { RapatID: b.dataset.pulih }, {
            sesudah: muatUntukRute('admin').concat([['dashboard', {}]])
          }).then(function (x) {
            if (x.success) { render(); } else galat(x);
          });
        });
      };
    });
    $$('[data-permanen]').forEach(function (b) {
      b.onclick = function () {
        var r = daftar.filter(function (x) { return x.RapatID === b.dataset.permanen; })[0];
        var m = bukaModal('<h2>Hapus permanen</h2><p>Tindakan ini tidak dapat dibatalkan. Ketik judul rapat persis:</p>' +
          '<p class="jarak-kecil"><b>' + esc(r.Judul_Rapat) + '</b></p>' +
          '<label class="lap">Judul rapat</label><input class="isian" id="m-judul" autocomplete="off">' +
          '<div class="kaki-modal"><button class="tombol" data-batal>Batal</button>' +
          '<button class="tombol bahaya" data-ok disabled>Hapus permanen</button></div>');
        $('#m-judul').oninput = function () { $('[data-ok]', m).disabled = this.value !== r.Judul_Rapat; };
        $('[data-batal]', m).onclick = tutupModal;
        $('[data-ok]', m).onclick = function () {
          Api.call('rapat.hapusPermanen', { RapatID: r.RapatID, konfirmasiJudul: $('#m-judul').value }, {
            sesudah: muatUntukRute('admin').concat([['dashboard', {}]])
          }).then(function (x) {
            tutupModal();
            if (x.success) { toast('Rapat dihapus permanen.'); render(); } else galat(x);
          });
        };
      };
    });
  }

  /* ---------------- akun ---------------- */
  function layarAkun() {
    kerangka('<div class="bungkus">' + kepala('Akun', 'Akun Saya', '') +
      '<div class="kolom2" style="margin-top:0"><section class="kartu"><div class="kepala-kartu"><h2>Profil</h2></div><div class="badan">' +
      '<table class="tabel-meta"><tr><th>Nama</th><td>' + esc(S.me.Nama_Lengkap) + '</td></tr>' +
      '<tr><th>Nama pengguna</th><td>' + esc(S.me.Username) + '</td></tr>' +
      '<tr><th>Peran</th><td>' + esc(S.me.Role) + '</td></tr>' +
      '<tr><th>Nomor pengguna</th><td class="mono">' + esc(S.me.UserID) + '</td></tr></table>' +
      '<button class="tombol bahaya jarak" id="k-keluar">Keluar</button>' +
      '<p class="bantuan">Data lokal terikat pengguna ini. Perangkat bersama dianjurkan memakai mode online saja dan membersihkan data lokal saat keluar.</p>' +
      '</div></section>' +
      '<section class="kartu"><div class="kepala-kartu"><h2>Ganti Kata Sandi</h2></div><div class="badan">' +
      '<form id="k-form"><label class="lap">Kata sandi lama</label>' +
      '<input class="isian" id="k-lama" type="password" autocomplete="current-password" required>' +
      '<label class="lap">Kata sandi baru <span class="samar">(min. 8 karakter)</span></label>' +
      '<input class="isian" id="k-baru" type="password" autocomplete="new-password" required>' +
      '<label class="lap">Ulangi kata sandi baru</label>' +
      '<input class="isian" id="k-ulang" type="password" autocomplete="new-password" required>' +
      '<div id="k-galat"></div><button class="tombol utama jarak" id="k-simpan">Ganti kata sandi</button>' +
      '<p class="bantuan">Sesi lama dicabut server; Anda akan diminta login ulang.</p></form></div></section></div></div>', 'akun');
    $('#k-form').onsubmit = function (e) {
      e.preventDefault();
      if ($('#k-baru').value !== $('#k-ulang').value) {
        $('#k-galat').innerHTML = '<div class="galat">Ulangan kata sandi tidak sama.</div>'; return;
      }
      sibuk($('#k-simpan'), function () {
        return Api.call('auth.gantiSandi', { sandiLama: $('#k-lama').value, sandiBaru: $('#k-baru').value }).then(function (x) {
          if (x.success) akhiriSesi('Kata sandi diganti. Silakan login ulang.');
          else $('#k-galat').innerHTML = '<div class="galat">' + esc(x.message) + '</div>';
        });
      });
    };
    $('#k-keluar').onclick = function () {
      var m = bukaModal('<h2>Keluar</h2><p>Sesi di perangkat ini diakhiri.</p>' +
        '<label class="centang"><input type="checkbox" id="m-bersih"><span>Bersihkan juga draf, antrean, dan audio lokal saya di perangkat ini</span></label>' +
        '<p class="bantuan">Jangan centang bila masih ada sesi belum tersinkron yang Anda perlukan.</p>' +
        '<div class="kaki-modal"><button class="tombol" data-batal>Batal</button><button class="tombol utama" data-ok>Keluar</button></div>');
      $('[data-batal]', m).onclick = tutupModal;
      $('[data-ok]', m).onclick = function () {
        var bersih = $('#m-bersih').checked, uid = S.me.UserID;
        tutupModal();
        Api.call('auth.logout', {}).then(function () {
          return bersih && Lokal.tersedia() ? Lokal.bersihkanPengguna(uid).catch(function () {}) : null;
        }).then(function () { akhiriSesi(''); });
      };
    };
  }

  /* ---------------- router ---------------- */
  function render(pertahankanGulir) {
    var gulirY = pertahankanGulir ? window.scrollY : 0;
    bersihkanMesin();
    tutupModal();
    Data.mulaiLayar();
    var seq = ++S.seq;
    if (!Api.urlSiap()) { layarKonfigurasi(); return; }
    var rute = (location.hash || '#dashboard').slice(1).split('/');
    if (!S.me) { layarLogin(''); return; }
    var p;
    if (rute[0] === 'login' || rute[0] === '' || rute[0] === 'dashboard') p = layarDashboard(seq);
    else if (rute[0] === 'baru') layarBaru();
    else if (rute[0] === 'rekam') p = layarRekam(decodeURIComponent(rute[1] || ''), seq);
    else if (rute[0] === 'tinjau') p = layarTinjau(rute[1], seq);
    else if (rute[0] === 'register') p = layarRegister(seq);
    else if (rute[0] === 'detail') p = layarDetail(rute[1], rute[2] || '', seq);
    else if (rute[0] === 'tugas') p = layarTugas(seq);
    else if (rute[0] === 'cari') layarCari();
    else if (rute[0] === 'admin') p = layarAdmin(seq);
    else if (rute[0] === 'akun') layarAkun();
    else p = layarDashboard(seq);
    if (pertahankanGulir && gulirY > 0) {
      Promise.resolve(p).then(function () {
        if (seq === S.seq) window.scrollTo(0, gulirY);
      });
    }
  }
  Api.saatTidakBerwenang = function (pesan) {
    if (S.me) akhiriSesi(pesan || 'Sesi berakhir. Silakan login ulang.');
  };
  var segarTimer = null;
  function bolehSegarDiam() {
    if (S.mesin || /^#(tinjau|baru|rekam|cari)/.test(location.hash)) return false;
    if ($('#modal') && $('#modal').children.length) return false;
    var aktif = document.activeElement;
    if (aktif && /INPUT|TEXTAREA|SELECT/.test(aktif.tagName)) return false;
    return true;
  }
  Data.saatSegarBerubah = function () {
    /* SWR: data basi yang berubah di latar digambar ulang diam-diam
       (debounce 120 ms, posisi gulir tetap, tidak mengganggu isian/modal). */
    clearTimeout(segarTimer);
    segarTimer = setTimeout(function () {
      if (bolehSegarDiam()) render(true);
    }, 120);
  };
  /* Prefetch niat (gas-scale-turbo2 §4.4): saat kursor/sentuhan/fokus
     mendekati menu atau judul rapat -> ambil data 100-300 ms sebelum klik. */
  var niatTerakhir = {};
  ['mouseover', 'touchstart', 'focusin'].forEach(function (ev) {
    document.addEventListener(ev, function (e) {
      if (!S.me || !e.target || !e.target.closest) return;
      var nav = e.target.closest('[data-nav],[data-nav2]');
      if (nav) {
        var r = nav.dataset.nav || nav.dataset.nav2;
        if (!r || Date.now() - (niatTerakhir['n:' + r] || 0) < 30000) return;
        var muat = muatUntukRute(r);
        if (muat.length) { niatTerakhir['n:' + r] = Date.now(); Data.prefetch(muat, true); }
        return;
      }
      var rpt = e.target.closest('[data-rapat]');
      if (rpt && rpt.dataset.rapat) {
        var id = rpt.dataset.rapat;
        if (Date.now() - (niatTerakhir['r:' + id] || 0) < 30000) return;
        niatTerakhir['r:' + id] = Date.now();
        Data.prefetch([['rapat.detail', { RapatID: id }]], true);
      }
    }, { passive: true });
  });
  window.addEventListener('hashchange', function () { render(false); });
  window.addEventListener('online', function () {
    if (S.mesin) S.mesin.kirimAntrean();
    else toast('Jaringan kembali online.');
  });
  window.addEventListener('offline', function () {
    if (S.mesin) segarkanRekam();
    toast('Offline. Segmen yang sudah jadi teks aman di perangkat ini.');
  });
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function () {});
    });
  }
  muatCachePublik();
  if (!Api.urlSiap()) layarKonfigurasi();
  else if (Api.token()) {
    var bootLama = ambilBootSesi();
    if (bootLama && bootLama.me && bootLama.me.UserID) {
      /* F5 tanpa menunggu (gas-scale-turbo2 §4.3): tampil seketika dari
         sessionStorage lalu revalidasi boot (1 panggilan tunggal) di latar. */
      terapkanBoot(bootLama, true);
      Data.pulihkanSesi(bootLama.me.UserID);
      var kDash = Data.kunci('dashboard', {});
      var dashLamaHash = Data.c[kDash] ? Data.c[kDash].h : 0;
      if (Data.c[kDash]) { Data.c[kDash].basi = false; Data.c[kDash].t = Date.now(); }
      render(false);
      var hashLama = Data.hashData(bootLama);
      Api.call('boot', {}, { langsung: true }).then(function (r) {
        if (!r.success) {
          if (r.code !== 'JARINGAN') akhiriSesi(r.message || 'Sesi berakhir. Silakan login ulang.');
          return;
        }
        var baru = { me: r.data.me, pengaturan: r.data.pengaturan || {}, pengguna: r.data.pengguna || [], versi: r.data.versi || '' };
        var dashBaruHash = r.data.dashboard ? Data.hashData(r.data.dashboard) : dashLamaHash;
        terapkanBoot(r.data, false);
        var berubah = Data.hashData(baru) !== hashLama || (dashBaruHash !== dashLamaHash && Data.dipakai[kDash]);
        if (berubah && bolehSegarDiam()) render(true);
        prefetchPeran();
      });
    } else {
      Api.call('boot', {}, { langsung: true }).then(function (r) {
        if (r.success) { terapkanBoot(r.data, false); render(false); prefetchPeran(); }
        else { Api.simpanToken(''); hapusBootSesi(); layarLogin(r.code === 'JARINGAN' ? r.message : 'Sesi berakhir. Silakan login ulang.'); }
      });
    }
  } else layarLogin('');
})();
