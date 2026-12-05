/**
 * Source of the Arcade SDK injected into every imported game's HTML.
 * Keep this file dependency-free plain JavaScript: it runs inside the sandboxed
 * game frame and talks to the launcher via postMessage.
 */
export const ARCADE_SDK_SOURCE = String.raw`(function () {
  'use strict';
  if (window.Arcade) return;

  var pending = Object.create(null);
  var seq = 0;
  var initData = null;
  var initPromise = null;
  var settings = { sound: true, locale: 'zh-CN' };
  var settingsListeners = [];
  var best = 0;

  function request(type, payload) {
    return new Promise(function (resolve, reject) {
      var id = ++seq;
      var timer = setTimeout(function () {
        if (pending[id]) {
          delete pending[id];
          reject(new Error('Arcade request timed out: ' + type));
        }
      }, 15000);
      pending[id] = { resolve: resolve, reject: reject, timer: timer };
      window.parent.postMessage(
        { source: 'arcade-game', id: id, type: type, payload: payload || {} },
        '*'
      );
    });
  }

  window.addEventListener('message', function (event) {
    var msg = event.data;
    if (!msg || msg.source !== 'arcade-host') return;
    if (msg.type === 'response' && msg.id && pending[msg.id]) {
      var p = pending[msg.id];
      delete pending[msg.id];
      clearTimeout(p.timer);
      if (msg.ok) p.resolve(msg.result);
      else p.reject(new Error(msg.error || 'Arcade call failed'));
      return;
    }
    if (msg.type === 'event') {
      if (msg.event === 'settings' && msg.payload) {
        settings = msg.payload;
        settingsListeners.slice().forEach(function (fn) {
          try { fn(settings); } catch (err) { /* ignore listener errors */ }
        });
      } else if (msg.event === 'best' && msg.payload) {
        best = Number(msg.payload.best) || 0;
      }
    }
  });

  var api = {
    ready: function () {
      if (!initPromise) {
        initPromise = request('ready').then(function (data) {
          initData = data;
          settings = data.settings || settings;
          best = Number(data.bestScore) || 0;
          return data;
        });
      }
      return initPromise;
    },
    exit: function () {
      return request('exit').then(function () {});
    },
    submitScore: function (value) {
      var body = value && typeof value === 'object'
        ? {
            score: Number(value.score) || 0,
            won: !!value.won,
            timeSec: Number(value.timeSec) || 0
          }
        : { score: Number(value) || 0, won: false, timeSec: 0 };
      return request('score', body);
    },
    getBestScore: function () {
      return request('bestScore');
    },
    save: function (data) {
      return request('save', { data: data });
    },
    load: function () {
      return request('load');
    },
    getSettings: function () {
      return request('settings');
    },
    onSettingsChange: function (fn) {
      if (typeof fn !== 'function') return function () {};
      settingsListeners.push(fn);
      return function () {
        var i = settingsListeners.indexOf(fn);
        if (i >= 0) settingsListeners.splice(i, 1);
      };
    },
    playSound: function (name) {
      return request('sound', { name: String(name || 'click') });
    }
  };

  Object.defineProperty(api, 'gameId', {
    get: function () { return initData ? initData.gameId : null; }
  });
  Object.defineProperty(api, 'settings', {
    get: function () { return settings; }
  });
  Object.defineProperty(api, 'bestScore', {
    get: function () { return best; }
  });

  window.Arcade = api;
})();
`
