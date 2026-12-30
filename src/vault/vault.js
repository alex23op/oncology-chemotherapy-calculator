// @ts-check – seiful (vault2.js din audit): verificat cu tsconfig.vault.json (etapa 4).
(function () {
  "use strict";
  // ---------------------------------------------------------------------------
  // Onco-Cal: criptarea datelor cu parolă (versiunea 2).
  // - Cheile din localStorage (în afară de preferințele de interfață) sunt ținute
  //   decriptat DOAR în memorie, cât aplicația e deblocată, și scrise criptat
  //   (AES-GCM 256) cu prefixul "ocenc:". Fiecare intrare e legată de numele ei
  //   (date asociate AES-GCM), deci nu poate fi mutată sub altă cheie.
  // - Cheia de date (DEK, aleatoare) stă în "oc_vault", împachetată cu o cheie
  //   derivată din parolă și cu una derivată din codul de recuperare
  //   (PBKDF2-SHA256, 600.000 de iterații pentru seifurile noi).
  // - Datele necriptate găsite în stocare sunt preluate O SINGURĂ DATĂ, la
  //   crearea seifului. După aceea sunt ignorate și șterse (pot fi injectate de
  //   alte pagini locale).
  // - Fișierele (fișier de date, copii zilnice, export) au o cheie proprie,
  //   împachetată de două ori: cu parola și cu codul de recuperare.
  // ---------------------------------------------------------------------------
  var REAL = window.localStorage;
  var PLAIN = { i18nextLng: 1, pdfOrientation: 1, smartNavSettings: 1, theme: 1, oc_vault: 1, oc_lock_minutes: 1 };
  var PFX = "ocenc:", META = "ocmeta";
  var ITER_NEW = 600000, ITER_OLD = 310000;
  var FILE_AAD = "onco-file-v2", SNAP_AAD = "onco-snapshot";
  var te = new TextEncoder(), td = new TextDecoder();
  var mem = new Map();
  var unlocked = false, DEK = null, DEKRAW = null, PASS = null, FILEKEY = null, FILESALT = null, FILEITER = ITER_NEW, RFK = null, VAULT = null;
  var meta = { migrated: false, aad: false };
  var keyCache = {};
  var chains = {};
  var pending = new Set();
  var lastActivity = Date.now();
  var quotaWarned = false;
  var bc = null;
  try { bc = new BroadcastChannel("oncocal-vault"); } catch (e) {}

  function b64(u8) {
    var s = "";
    for (var i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function ub64(s) {
    var b = atob(s), u = new Uint8Array(b.length);
    for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    return u;
  }
  function rnd(n) { return crypto.getRandomValues(new Uint8Array(n)); }
  function deriveKey(pass, salt, iter) {
    return crypto.subtle.importKey("raw", te.encode(pass), "PBKDF2", false, ["deriveKey"]).then(function (base) {
      return crypto.subtle.deriveKey({ name: "PBKDF2", salt: salt, iterations: iter || ITER_NEW, hash: "SHA-256" }, base,
        { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    });
  }
  function importRaw(raw) { return crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]); }
  function deflate(u8) {
    if (!window.CompressionStream) return Promise.resolve(u8);
    var st = new Blob([u8]).stream().pipeThrough(new CompressionStream("deflate-raw"));
    return new Response(st).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }
  function inflate(u8) {
    var st = new Blob([u8]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Response(st).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }
  function gcm(iv, aad) { var p = { name: "AES-GCM", iv: iv }; if (aad) p.additionalData = te.encode(aad); return p; }
  function encBytes(key, u8, compress, aad) {
    var iv = rnd(12);
    return (compress ? deflate(u8) : Promise.resolve(u8)).then(function (data) {
      return crypto.subtle.encrypt(gcm(iv, aad), key, data);
    }).then(function (ct) {
      return { iv: b64(iv), ct: b64(new Uint8Array(ct)), z: compress && window.CompressionStream ? 1 : 0 };
    });
  }
  function decBytes(key, o, aad) {
    return crypto.subtle.decrypt(gcm(ub64(o.iv), aad), key, ub64(o.ct)).then(function (pt) {
      pt = new Uint8Array(pt);
      return o.z ? inflate(pt) : pt;
    });
  }
  function encText(key, text, aad) { return encBytes(key, te.encode(text), true, aad); }
  function decText(key, o, aad) { return decBytes(key, o, aad).then(function (u) { return td.decode(u); }); }

  // --------------------------- storage shim ---------------------------------
  function track(p) {
    pending.add(p);
    p.then(function () { pending.delete(p); }, function () { pending.delete(p); });
    return p;
  }
  function quota() {
    if (quotaWarned) return;
    quotaWarned = true;
    // C1 (06.12.2026): fișele curelor efectuate nu se mai pot șterge din aplicație
    alert("Spațiul de stocare al browserului este plin: ultimele modificări NU au putut fi salvate. Faceți imediat un Export (Programări → Export) și ștergeți fișele care nu sunt ale curelor efectuate (Programări → Copii de siguranță). Fișele curelor efectuate se păstrează pentru dozele cumulative: dacă spațiul nu ajunge, istoricul trebuie curățat de cine întreține aplicația.");
  }
  // C1 (06.12.2026): istoricul crește (fișele curelor efectuate nu se mai șterg), deci aplicația
  // anunță din timp, la 70% din spațiul browserului (~5 milioane de caractere pe origine).
  var STORE_LIMIT = 5e6, WARN_AT = 0.7, usageWarned = false, usageTimer = 0;
  function usage() {
    var n = 0;
    for (var i = 0; i < REAL.length; i++) { var k = REAL.key(i); n += k.length + (REAL.getItem(k) || "").length; }
    return n / STORE_LIMIT;
  }
  function checkUsage() {
    usageTimer = 0;
    if (usageWarned || !unlocked) return;
    var u = usage();
    if (u < WARN_AT) return;
    usageWarned = true;
    showUsageWarning(Math.round(u * 100));
  }
  function scheduleUsage() { if (!usageWarned && !usageTimer) usageTimer = Number(setTimeout(checkUsage, 2000)) || 1; }
  // Auditul din 29.12.2026: cât timp o cheie nu a putut fi scrisă (spațiu plin), banda roșie rămâne pe ecran;
  // înainte, doar prima salvare eșuată era anunțată. O scriere reușită încearcă din nou cheile rămase.
  var failed = new Set();
  function writeFailed(k) { failed.add(k); showFull(); quota(); }
  function written(k) {
    failed.delete(k);
    if (!failed.size) { hideFull(); quotaWarned = false; return; }
    var rest = Array.from(failed), i = 0;
    // pe rând: o reușită reia lista, un eșec trece la cheia următoare
    if (retrying) return;
    retrying = true;
    (function next() {
      if (i >= rest.length) { retrying = false; if (!failed.size) { hideFull(); quotaWarned = false; } return; }
      var x = rest[i++];
      persist(x);
      chains[x].then(next, next);
    })();
  }
  var retrying = false;
  // `ver`: a câta modificare locală a cheii; `writing`: scrieri locale încă neajunse în stocare
  var ver = {}, writing = {};
  function touched(k) { ver[k] = (ver[k] || 0) + 1; }
  function persist(k) {
    if (!unlocked) return;
    writing[k] = (writing[k] || 0) + 1;
    var prev = chains[k] || Promise.resolve();
    chains[k] = track(prev.then(function () {
      if (!mem.has(k)) { REAL.removeItem(PFX + k); written(k); return; }
      var v = mem.get(k);
      return encText(DEK, v, PFX + k).then(function (o) {
        if (mem.get(k) !== v) return;
        if (!unlocked) return; // datele au fost șterse între timp
        try { REAL.setItem(PFX + k, JSON.stringify(o)); } catch (e) { writeFailed(k); return; }
        scheduleUsage(); written(k);
      });
    }).catch(function () { writeFailed(k); }).then(function () { writing[k]--; }));
  }
  function allKeys() {
    var out = [];
    mem.forEach(function (_, k) { out.push(k); });
    for (var i = 0; i < REAL.length; i++) { var k = REAL.key(i); if (PLAIN[k]) out.push(k); }
    return out;
  }
  var base = {
    getItem: function (k) { k = String(k); if (PLAIN[k]) return REAL.getItem(k); return mem.has(k) ? mem.get(k) : null; },
    setItem: function (k, v) { k = String(k); v = String(v); if (PLAIN[k]) return REAL.setItem(k, v); mem.set(k, v); touched(k); persist(k); },
    removeItem: function (k) { k = String(k); if (PLAIN[k]) return REAL.removeItem(k); mem.delete(k); touched(k); persist(k); },
    clear: function () { allKeys().forEach(function (k) { if (!PLAIN[k]) base.removeItem(k); }); },
    key: function (i) { var a = allKeys(); return i >= 0 && i < a.length ? a[i] : null; },
    get length() { return allKeys().length; }
  };
  var shim = new Proxy(base, {
    get: function (t, p) { if (typeof p !== "string" || p in t) return t[p]; var v = t.getItem(p); return v === null ? undefined : v; },
    set: function (t, p, v) { if (typeof p !== "string" || p in t) return false; t.setItem(p, v); return true; },
    deleteProperty: function (t, p) { if (typeof p === "string" && !(p in t)) t.removeItem(p); return true; },
    has: function (t, p) { return p in t || (typeof p === "string" && t.getItem(p) !== null); },
    ownKeys: function () { return allKeys(); },
    getOwnPropertyDescriptor: function (t, p) { var v = typeof p === "string" ? t.getItem(p) : null; return v === null ? undefined : { value: v, writable: true, enumerable: true, configurable: true }; }
  });
  try { Object.defineProperty(window, "localStorage", { configurable: true, get: function () { return shim; } }); } catch (e) {}

  function fire(k, oldV, newV) {
    function ev(w) {
      try { w.dispatchEvent(new w.StorageEvent("storage", { key: k, oldValue: oldV, newValue: newV, url: location.href })); } catch (x) {}
    }
    ev(window);
    var fr = document.querySelectorAll("iframe");
    for (var i = 0; i < fr.length; i++) if (fr[i].contentWindow) ev(fr[i].contentWindow);
  }
  var onSetup = false;
  window.addEventListener("storage", function (e) {
    // L9 (etapa 5): seiful creat în altă fereastră cât timp aceasta arată „Creează parola”
    if (!unlocked && onSetup && e.key === "oc_vault" && e.newValue && readVault()) { onSetup = false; unlockScreen(); return; }
    // „Șterge toate datele” în altă fereastră: aceasta nu mai scrie nimic și pornește de la zero
    if (unlocked && !e.key && e.storageArea === REAL && !readVault()) { unlocked = false; mem.clear(); location.reload(); return; }
    if (!unlocked || !e.key || e.storageArea !== REAL) return;
    if (e.key === "oc_vault") { lock("Parola a fost schimbată în altă fereastră.", true); return; } // true: nu blochează înapoi fereastra care a schimbat-o
    if (e.key.indexOf(PFX) !== 0) {
      // date necriptate scrise de altă pagină: nu sunt folosite niciodată
      if (!PLAIN[e.key] && e.key !== META && e.key.indexOf("ocbad:") !== 0 && e.newValue !== null) REAL.removeItem(e.key);
      return;
    }
    var k = e.key.slice(PFX.length), oldV = mem.has(k) ? mem.get(k) : null;
    if (k === META) return;
    // o modificare făcută aici, încă nescrisă sau făcută cât se decriptează cealaltă, e mai nouă: ea se scrie ultima
    // și ajunge și în cealaltă fereastră (înainte se pierdea fără mesaj; auditul din 29.12.2026)
    if (writing[k] > 0) return;
    if (failed.has(k)) { persist(k); return; }              // nesalvată aici din lipsă de spațiu: se încearcă din nou
    if (REAL.getItem(PFX + k) !== e.newValue) return;       // anunț întârziat: între timp s-a scris altceva
    var at = ver[k] || 0;
    (e.newValue ? decText(DEK, JSON.parse(e.newValue), PFX + k) : Promise.resolve(null)).then(function (nv) {
      if ((ver[k] || 0) !== at) return;
      if (nv === null) mem.delete(k); else mem.set(k, nv);
      fire(k, oldV, nv);
    }).catch(function () {});
  });

  // --------------------------- IndexedDB copies -----------------------------
  function idb() {
    return new Promise(function (res, rej) {
      var r = indexedDB.open("onco_prog", 2);
      r.onupgradeneeded = function () {
        var d = r.result;
        if (!d.objectStoreNames.contains("h")) d.createObjectStore("h");
        if (!d.objectStoreNames.contains("b")) d.createObjectStore("b");
      };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
  }
  function isLocalEnc(t) { return typeof t === "string" && t.indexOf('{"iv":') === 0; }
  function purgePlainSnapshots() {
    if (!window.indexedDB) return Promise.resolve(0);
    return idb().then(function (d) {
      return new Promise(function (res) {
        var n = 0, tx = d.transaction("b", "readwrite"), st = tx.objectStore("b");
        st.openCursor().onsuccess = function (e) {
          var c = e.target.result;
          if (!c) return;
          if (!isLocalEnc(c.value)) { c.delete(); n++; }
          c.continue();
        };
        tx.oncomplete = function () { d.close(); res(n); };
        tx.onerror = function () { d.close(); res(n); };
      });
    }).catch(function () { return 0; });
  }

  // --------------------------- vault -----------------------------------------
  var ALPH = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  function newRecoveryCode() {
    var r = rnd(24), s = "";
    for (var i = 0; i < 24; i++) { s += ALPH[r[i] % 32]; if (i % 4 === 3 && i < 23) s += "-"; }
    return s;
  }
  function normCode(c) { return String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/O/g, "0").replace(/I/g, "1"); }
  function readVault() { try { var v = JSON.parse(REAL.getItem("oc_vault") || "null"); return v && v.v === 1 ? v : null; } catch (e) { return null; } }
  function writeVault(v) { REAL.setItem("oc_vault", JSON.stringify(v)); VAULT = v; }
  /** Eroare cu indicatori (wrongPassword, wrongCode, plain) citiți de interfață. */
  function flagged(msg, flags) { return /** @type {Error & Record<string, boolean>} */ (Object.assign(new Error(msg), flags)); }
  function wrongPw() { return flagged("Parolă greșită.", { wrongPassword: true }); }

  function setPasswordOnVault(v, pass, raw) {
    var salt = rnd(16), fsalt = rnd(16);
    return deriveKey(pass, salt, ITER_NEW).then(function (kek) {
      return encBytes(kek, raw, false);
    }).then(function (wrap) {
      v.salt = b64(salt); v.wrap = wrap; v.fsalt = b64(fsalt); v.iter = ITER_NEW; v.fiter = ITER_NEW;
      return v;
    });
  }
  // cheia de recuperare pentru fișiere (RFK): împachetată cu DEK și cu codul de recuperare
  function addRecoveryFileKey(v, code) {
    var rfkRaw = rnd(32);
    return Promise.all([importRaw(DEKRAW), deriveKey(normCode(code), ub64(v.rsalt), v.riter || ITER_OLD)]).then(function (ks) {
      return Promise.all([encBytes(ks[0], rfkRaw, false, "rfk"), encBytes(ks[1], rfkRaw, false, "rfk")]);
    }).then(function (w) {
      v.rfdek = w[0]; v.rfcode = w[1];
      return importRaw(rfkRaw);
    }).then(function (k) { RFK = k; return v; });
  }
  function openSession(raw, pass, v) {
    RFK = null;
    DEKRAW = raw; PASS = pass; FILESALT = v.fsalt; FILEITER = v.fiter || ITER_OLD; VAULT = v;
    return Promise.all([importRaw(raw), deriveKey(pass, ub64(v.fsalt), FILEITER)]).then(function (ks) {
      DEK = ks[0]; FILEKEY = ks[1]; keyCache[v.fsalt + "|" + FILEITER] = FILEKEY;
      return v.rfdek ? decBytes(DEK, v.rfdek, "rfk").then(importRaw).then(function (k) { RFK = k; }, function () { RFK = null; }) : null;
    });
  }
  function readMeta() {
    var raw = REAL.getItem(PFX + META);
    if (!raw) return Promise.resolve(null);
    return decText(DEK, JSON.parse(raw), PFX + META).then(JSON.parse).catch(function () { return null; });
  }
  function saveMeta() {
    return encText(DEK, JSON.stringify(meta), PFX + META).then(function (o) { REAL.setItem(PFX + META, JSON.stringify(o)); });
  }
  // allowLegacy: doar la crearea seifului se preiau datele necriptate existente
  function loadAll(allowLegacy) {
    return readMeta().then(function (m) {
      // seif creat de versiunea 1 (fără meta): migrarea inițială a avut loc deja
      meta = m || { migrated: !allowLegacy, aad: false };
      var jobs = [], legacy = [], bad = [], reseal = [];
      for (var i = 0; i < REAL.length; i++) {
        var k = REAL.key(i);
        if (!k || PLAIN[k] || k.indexOf("ocbad:") === 0) continue;
        if (k === PFX + META) continue;
        if (k.indexOf(PFX) === 0) {
          (function (k) {
            var name = k.slice(PFX.length);
            jobs.push(Promise.resolve().then(function () { return JSON.parse(REAL.getItem(k)); }).then(function (o) {
              return decText(DEK, o, k).catch(function (err) {
                if (meta.aad) throw err;
                // intrări scrise de versiunea 1, fără legarea de nume
                return decText(DEK, o).then(function (t) { reseal.push(name); return t; });
              });
            }).then(function (t) { mem.set(name, t); }).catch(function () { bad.push(k); }));
          })(k);
        } else legacy.push(k);
      }
      return Promise.all(jobs).then(function () {
        unlocked = true;
        scheduleUsage();
        bad.forEach(function (k) {
          try { REAL.setItem("ocbad:" + Date.now() + ":" + k.slice(PFX.length), REAL.getItem(k)); } catch (e) {}
          REAL.removeItem(k);
        });
        var adopted = 0, ignored = 0;
        legacy.forEach(function (k) {
          if (!meta.migrated && !mem.has(k)) { mem.set(k, REAL.getItem(k)); persist(k); adopted++; }
          else ignored++;
        });
        reseal.forEach(persist);
        return flush().then(function () {
          legacy.forEach(function (k) { REAL.removeItem(k); });
          meta.migrated = true; meta.aad = true;
          return saveMeta();
        }).then(function () { return purgePlainSnapshots(); }).then(function () {
          return { bad: bad.length, ignored: ignored, adopted: adopted };
        });
      });
    });
  }
  /** Golește un magazin din IndexedDB; o bază lipsă sau blocată nu oprește ștergerea. */
  function clearStores(name, ver, stores) {
    return new Promise(function (res) {
      if (!window.indexedDB) { res(false); return; }
      var tm = setTimeout(function () { res(false); }, 4000), r;
      function end(ok) { clearTimeout(tm); res(ok); }
      try { r = indexedDB.open(name, ver); } catch (e) { end(false); return; }
      r.onupgradeneeded = function () { stores.forEach(function (s) { if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); }); };
      r.onerror = function () { end(false); };
      r.onsuccess = function () {
        var d = r.result;
        try {
          var tx = d.transaction(stores, "readwrite");
          stores.forEach(function (s) { tx.objectStore(s).clear(); });
          tx.oncomplete = function () { d.close(); end(true); };
          tx.onerror = tx.onabort = function () { d.close(); end(false); };
        } catch (e) { d.close(); end(false); }
      };
    });
  }
  function isPassword(p) { return unlocked && typeof p === "string" && p === PASS; }
  /**
   * „Șterge toate datele” (30.12.2026): programările, pacienții, fișele, copiile din browser, legăturile cu fișierul și
   * folderul, preferințele și parola. Fișierele de pe calculator nu sunt atinse.
   */
  function wipe(p) {
    if (!isPassword(p)) return Promise.reject(wrongPw());
    return flush().then(function () {
      return clearStores("onco_prog", 2, ["h", "b"]);
    }).then(function (ok) {
      if (!ok) throw flagged("Copiile din browser nu au putut fi șterse. Închideți celelalte ferestre Onco-Cal și încercați din nou.", { stores: true });
      return clearStores("oc_vault_claim", 1, ["c"]);
    }).then(function () {
      // de aici nimic nu se mai scrie (persist cere `unlocked`)
      unlocked = false; mem.clear();
      REAL.clear();
      try { sessionStorage.clear(); } catch (e) {}
      location.reload();
    });
  }
  function flush() { return Promise.all(Array.from(pending)).then(function () { return Promise.all(Array.from(pending)); }); }

  // L9 (etapa 5): dreptul de a crea seiful se ia printr-o tranzacție IndexedDB, pe care browserul le
  // aplică pe rând între ferestre (localStorage anunță scrierile celorlalte ferestre cu întârziere).
  // Un drept luat de o creare care n-a reușit expiră după un minut.
  // Partea din `crypto` ține identificatorul unic și când Math.random dă aceleași valori în ambele ferestre (testele).
  var claimId = Math.random().toString(36).slice(2) + "-" + b64(rnd(12));
  function claimCreation() {
    if (!window.indexedDB) return Promise.resolve(true);
    return new Promise(function (res) {
      // fără răspuns de la IndexedDB în 3 s: se continuă ca înainte (fără blocare)
      var tm = setTimeout(function () { res(true); }, 3000);
      var q;
      try { q = indexedDB.open("oc_vault_claim", 1); } catch (e) { res(true); return; }
      q.onupgradeneeded = function () { q.result.createObjectStore("c"); };
      q.onerror = function () { res(true); };
      q.onsuccess = function () {
        var db = q.result, won = false;
        try {
          var tx = db.transaction("c", "readwrite"), st = tx.objectStore("c"), g = st.get("created");
          g.onsuccess = function () {
            var c = g.result && typeof g.result === "object" ? g.result : { t: +g.result || 0 }, now = Date.now();
            // același drept al acestei ferestre (o creare reluată), un drept expirat (ceasul întors
            // înapoi inclus) sau niciunul
            if (!c.t || c.id === claimId || ((now - c.t > 60000 || now < c.t) && !readVault())) { st.put({ t: now, id: claimId }, "created"); won = true; }
          };
          tx.oncomplete = function () { clearTimeout(tm); db.close(); res(won); };
          tx.onerror = tx.onabort = function () { clearTimeout(tm); db.close(); res(true); };
        } catch (e) { clearTimeout(tm); db.close(); res(true); }
      };
    });
  }
  function createVault(pass) {
    var raw = rnd(32), code = newRecoveryCode(), rsalt = rnd(16);
    var v = { v: 1 };
    return setPasswordOnVault(v, pass, raw).then(function () {
      return deriveKey(normCode(code), rsalt, ITER_NEW);
    }).then(function (rk) {
      return encBytes(rk, raw, false);
    }).then(function (rwrap) {
      v.rsalt = b64(rsalt); v.rwrap = rwrap; v.riter = ITER_NEW;
      DEKRAW = raw;
      return addRecoveryFileKey(v, code);
    }).then(function () {
      // L9 (etapa 5): seiful a fost creat între timp în altă fereastră (prima pornire în două file):
      // nu se suprascrie, altfel datele criptate de cealaltă fereastră nu mai pot fi citite
      return claimCreation().then(function (won) {
        if (!won || readVault()) {
          // o deblocare făcută între timp pe ecranul de deblocare își păstrează cheile
          if (!unlocked) { DEKRAW = null; RFK = null; }
          throw flagged("Parola a fost creată între timp în altă fereastră. Pagina se reîncarcă: deblocați cu parola creată acolo.", { otherWindow: true });
        }
      });
    }).then(function () {
      writeVault(v);
      return openSession(raw, pass, v);
    }).then(function () { return loadAll(true); }).then(function () { return code; });
  }
  function unlockWith(pass) {
    var v = readVault();
    return deriveKey(pass, ub64(v.salt), v.iter || ITER_OLD).then(function (kek) {
      return decBytes(kek, v.wrap);
    }).catch(function () { throw wrongPw(); }).then(function (raw) {
      return openSession(raw, pass, v);
    }).then(function () { return loadAll(false); });
  }
  function resetWithCode(code, newPass) {
    var v = JSON.parse(JSON.stringify(readVault())), raw;
    return deriveKey(normCode(code), ub64(v.rsalt), v.riter || ITER_OLD).then(function (rk) {
      return decBytes(rk, v.rwrap);
    }).catch(function () { throw flagged("Cod de recuperare greșit.", { wrongCode: true }); }).then(function (r) {
      raw = r; DEKRAW = r;
      return setPasswordOnVault(v, newPass, raw);
    }).then(function () {
      return v.rfcode ? v : addRecoveryFileKey(v, code);
    }).then(function () {
      return openSession(raw, newPass, v);
    }).then(function () {
      writeVault(v); // seiful se rescrie abia după ce totul a reușit
      if (bc) try { bc.postMessage("pw"); } catch (e) {}
      return loadAll(false);
    });
  }
  function changePassword(oldPass, newPass) {
    var v = JSON.parse(JSON.stringify(readVault()));
    return deriveKey(oldPass, ub64(v.salt), v.iter || ITER_OLD).then(function (kek) {
      return decBytes(kek, v.wrap);
    }).catch(function () { throw wrongPw(); }).then(function () {
      return setPasswordOnVault(v, newPass, DEKRAW);
    }).then(function () {
      return deriveKey(newPass, ub64(v.fsalt), v.fiter);
    }).then(function (fk) {
      writeVault(v);
      // cheia veche rămâne în sesiune, ca fișierele salvate cu parola veche să se poată deschide
      PASS = newPass; FILESALT = v.fsalt; FILEITER = v.fiter; FILEKEY = fk; keyCache[v.fsalt + "|" + v.fiter] = fk;
      if (bc) try { bc.postMessage("pw"); } catch (e) {}
    });
  }
  function addCodeLater(code) {
    var v = JSON.parse(JSON.stringify(readVault()));
    return deriveKey(normCode(code), ub64(v.rsalt), v.riter || ITER_OLD).then(function (rk) {
      return decBytes(rk, v.rwrap);
    }).catch(function () { throw flagged("Cod de recuperare greșit.", { wrongCode: true }); }).then(function () {
      return addRecoveryFileKey(v, code);
    }).then(function () { writeVault(v); });
  }

  // --------------------------- files & copies -------------------------------
  // v2: cheie de conținut (CEK) aleatoare pe fișier, împachetată cu parola și cu codul de recuperare
  function sealFile(text) {
    var cekRaw = rnd(32), env = { onco_enc: 2, kdf: "PBKDF2-SHA256", iter: FILEITER, salt: FILESALT };
    return importRaw(cekRaw).then(function (cek) {
      return encText(cek, text, FILE_AAD);
    }).then(function (body) {
      env.iv = body.iv; env.z = body.z; env.ct = body.ct;
      return encBytes(FILEKEY, cekRaw, false, "cek");
    }).then(function (wpw) {
      env.wpw = wpw;
      if (!RFK || !VAULT.rfcode) return null;
      return encBytes(RFK, cekRaw, false, "cek").then(function (wrk) {
        env.wrk = wrk; env.rsalt = VAULT.rsalt; env.riter = VAULT.riter || ITER_OLD; env.rfcode = VAULT.rfcode;
      });
    }).then(function () { return JSON.stringify(env); });
  }
  function pwKey(pass, salt, iter) {
    var id = salt + "|" + iter;
    if (pass === PASS && keyCache[id]) return Promise.resolve(keyCache[id]);
    return deriveKey(pass, ub64(salt), iter).then(function (k) { if (pass === PASS) keyCache[id] = k; return k; });
  }
  function anyCachedKey(salt, iter) { return keyCache[salt + "|" + iter] || null; }
  function openV2(d, secret) {
    var tries = [];
    var cached = anyCachedKey(d.salt, d.iter);
    if (cached) tries.push(function () { return decBytes(cached, d.wpw, "cek"); });
    tries.push(function () { return pwKey(PASS, d.salt, d.iter).then(function (k) { return decBytes(k, d.wpw, "cek"); }); });
    if (secret) {
      tries.push(function () { return pwKey(secret, d.salt, d.iter).then(function (k) { return decBytes(k, d.wpw, "cek"); }); });
      if (d.wrk && d.rfcode) tries.push(function () {
        return deriveKey(normCode(secret), ub64(d.rsalt), d.riter).then(function (rk) { return decBytes(rk, d.rfcode, "rfk"); })
          .then(importRaw).then(function (rfk) { return decBytes(rfk, d.wrk, "cek"); });
      });
    }
    function next(i) {
      if (i >= tries.length) return Promise.reject(null);
      return tries[i]().catch(function () { return next(i + 1); });
    }
    return next(0).then(importRaw).then(function (cek) { return decText(cek, d, FILE_AAD); });
  }
  function openV1(d, secret) {
    var tries = [PASS].concat(secret ? [secret] : []);
    function next(i) {
      if (i >= tries.length) return Promise.reject(null);
      return pwKey(tries[i], d.salt, d.iter || ITER_OLD).then(function (k) { return decText(k, d); }).catch(function () { return next(i + 1); });
    }
    return next(0);
  }
  // opts.requireEncrypted: fișierele necriptate sunt refuzate (calea automată)
  // opts.secret: parola veche sau codul de recuperare, dat de utilizator
  function openFile(text, opts) {
    opts = opts || {};
    var d = null;
    try { d = JSON.parse(text); } catch (e) { d = null; }
    if (!d || (d.onco_enc !== 1 && d.onco_enc !== 2)) {
      if (opts.requireEncrypted) { return Promise.reject(flagged("Fișierul nu este criptat.", { plain: true })); }
      return Promise.resolve(text);
    }
    return (d.onco_enc === 2 ? openV2(d, opts.secret) : openV1(d, opts.secret)).catch(function () {
      throw flagged("Fișierul este criptat cu altă parolă.", { wrongPassword: true });
    });
  }
  function isPlainFile(text) {
    try { var d = JSON.parse(text); return !(d && (d.onco_enc === 1 || d.onco_enc === 2)); } catch (e) { return true; }
  }
  function sealLocal(text) { return encText(DEK, text, SNAP_AAD).then(function (o) { return JSON.stringify(o); }); }
  function openLocal(text) {
    if (!isLocalEnc(text)) return Promise.resolve(text);
    var o = JSON.parse(text);
    return decText(DEK, o, SNAP_AAD).catch(function () { return decText(DEK, o); });
  }

  // --------------------------- UI --------------------------------------------
  var CSS = "#oc-lock{position:fixed;inset:0;z-index:2147483000;background:hsl(217 20% 96%);display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:hsl(215 25% 15%)}" +
    "#oc-lock .bx{background:#fff;border:1px solid hsl(217 20% 88%);border-radius:12px;padding:28px;width:min(440px,92vw);box-shadow:0 8px 30px rgba(0,0,0,.08)}" +
    "#oc-lock h1{font-size:20px;margin:0 0 6px}#oc-lock p{font-size:14px;line-height:1.45;margin:8px 0;color:hsl(215 15% 35%)}" +
    "#oc-lock label{display:block;font-size:13px;font-weight:600;margin:12px 0 4px}#oc-lock input[type=password],#oc-lock input[type=text]{width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid hsl(217 20% 80%);border-radius:8px;font-size:15px}" +
    "#oc-lock button{margin-top:16px;padding:10px 16px;border-radius:8px;border:1px solid hsl(217 89% 42%);background:hsl(217 89% 42%);color:#fff;font-size:14px;cursor:pointer}#oc-lock button.s{background:#fff;color:hsl(217 89% 42%)}" +
    "#oc-lock .er{color:hsl(0 72% 45%);font-size:13px;min-height:18px;margin-top:8px}#oc-lock .code{font-family:ui-monospace,Consolas,monospace;font-size:20px;letter-spacing:1px;background:hsl(217 20% 96%);padding:12px;border-radius:8px;text-align:center;margin:10px 0;user-select:all}" +
    "#oc-lock a{color:hsl(217 89% 42%);font-size:13px;cursor:pointer}#oc-lock .ck{display:flex;gap:8px;align-items:flex-start;font-weight:400}" +
    "#oc-bar{position:fixed;left:10px;bottom:10px;z-index:2147482000;display:flex;gap:6px;font-family:system-ui,Arial,sans-serif}#oc-bar button{font-size:12px;padding:6px 10px;border-radius:8px;border:1px solid hsl(217 20% 80%);background:#fff;cursor:pointer;color:hsl(215 25% 25%)}" +
    "#oc-warn{position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:2147482500;width:min(640px,94vw);box-sizing:border-box;background:hsl(45 100% 94%);border:2px solid hsl(32 95% 44%);border-radius:10px;padding:12px 14px;font:14px/1.45 system-ui,Arial,sans-serif;color:hsl(25 80% 20%);box-shadow:0 6px 20px rgba(0,0,0,.12)}#oc-warn button{margin-top:8px;padding:6px 12px;border-radius:8px;border:1px solid hsl(32 95% 44%);background:#fff;cursor:pointer}" +
    "#oc-full{position:fixed;left:0;right:0;top:0;z-index:2147482600;box-sizing:border-box;background:hsl(0 72% 42%);color:#fff;padding:10px 16px;text-align:center;font:600 14px/1.45 system-ui,Arial,sans-serif}" +
    "@media print{#oc-bar,#oc-lock,#oc-warn,#oc-full{display:none!important}}";
  function el(html) { var d = document.createElement("div"); d.innerHTML = html; return d.firstElementChild; }
  function showUsageWarning(pct) {
    if (document.getElementById("oc-warn")) return;
    ensureCss();
    var w = el('<div id="oc-warn" role="alert"><b>Spațiul de stocare este ocupat în proporție de ' + pct + '%.</b> ' +
      "Fișele curelor efectuate se păstrează pentru dozele cumulative, așa că spațiul va continua să crească. " +
      "Faceți un Export (Programări → Export) și planificați o curățenie a istoricului cu cine întreține aplicația, înainte ca spațiul să se umple." +
      '<br><button type="button">Am înțeles</button></div>');
    w.querySelector("button").onclick = function () { w.remove(); };
    document.body.appendChild(w);
  }
  /** Banda roșie: cât timp există date care nu au putut fi salvate; nu se poate închide. */
  function showFull() {
    if (document.getElementById("oc-full")) return;
    ensureCss();
    document.body.appendChild(el('<div id="oc-full" role="alert">⚠ Spațiul de stocare este plin: ultimele modificări NU sunt salvate în browser și se pierd la închidere. ' +
      "Faceți acum un Export (Programări → Export), apoi ștergeți fișele care nu sunt ale curelor efectuate (Programări → Copii de siguranță).</div>"));
  }
  function hideFull() { var f = document.getElementById("oc-full"); if (f) f.remove(); }
  var box, cssDone = false;
  function ensureCss() { if (cssDone) return; cssDone = true; var st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st); }
  function screen(html, bind) {
    if (!box) {
      ensureCss();
      box = el('<div id="oc-lock"><div class="bx"></div></div>');
      document.body.appendChild(box);
    }
    box.style.display = "flex";
    box.firstChild.innerHTML = html;
    if (bind) bind(box.firstChild);
    var f = box.querySelector("input"); if (f) f.focus();
  }
  function hide() { if (box) { box.firstChild.innerHTML = ""; box.style.display = "none"; } }
  function q(r, s) { return r.querySelector(s); }
  function busy(r, on) { var b = r.querySelectorAll("button"); for (var i = 0; i < b.length; i++) b[i].disabled = on; }
  function onEnter(r, fn) { r.addEventListener("keydown", function (e) { if (e.key === "Enter") fn(); }); }
  var MINLEN = 10;
  function pwCheck(a, b) {
    if (a.length < MINLEN) return "Parola trebuie să aibă cel puțin " + MINLEN + " caractere.";
    if (a !== b) return "Cele două parole nu coincid.";
    return "";
  }

  var readyResolve;
  var ready = new Promise(function (r) { readyResolve = r; });
  var started = false;
  function report(res) {
    var m = [];
    if (res && res.bad) m.push(res.bad + " înregistrări criptate nu au putut fi citite (deteriorate sau modificate din afara aplicației) și au fost puse deoparte. Dacă lipsesc date, restaurați din Copii de siguranță sau din fișierul de date.");
    if (res && res.ignored) m.push(res.ignored + " înregistrări necriptate, apărute în stocarea browserului din afara aplicației, au fost ignorate și șterse.");
    if (m.length) setTimeout(function () { alert(m.join("\n\n")); }, 0);
  }
  function done(res) {
    hide();
    report(res);
    if (started) return;
    started = true;
    showBar(); startIdle(); readyResolve();
    if (!VAULT.rfcode) setTimeout(addCodeScreen, 0);
  }

  function hasLegacyData() {
    for (var i = 0; i < REAL.length; i++) { var k = REAL.key(i); if (k && !PLAIN[k] && k.indexOf(PFX) !== 0 && k.indexOf("ocbad:") !== 0 && k !== META) return true; }
    return false;
  }
  function setupScreen() {
    onSetup = true;
    screen('<h1>Protejează datele cu o parolă</h1><p>Datele pacienților (programări, fișe, CNP) vor fi păstrate criptat în browser, în fișierul de date și în copii. Fără parolă nu pot fi citite.</p>' +
      (hasLegacyData() ? '<p><b>Datele existente în acest browser vor fi criptate acum.</b></p>' : '') +
      '<label>Parolă nouă (minimum ' + MINLEN + ' caractere)</label><input type="password" id="p1" autocomplete="new-password"><label>Repetă parola</label><input type="password" id="p2" autocomplete="new-password"><div class="er" id="er"></div><button id="go">Creează parola</button>',
      function (r) {
        function go() {
          var a = q(r, "#p1").value, b = q(r, "#p2").value, m = pwCheck(a, b);
          if (m) { q(r, "#er").textContent = m; return; }
          busy(r, true); q(r, "#er").textContent = "Se criptează datele…";
          createVault(a).then(codeScreen).catch(function (e) {
            busy(r, false);
            q(r, "#er").textContent = (e && e.otherWindow ? "" : "Eroare: ") + (e && e.message || e);
            // reîncărcarea nu întrerupe o deblocare făcută între timp pe ecranul de deblocare
            if (e && e.otherWindow) setTimeout(function () { if (!unlocked) location.reload(); }, 2500);
          });
        }
        q(r, "#go").onclick = go; onEnter(r, go);
      });
  }
  function codeScreen(code) {
    onSetup = false;
    screen('<h1>Codul de recuperare</h1><p>Dacă uitați parola, <b>doar acest cod</b> mai poate debloca datele din acest browser și fișierele salvate de el. Notați-l sau tipăriți-l și păstrați-l separat de calculator (de exemplu la șeful de secție).</p><div class="code" id="cd"></div>' +
      '<label class="ck"><input type="checkbox" id="ok"> Am notat codul de recuperare într-un loc sigur.</label><div class="er" id="er"></div><button id="go">Continuă</button> <button class="s" id="pr">Tipărește codul</button>',
      function (r) {
        q(r, "#cd").textContent = code;
        q(r, "#pr").onclick = function () {
          var w = window.open("", "_blank", "width=480,height=320");
          if (!w) return;
          w.document.write('<p style="font-family:Arial">Onco-Cal – cod de recuperare (' + new Date().toLocaleDateString("ro-RO") + ')</p><p style="font:20px monospace">' + code + "</p>");
          w.document.close(); w.print();
        };
        q(r, "#go").onclick = function () {
          if (!q(r, "#ok").checked) { q(r, "#er").textContent = "Bifați că ați notat codul."; return; }
          code = null;
          done(null);
        };
      });
  }
  function errText(e) {
    if (e && e.wrongPassword) return "Parolă greșită.";
    if (e && e.wrongCode) return "Cod de recuperare greșit.";
    return "Eroare la citirea datelor: " + (e && e.message || e) + ". Contactați persoana care administrează aplicația; nu ștergeți datele browserului.";
  }
  function unlockScreen(msg) {
    onSetup = false;
    screen('<h1>Onco-Cal este blocat</h1><p>' + (msg || "Introduceți parola pentru a deschide datele.") + '</p><label>Parolă</label><input type="password" id="p" autocomplete="current-password"><div class="er" id="er"></div><button id="go">Deblochează</button><p><a id="fg">Am uitat parola</a></p>',
      function (r) {
        function go() {
          var p = q(r, "#p").value; if (!p) return;
          busy(r, true); q(r, "#er").textContent = "Se verifică…";
          unlockWith(p).then(done).catch(function (e) {
            busy(r, false); q(r, "#er").textContent = errText(e); q(r, "#p").value = "";
          });
        }
        q(r, "#go").onclick = go; onEnter(r, go);
        q(r, "#fg").onclick = recoveryScreen;
      });
  }
  function recoveryScreen() {
    screen('<h1>Resetare parolă</h1><p>Introduceți codul de recuperare primit la crearea parolei și alegeți o parolă nouă.</p><label>Cod de recuperare</label><input type="text" id="c" autocomplete="off" spellcheck="false">' +
      '<label>Parolă nouă (minimum ' + MINLEN + ' caractere)</label><input type="password" id="p1" autocomplete="new-password"><label>Repetă parola</label><input type="password" id="p2" autocomplete="new-password"><div class="er" id="er"></div><button id="go">Resetează parola</button> <button class="s" id="bk">Înapoi</button>' +
      '<p>Fișierele salvate înainte se deschid în continuare: aplicația cere parola veche sau codul de recuperare. Pe celelalte calculatoare care folosesc același fișier de date folosiți parola nouă.</p>',
      function (r) {
        function go() {
          var a = q(r, "#p1").value, b = q(r, "#p2").value, m = pwCheck(a, b);
          if (m) { q(r, "#er").textContent = m; return; }
          busy(r, true); q(r, "#er").textContent = "Se verifică…";
          resetWithCode(q(r, "#c").value, a).then(done).catch(function (e) {
            busy(r, false); q(r, "#er").textContent = errText(e);
          });
        }
        q(r, "#go").onclick = go; onEnter(r, go);
        q(r, "#bk").onclick = function () { unlockScreen(); };
      });
  }
  function addCodeScreen() {
    screen('<h1>Activați recuperarea fișierelor</h1><p>Seiful a fost creat de o versiune anterioară. Introduceți o dată codul de recuperare, ca de acum înainte fișierul de date, copiile și exporturile să poată fi deschise și cu acest cod, nu doar cu parola.</p><label>Cod de recuperare</label><input type="text" id="c" autocomplete="off" spellcheck="false"><div class="er" id="er"></div><button id="go">Activează</button> <button class="s" id="bk">Mai târziu</button>',
      function (r) {
        function go() {
          busy(r, true); q(r, "#er").textContent = "Se verifică…";
          addCodeLater(q(r, "#c").value).then(function () { hide(); alert("Recuperarea fișierelor este activă."); }).catch(function (e) { busy(r, false); q(r, "#er").textContent = errText(e); });
        }
        q(r, "#go").onclick = go; onEnter(r, go);
        q(r, "#bk").onclick = hide;
      });
  }
  function changeScreen() {
    screen('<h1>Schimbă parola</h1><label>Parola actuală</label><input type="password" id="p0" autocomplete="current-password"><label>Parolă nouă (minimum ' + MINLEN + ' caractere)</label><input type="password" id="p1" autocomplete="new-password"><label>Repetă parola nouă</label><input type="password" id="p2" autocomplete="new-password"><div class="er" id="er"></div><button id="go">Schimbă parola</button> <button class="s" id="bk">Renunță</button>' +
      '<p>Codul de recuperare rămâne același. Fișierul de date se rescrie cu parola nouă la următoarea salvare; pe celelalte calculatoare care folosesc același fișier trebuie folosită parola nouă. Celelalte ferestre deschise ale aplicației se blochează.</p>',
      function (r) {
        function go() {
          var a = q(r, "#p1").value, b = q(r, "#p2").value, m = pwCheck(a, b);
          if (m) { q(r, "#er").textContent = m; return; }
          busy(r, true); q(r, "#er").textContent = "Se verifică…";
          changePassword(q(r, "#p0").value, a).then(function () {
            hide(); alert("Parola a fost schimbată.");
          }).catch(function (e) { busy(r, false); q(r, "#er").textContent = e && e.wrongPassword ? "Parola actuală este greșită." : errText(e); });
        }
        q(r, "#go").onclick = go; onEnter(r, go);
        q(r, "#bk").onclick = hide;
      });
  }
  function showBar() {
    if (document.getElementById("oc-bar")) return;
    var b = el('<div id="oc-bar"><button id="oc-lk" title="Blochează aplicația">🔒 Blochează</button><button id="oc-pw">Schimbă parola</button></div>');
    document.body.appendChild(b);
    document.getElementById("oc-lk").onclick = function () { lock(); };
    document.getElementById("oc-pw").onclick = changeScreen;
  }
  var locking = false;
  function lock(msg, fromOther) {
    if (locking) return;
    locking = true;
    if (!fromOther && bc) try { bc.postMessage("lock"); } catch (e) {}
    screen("<h1>Se blochează…</h1><p>" + (msg || "Se salvează ultimele modificări.") + "</p>");
    // M1 (etapa 4): formularul (păstrat criptat) se reia după deblocare, în această fereastră
    try { sessionStorage.setItem("oc_resume_form", "1"); } catch (e) {}
    // salvarea întârziată a formularului (500 ms) apucă să ajungă în stocare
    setTimeout(function () {
      flush().then(function () { location.reload(); }, function () { location.reload(); });
    }, 700);
  }
  if (bc) bc.onmessage = function (e) {
    if (!unlocked) return;
    if (e.data === "lock") lock("Aplicația a fost blocată în altă fereastră.", true);
    if (e.data === "pw") lock("Parola a fost schimbată în altă fereastră.", true);
  };
  function idleMinutes() { var m = Number(REAL.getItem("oc_lock_minutes")); return m > 0 ? Math.min(m, 30) : 15; }
  function touch() { lastActivity = Date.now(); }
  function startIdle() {
    ["mousemove", "keydown", "click", "scroll", "touchstart", "wheel"].forEach(function (e) {
      window.addEventListener(e, touch, { passive: true, capture: true });
    });
    setInterval(function () { if (unlocked && Date.now() - lastActivity > idleMinutes() * 60000) lock(); }, 5000);
  }

  /** @type {any} */ (window).__ocVault = {
    storage: shim, ready: ready, touch: touch, lock: lock, flush: flush,
    sealFile: sealFile, openFile: openFile, isPlainFile: isPlainFile, sealLocal: sealLocal, openLocal: openLocal,
    isUnlocked: function () { return unlocked; }, isPassword: isPassword, wipe: wipe,
    usage: usage, checkUsage: function () { usageWarned = false; checkUsage(); }
  };

  function start() {
    if (!window.crypto || !crypto.subtle) {
      screen("<h1>Browser nesuportat</h1><p>Criptarea necesită Chrome sau Edge actualizat.</p>");
      return;
    }
    if (readVault()) unlockScreen(); else setupScreen();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
