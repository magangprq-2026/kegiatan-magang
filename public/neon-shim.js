/* Pengganti window.claude (db + assets) -> API Vercel + Neon.
   Meniru API Firestore yang dipakai aplikasi: collection().onSnapshot/add, doc().update/set/delete.
   "Realtime" dibuat dengan polling ringan setiap beberapa detik (hanya saat tab terlihat). */
(function () {
  var POLL_MS = 8000;
  var subs = [], uid = null, setup = false, inflight = null, timer = null;

  // Dibuka dari menu bot Telegram: Telegram menyertakan #tgWebAppData=... -> masuk otomatis tanpa sandi.
  var pre = null;
  try {
    var tgd = new URLSearchParams(location.hash.slice(1)).get('tgWebAppData');
    if (tgd) {
      pre = fetch('/api/tg-webapp', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin', body: JSON.stringify({ initData: tgd }) }).catch(function () {});
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
      try { if (window.Telegram && Telegram.WebApp) { Telegram.WebApp.ready(); Telegram.WebApp.expand(); } } catch (e) {}
    }
  } catch (e) {}

  function api(url, body) {
    return fetch(url, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) { var e = new Error(j.error || 'HTTP ' + r.status); e.status = r.status; throw e; }
        return j;
      });
    });
  }

  function deliver(s, rows) {
    var json = JSON.stringify(rows);
    var authChanged = s.prevUid !== uid;
    if (!authChanged && s.last === json) return;
    var prev = s.map || {}, next = {}, changes = [];
    var docs = rows.map(function (r) {
      var o = Object.assign({}, r), id = o.id; delete o.id;
      next[id] = JSON.stringify(o);
      var doc = { id: id, data: function () { return Object.assign({}, o); } };
      if (!authChanged) {
        if (!(id in prev)) changes.push({ type: 'added', doc: doc });
        else if (prev[id] !== next[id]) changes.push({ type: 'modified', doc: doc });
      }
      return doc;
    });
    // pada pengiriman pertama (atau setelah ganti akun) tidak ada "perubahan" -> tidak memicu toast lama
    s.prevUid = uid; s.last = json; s.map = next; s.ok = true;
    s.cb({ docs: docs, size: docs.length, empty: !docs.length, docChanges: function () { return changes; } });
  }

  function poll(force) {
    if (inflight) return force ? inflight.then(function () { return poll(false); }) : inflight;
    var gate = pre; pre = null;
    inflight = Promise.resolve(gate).then(function () { return api('/api/sync'); }).then(function (j) {
      uid = j.auth ? j.me : null; setup = !!j.setup;
      var data = j.data || {};
      subs.forEach(function (s) { deliver(s, data[s.name] || []); });
    }).catch(function (e) {
      subs.forEach(function (s) { if (!s.ok && s.err) { s.ok = true; s.err(e); } });
    }).then(function () { inflight = null; });
    return inflight;
  }

  function start() {
    if (timer) return;
    setTimeout(function () { poll(); }, 0);
    timer = setInterval(function () { if (!document.hidden) poll(); }, POLL_MS);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) poll(); });
  }

  function write(body) { return api('/api/write', body).then(function (r) { return poll(true).then(function () { return r; }); }); }

  var db = {
    collection: function (name) {
      return {
        onSnapshot: function (cb, err) {
          var s = { name: name, cb: cb, err: err };
          subs.push(s); start();
          return function () { subs = subs.filter(function (x) { return x !== s; }); };
        },
        add: function (data) { return write({ op: 'add', col: name, data: data }).then(function (r) { return { id: r.id }; }); },
      };
    },
    doc: function (path) {
      var p = path.split('/'), col = p[0], id = p[1];
      return {
        update: function (data) { return write({ op: 'update', col: col, id: id, data: data }); },
        set: function (data) { return write({ op: 'set', col: col, id: id, data: data }); },
        delete: function () { return write({ op: 'delete', col: col, id: id }); },
      };
    },
  };

  var assets = {
    upload: function (blob) {
      var t = blob.type || 'image/jpeg';
      var ext = t === 'image/png' ? 'png' : t === 'video/mp4' ? 'mp4' : 'jpg';
      var name = 'bukti/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.' + ext;
      return window.BlobClient.upload(name, blob, {
        access: 'public', handleUploadUrl: '/api/blob-upload', contentType: t,
      }).then(function (r) { return { url: r.url }; });
    },
  };

  window.claude = {
    use: function (name) { return Promise.resolve(name === 'db' ? db : name === 'assets' ? assets : null); },
    uid: function () { return uid; },
    needsSetup: function () { return setup; },
    login: function (username, hash) {
      return api('/api/auth', { action: 'login', username: username, hash: hash })
        .then(function (r) { return poll(true).then(function () { return { ok: true, id: r.id }; }); })
        .catch(function (e) { if (e.status === 401) return { ok: false }; throw e; });
    },
    setup: function (name, username, hash) {
      return api('/api/auth', { action: 'setup', name: name, username: username, hash: hash })
        .then(function (r) { return poll(true).then(function () { return { ok: true, id: r.id }; }); });
    },
    logout: function () { return api('/api/auth', { action: 'logout' }).then(function () { return poll(true); }); },
  };
})();
