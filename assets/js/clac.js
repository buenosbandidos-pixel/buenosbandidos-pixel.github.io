/* La Bandida (file name clac.js): chat assistant widget for buenosbandidos.com
   Usage: <script src="clac.js" data-endpoint="https://bb-clac-chat.<account>.workers.dev" defer></script>
   Without data-endpoint the widget runs in demo mode with example answers. */
(function () {
  "use strict";
  var script = document.currentScript;
  var ENDPOINT = (script && script.getAttribute("data-endpoint")) || "";
  var EMAIL = "info@buenosbandidos.com";
  var POP_DELAY = parseInt((script && script.getAttribute("data-pop-delay")) || "8000", 10);

  var CLAC_SVG =
    '<svg viewBox="0 0 160 160" aria-hidden="true">' +
    '<circle cx="80" cy="80" r="78" fill="#161512" stroke="#c6a574" stroke-width="3"/>' +
    '<rect x="30" y="64" width="100" height="68" rx="9" fill="#c6a574"/>' +
    '<g class="clac-arm" transform="rotate(-14 30 60)"><rect x="30" y="44" width="100" height="18" rx="3" fill="#c6a574"/>' +
    '<path d="M42 44l11 18M64 44l11 18M86 44l11 18M108 44l11 18" stroke="#161512" stroke-width="8"/></g>' +
    /* domino mask: symmetric, two open eye holes, knot and ribbon tails on the left */
    '<path d="M28 95q-9 7-12 18M28 93q-11-3-17 3" stroke="#000" stroke-width="5" fill="none" stroke-linecap="round"/>' +
    '<circle cx="30" cy="94" r="5" fill="#000"/>' +
    '<path d="M34 94C36 82 54 78 68 84C74 86 80 90 80 90C80 90 86 86 92 84C106 78 124 82 126 94C127 105 116 112 102 110C93 109 86 104 80 102C74 104 67 109 58 110C44 112 33 105 34 94Z" fill="#000"/>' +
    '<ellipse cx="59" cy="96" rx="10" ry="6.5" fill="#f0ece4"/><ellipse cx="101" cy="96" rx="10" ry="6.5" fill="#f0ece4"/>' +
    '<circle cx="61" cy="97" r="3.8" fill="#000"/><circle cx="103" cy="97" r="3.8" fill="#000"/>' +
    '<path d="M64 120q16 10 32 0" stroke="#161512" stroke-width="5" fill="none" stroke-linecap="round"/></svg>';

  var CSS =
    ".clac-root{--c-red:#3a3226;--c-ink:#0f0e0c;--c-paper:#161512;--c-gold:#c6a574;--c-fg:#f0ece4;--c-muted:#a8a196;--c-line:#2c2a25;position:fixed;z-index:2147483000;" +
    "right:calc(20px + env(safe-area-inset-right,0px));bottom:calc(20px + env(safe-area-inset-bottom,0px));font:15px/1.45 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}" +
    ".clac-fab{width:56px;height:56px;border-radius:50%;border:0;padding:0;cursor:pointer;background:none;box-shadow:0 6px 18px rgba(0,0,0,.5);display:block}" +
    ".clac-fab svg{width:100%;height:100%;display:block}" +
    ".clac-fab:focus-visible,.clac-panel button:focus-visible,.clac-panel textarea:focus-visible{outline:3px solid var(--c-gold);outline-offset:2px}" +
    ".clac-bubble{position:absolute;right:68px;bottom:6px;width:max-content;max-width:230px;background:var(--c-paper);color:var(--c-fg);border:1px solid var(--c-line);border-radius:12px 12px 4px 12px;" +
    "padding:10px 30px 10px 13px;box-shadow:0 8px 22px rgba(0,0,0,.45);font-size:14px;cursor:pointer;animation:clacPop .45s cubic-bezier(.2,1.4,.4,1) both}" +
    ".clac-bubble button{position:absolute;top:4px;right:6px;border:0;background:none;color:var(--c-muted);font-size:16px;cursor:pointer;line-height:1}" +
    ".clac-panel{position:absolute;right:0;bottom:70px;width:min(360px,calc(100vw - 40px));height:min(520px,calc(100vh - 120px));background:var(--c-paper);color:var(--c-fg);" +
    "border:1px solid var(--c-line);border-radius:14px;box-shadow:0 14px 40px rgba(0,0,0,.6);display:flex;flex-direction:column;overflow:hidden}" +
    ".clac-panel[hidden]{display:none!important}" +
    ".clac-head{display:flex;align-items:center;gap:10px;padding:12px 14px;background:var(--c-ink);color:var(--c-fg);border-bottom:1px solid var(--c-line)}" +
    ".clac-head svg{width:32px;height:32px;flex:none}.clac-head b{display:block;font-size:15px;font-weight:600}.clac-head span{font-size:12px;color:var(--c-muted)}" +
    ".clac-head button{margin-left:auto;border:0;background:none;color:var(--c-muted);font-size:22px;cursor:pointer;line-height:1}" +
    ".clac-log{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px}" +
    ".clac-msg{max-width:85%;padding:9px 12px;border-radius:12px;white-space:pre-wrap;overflow-wrap:anywhere}" +
    ".clac-msg.bot{background:#1f1d19;border:1px solid var(--c-line);border-bottom-left-radius:4px;align-self:flex-start}" +
    ".clac-msg.me{background:var(--c-red);color:var(--c-fg);border:1px solid #4a4030;border-bottom-right-radius:4px;align-self:flex-end}" +
    ".clac-msg.typing{color:var(--c-muted);font-style:italic}" +
    ".clac-foot{border-top:1px solid var(--c-line);padding:10px;display:grid;gap:8px;background:var(--c-ink)}" +
    ".clac-form{display:flex;gap:8px}.clac-form textarea{flex:1;min-width:0;resize:none;border:1px solid var(--c-line);border-radius:10px;padding:8px 10px;font:inherit;height:42px;background:#1f1d19;color:var(--c-fg)}" +
    ".clac-form textarea::placeholder{color:var(--c-muted)}" +
    ".clac-form button{border:1px solid var(--c-gold);border-radius:10px;background:transparent;color:var(--c-gold);padding:0 14px;font:inherit;font-weight:600;cursor:pointer}" +
    ".clac-mail{font-size:12.5px;color:var(--c-muted);text-align:center}.clac-mail a{color:var(--c-gold);font-weight:600}" +
    ".clac-note{font-size:11px;color:#77716a;text-align:center}" +
    "@keyframes clacPop{from{transform:translateY(8px) scale(.9);opacity:0}to{transform:none;opacity:1}}" +
    "@keyframes clacSnap{0%,100%{transform:rotate(-14deg)}40%{transform:rotate(0)}}" +
    ".clac-fab.snap .clac-arm{transform-box:fill-box;transform-origin:0 100%;animation:clacSnap .5s ease}" +
    "@media (prefers-reduced-motion:reduce){.clac-bubble,.clac-fab.snap .clac-arm{animation:none}}" +
    "@media (max-width:480px){.clac-panel{position:fixed;inset:auto 0 0 0;width:100%;height:min(80vh,600px);border-radius:16px 16px 0 0;bottom:0}}";

  function store(key, val) {
    try { if (val === undefined) return sessionStorage.getItem(key); sessionStorage.setItem(key, val); } catch (e) { return null; }
  }

  var DEMO = [
    [/precio|cu[aá]nto|coste|cuesta|tarifa|presupuesto/i,
      "Cada proyecto es distinto, así que preparamos un presupuesto a medida. Escríbenos a " + EMAIL + " o pulsa «Pedir presupuesto por email» aquí abajo, y en 48 horas te enviamos una idea con presupuesto."],
    [/c[oó]mo|proceso|trabaj/i,
      "Empezamos con una llamada de 15 minutos: qué hay que contar, a quién y dónde se publica. En 48 horas te enviamos idea, propuesta y presupuesto. Luego guion, rodaje con IA y posproducción, con dos rondas de correcciones incluidas. ¡Clac!"],
    [/redes|instagram|tiktok|campa[nñ]a|hotel|restaurante/i,
      "Hacemos campañas completas en redes: estrategia, vídeos verticales, publicación, anuncios y un informe mensual de una página. Por ejemplo, para un hotel boutique en Gràcia: tres vídeos y un mes de publicaciones y anuncios."],
    [/voz|voces|idioma|cara|clon/i,
      "Hacemos versiones en español, finés y otros idiomas a partir de la misma pieza. Y una regla fija: nunca clonamos voces ni caras sin consentimiento."],
    [/.*/,
      "Hacemos vídeos explicativos, anuncios de 15 a 30 segundos y campañas completas en redes, con guion, imagen y sonido de cine. ¿Qué te gustaría contar con tu vídeo?"]
  ];

  function demoReply(text) {
    for (var i = 0; i < DEMO.length; i++) if (DEMO[i][0].test(text)) return DEMO[i][1];
  }

  function build() {
    var style = document.createElement("style");
    style.textContent = CSS;
    document.head.appendChild(style);

    var root = document.createElement("div");
    root.className = "clac-root";
    root.innerHTML =
      '<div class="clac-panel" role="dialog" aria-label="Chat con La Bandida" hidden>' +
        '<div class="clac-head">' + CLAC_SVG + '<div><b>La Bandida</b><span>Asistente de Buenos Bandidos</span></div>' +
        '<button type="button" class="clac-close" aria-label="Cerrar chat">×</button></div>' +
        '<div class="clac-log" aria-live="polite"></div>' +
        '<div class="clac-foot">' +
          '<form class="clac-form"><label for="clac-input" style="position:absolute;left:-9999px">Tu mensaje</label>' +
          '<textarea id="clac-input" maxlength="800" placeholder="Escribe tu pregunta…"></textarea>' +
          '<button type="submit">Enviar</button></form>' +
          '<div class="clac-mail"><a href="#" class="clac-mailto">Pedir presupuesto por email</a> · ' + EMAIL + '</div>' +
          '<div class="clac-note">La Bandida es un asistente de IA. No guardamos la conversación.</div>' +
        '</div>' +
      '</div>' +
      '<button type="button" class="clac-fab" aria-label="Abrir chat con La Bandida">' + CLAC_SVG + '</button>';
    document.body.appendChild(root);

    var panel = root.querySelector(".clac-panel");
    var fab = root.querySelector(".clac-fab");
    var log = root.querySelector(".clac-log");
    var form = root.querySelector(".clac-form");
    var input = root.querySelector("textarea");
    var history = [];
    var busy = false;
    var bubble = null;

    function add(role, text, cls) {
      var el = document.createElement("div");
      el.className = "clac-msg " + (role === "user" ? "me" : "bot") + (cls ? " " + cls : "");
      el.textContent = text;
      log.appendChild(el);
      log.scrollTop = log.scrollHeight;
      return el;
    }

    function open() {
      if (bubble) { bubble.remove(); bubble = null; }
      panel.hidden = false;
      fab.setAttribute("aria-expanded", "true");
      if (!log.children.length) add("assistant", "¡Hola! Soy La Bandida, de Buenos Bandidos. Aquí solo robamos una cosa: la atención de tus clientes. ¿Qué te gustaría contar con tu vídeo?");
      input.focus();
    }
    function close() { panel.hidden = true; fab.setAttribute("aria-expanded", "false"); fab.focus(); }

    fab.addEventListener("click", function () { panel.hidden ? open() : close(); });
    root.querySelector(".clac-close").addEventListener("click", close);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !panel.hidden) close(); });

    root.querySelector(".clac-mailto").addEventListener("click", function (e) {
      e.preventDefault();
      var mine = history.filter(function (m) { return m.role === "user"; }).map(function (m) { return "- " + m.content; }).join("\n");
      var body = "Hola, me gustaría pedir un presupuesto.\n\n" + (mine ? "Lo que pregunté en el chat:\n" + mine + "\n\n" : "") + "Mi negocio:\n\nNombre:\n";
      window.location.href = "mailto:" + EMAIL + "?subject=" + encodeURIComponent("Presupuesto vídeo (desde el chat)") + "&body=" + encodeURIComponent(body);
    });

    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); }
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var text = input.value.trim();
      if (!text || busy) return;
      input.value = "";
      add("user", text);
      history.push({ role: "user", content: text });
      busy = true;
      var typing = add("assistant", "La Bandida está escribiendo…", "typing");
      var done = function (reply) {
        typing.remove();
        add("assistant", reply);
        history.push({ role: "assistant", content: reply });
        busy = false;
      };
      if (!ENDPOINT) { setTimeout(function () { done(demoReply(text)); }, 700); return; }
      fetch(ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: history.slice(-12) }) })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, status: r.status, j: j }; }); })
        .then(function (res) {
          if (res.ok && res.j.reply) return done(res.j.reply);
          done(res.status === 429
            ? "Has enviado muchos mensajes seguidos. Escríbenos a " + EMAIL + " y te respondemos nosotros."
            : "Ahora mismo no puedo responder. Escríbenos a " + EMAIL + " y te contestamos pronto.");
        })
        .catch(function () { done("Ahora mismo no puedo responder. Escríbenos a " + EMAIL + "."); });
    });

    if (!store("clac-popped")) {
      setTimeout(function () {
        if (!panel.hidden) return;
        store("clac-popped", "1");
        fab.classList.add("snap");
        bubble = document.createElement("div");
        bubble.className = "clac-bubble";
        bubble.innerHTML = "Psst… ¿rodamos algo para tu negocio? 🎬<button type=\"button\" aria-label=\"Cerrar\">×</button>";
        bubble.addEventListener("click", function (e) {
          if (e.target.tagName === "BUTTON") { bubble.remove(); bubble = null; return; }
          open();
        });
        root.appendChild(bubble);
      }, POP_DELAY);
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build);
  else build();
})();
