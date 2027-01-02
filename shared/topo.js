// Interactive topology renderer.
// Topo.mount(element, {data, onCaption}) -> api {play(id), highlight(zones), reset(), cut(linkId), toggleNode(id)}
// Colors/fonts come from CSS variables on the container, so each sample can restyle it:
// --topo-node, --topo-stroke, --topo-text, --topo-muted, --topo-link, --topo-accent, --topo-ok, --topo-bad, --topo-font, --topo-mono
(function () {
  const NS = "http://www.w3.org/2000/svg";
  const W = 96, H = 44;
  const ICONS = {
    cloud: "M5 12a3 3 0 0 1 .5-6 4 4 0 0 1 7.5 1 2.5 2.5 0 0 1-.5 5z",
    firewall: "M2 3h12v10H2zM2 6.3h12M2 9.6h12M6 3v3.3M10 6.3v3.3M6 9.6V13",
    switch: "M2 5h12v6H2zM5 8h6M9 6.5 11 8 9 9.5M7 6.5 5 8l2 1.5",
    pc: "M2 3h12v8H2zM6 14h4M8 11v3",
    server: "M3 2h10v4H3zM3 7h10v4H3zM3 12h10v2H3zM5 4h.01M5 9h.01",
    laptop: "M3 3h10v7H3zM1 12h14"
  };

  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  function mount(root, opts) {
    const data = (opts && opts.data) || window.LAB;
    const onCaption = (opts && opts.onCaption) || null;
    const byId = Object.fromEntries(data.nodes.map(n => [n.id, n]));
    const cut = new Set(), down = new Set();
    let running = null;

    root.classList.add("topo");
    root.innerHTML = "";
    const svg = el("svg", { viewBox: "0 0 1100 600", class: "topo-svg", role: "img", "aria-label": "Network topology" }, root);
    const gLinks = el("g", {}, svg), gNodes = el("g", {}, svg), gPk = el("g", {}, svg);

    // tooltip + caption + config panel (plain HTML so it can wrap text)
    const tip = document.createElement("div"); tip.className = "topo-tip"; root.appendChild(tip);
    const cap = document.createElement("div"); cap.className = "topo-cap"; root.appendChild(cap);
    const panel = document.createElement("div"); panel.className = "topo-panel"; root.appendChild(panel);

    injectCSS();

    // ---- links
    const linkEls = {};
    data.links.forEach(l => {
      const A = byId[l.a], B = byId[l.b];
      let off = 0;
      if (l.lag) off = l.member === 0 ? -6 : 6;
      const dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy) || 1;
      const ox = -dy / len * off, oy = dx / len * off;
      const g = el("g", { class: "topo-link" + (l.tunnel ? " tunnel" : ""), "data-id": l.id }, gLinks);
      const hit = el("line", { x1: A.x + ox, y1: A.y + oy, x2: B.x + ox, y2: B.y + oy, class: "hit" }, g);
      const line = el("line", { x1: A.x + ox, y1: A.y + oy, x2: B.x + ox, y2: B.y + oy, class: "wire" }, g);
      const x = el("text", { x: (A.x + B.x) / 2 + ox, y: (A.y + B.y) / 2 + oy + 5, class: "cutmark" }, g);
      x.textContent = "✕";
      linkEls[l.id] = { g, line, l, p1: [A.x + ox, A.y + oy], p2: [B.x + ox, B.y + oy] };
      if (!l.tunnel) {
        g.addEventListener("click", () => api.cut(l.id));
        g.addEventListener("mousemove", e => showTip(e, linkTip(l)));
        g.addEventListener("mouseleave", hideTip);
      }
    });

    function linkTip(l) {
      const state = cut.has(l.id) ? '<span class="bad">cut</span>' : '<span class="ok">up</span>';
      const what = l.lag ? `LACP bundle ${l.lag}, cable ${l.member + 1} of 2` : "single cable";
      return `<b>${byId[l.a].label} ↔ ${byId[l.b].label}</b><div>${what} · ${state}</div><div class="muted">click to ${cut.has(l.id) ? "repair" : "cut"} it</div>`;
    }

    // ---- nodes
    const nodeEls = {};
    data.nodes.forEach(n => {
      const z = data.zones[n.zone] || { color: "#888" };
      let g;
      if (opts && opts.tiles) {
        // tile mode: a big icon square with the label under it (used where the map is shown small)
        const T = 66;
        g = el("g", { class: "topo-node tile", transform: `translate(${n.x - T / 2},${n.y - T / 2 - 8})`, tabindex: 0, "data-id": n.id }, gNodes);
        el("rect", { width: T, height: T, rx: 16, class: "box" }, g);
        el("rect", { width: T - 28, height: 4, x: 14, y: 6, rx: 2, fill: z.color }, g);
        el("path", { d: ICONS[n.kind] || ICONS.server, transform: `translate(${(T - 38) / 2},${(T - 38) / 2 + 3}) scale(2.4)`, class: "icon" }, g);
        const t = el("text", { x: T / 2, y: T + 19, class: "lbl", "text-anchor": "middle" }, g);
        t.textContent = n.label;
      } else {
        g = el("g", { class: "topo-node", transform: `translate(${n.x - W / 2},${n.y - H / 2})`, tabindex: 0, "data-id": n.id }, gNodes);
        const box = el("rect", { width: W, height: H, rx: 10, class: "box" }, g);
        el("rect", { width: 4, height: H - 16, x: 6, y: 8, rx: 2, fill: z.color }, g);
        el("path", { d: ICONS[n.kind] || ICONS.server, transform: "translate(16,14)", class: "icon" }, g);
        const t = el("text", { x: 38, y: 27, class: "lbl" }, g);
        t.textContent = n.label;
        // size the box to the label once fonts are ready
        const fit = () => { const w = Math.max(W, Math.ceil(t.getComputedTextLength()) + 50); box.setAttribute("width", w); g.setAttribute("transform", `translate(${n.x - w / 2},${n.y - H / 2})`); };
        fit(); if (document.fonts) document.fonts.ready.then(fit);
      }
      nodeEls[n.id] = g;
      g.addEventListener("mousemove", e => showTip(e, nodeTip(n)));
      g.addEventListener("mouseleave", hideTip);
      g.addEventListener("click", () => openPanel(n));
      g.addEventListener("keydown", e => { if (e.key === "Enter") openPanel(n); });
    });

    function list(items, cls) { return (items || []).map(i => `<li class="${cls}">${i}</li>`).join(""); }
    function nodeTip(n) {
      const z = data.zones[n.zone] || {};
      return `<b>${n.label}</b> <span class="muted">${n.kind}</span>
        <div class="zone"><i style="background:${z.color}"></i>${z.name || ""}</div>
        <div>${n.role}</div>
        <div class="muted mono">${n.ip || ""}</div>
        ${n.allow || n.deny ? `<ul>${list(n.allow, "ok")}${list(n.deny, "bad")}</ul>` : ""}
        <div class="muted">${n.config ? "click to see its config" : "click for details"}${down.has(n.id) ? ' · <span class="bad">DOWN</span>' : ""}</div>`;
    }

    function showTip(e, html) {
      tip.innerHTML = html; tip.classList.add("on");
      const r = root.getBoundingClientRect();
      let x = e.clientX - r.left + 16, y = e.clientY - r.top + 16;
      if (x + tip.offsetWidth > r.width) x = e.clientX - r.left - tip.offsetWidth - 16;
      if (y + tip.offsetHeight > r.height) y = Math.max(8, r.height - tip.offsetHeight - 8);
      tip.style.transform = `translate(${x}px,${y}px)`;
    }
    function hideTip() { tip.classList.remove("on"); }

    function openPanel(n) {
      hideTip();
      const z = data.zones[n.zone] || {};
      panel.innerHTML = `<button class="x" aria-label="close">✕</button>
        <div class="muted mono">${z.name || ""}</div><h4>${n.label}</h4><p>${n.role}</p>
        ${n.allow || n.deny ? `<ul>${list(n.allow, "ok")}${list(n.deny, "bad")}</ul>` : ""}
        ${n.config ? `<pre>${n.config.replace(/</g, "&lt;")}</pre>` : ""}
        <button class="kill">${down.has(n.id) ? "Power it back on" : "Power it off (break it)"}</button>`;
      panel.classList.add("on");
      panel.querySelector(".x").onclick = () => panel.classList.remove("on");
      panel.querySelector(".kill").onclick = () => { api.toggleNode(n.id); openPanel(n); };
    }

    // ---- packet animation
    function findLink(a, b) {
      const cands = data.links.filter(l => !l.tunnel && ((l.a === a && l.b === b) || (l.a === b && l.b === a)));
      const alive = cands.filter(l => !cut.has(l.id));
      return { link: alive[0] || null, failedOver: alive.length && alive[0].member === 1, all: cands };
    }
    function say(text, kind) {
      cap.innerHTML = text; cap.className = "topo-cap on " + (kind || "");
      if (onCaption) onCaption(text, kind);
    }

    function play(id) {
      const sc = data.scenarios.find(s => s.id === id);
      if (!sc) return;
      if (running) running.stop = true;
      const run = { stop: false }; running = run;
      gPk.innerHTML = "";
      Object.values(nodeEls).forEach(g => g.classList.remove("hot", "blocked"));
      const dot = el("circle", { r: 7, class: "pk" }, gPk);
      let i = 0;
      say(sc.title, "");
      const step = () => {
        if (run.stop) return;
        const here = sc.path[i];
        nodeEls[here].classList.add("hot");
        if (down.has(here)) { dot.classList.add("dead"); say(`${byId[here].label} is powered off — packet lost`, "bad"); return; }
        if (sc.captions && sc.captions[here] && i > 0) say(sc.captions[here], sc.block === here ? "bad" : "ok");
        if (sc.block === here) { dot.classList.add("dead"); nodeEls[here].classList.add("blocked"); return; }
        if (i === sc.path.length - 1) { say("✓ " + (sc.captions && sc.captions[here] || "Delivered"), "ok"); return; }
        const next = sc.path[i + 1];
        const f = findLink(here, next);
        if (!f.link) { dot.classList.add("dead"); say(`No cable left between ${byId[here].label} and ${byId[next].label} — outage`, "bad"); return; }
        if (f.failedOver) say(`Cable 1 is cut → LACP sends it over cable 2`, "warn");
        const L = linkEls[f.link.id];
        const fwd = f.link.a === here;
        const [x1, y1] = fwd ? L.p1 : L.p2, [x2, y2] = fwd ? L.p2 : L.p1;
        const t0 = performance.now(), dur = Math.max(350, Math.hypot(x2 - x1, y2 - y1) * 2.4);
        L.line.classList.add("lit");
        const anim = now => {
          if (run.stop) return;
          const p = Math.min(1, (now - t0) / dur), e = p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
          dot.setAttribute("cx", x1 + (x2 - x1) * e); dot.setAttribute("cy", y1 + (y2 - y1) * e);
          if (p < 1) requestAnimationFrame(anim);
          else { L.line.classList.remove("lit"); i++; setTimeout(step, sc.captions && sc.captions[next] ? 700 : 80); }
        };
        requestAnimationFrame(anim);
      };
      const s = byId[sc.path[0]];
      dot.setAttribute("cx", s.x); dot.setAttribute("cy", s.y);
      setTimeout(step, 250);
    }

    const api = {
      play,
      scenarios: data.scenarios,
      highlight(zones) {
        const on = zones && zones.length;
        data.nodes.forEach(n => {
          const hit = !!on && (zones.includes(n.zone) || zones.includes(n.id));
          nodeEls[n.id].classList.toggle("dim", !!on && !hit);
          nodeEls[n.id].classList.toggle("focus", hit);
        });
        // light the cables between two highlighted devices
        Object.values(linkEls).forEach(({ l, line }) => {
          const a = byId[l.a], b = byId[l.b], inZ = n => zones && (zones.includes(n.zone) || zones.includes(n.id));
          line.classList.toggle("focus", !!on && inZ(a) && inZ(b));
        });
      },
      cut(id) {
        cut.has(id) ? cut.delete(id) : cut.add(id);
        linkEls[id].g.classList.toggle("cut", cut.has(id));
        const l = linkEls[id].l;
        if (l.lag) {
          const both = data.links.filter(x => x.lag === l.lag).every(x => cut.has(x.id));
          say(cut.has(id) ? (both ? `Both cables of ${l.lag} cut — that part of the network is offline` : `Cable cut. ${l.lag} still has 1 cable: nobody notices.`) : "Cable repaired", cut.has(id) ? (both ? "bad" : "warn") : "ok");
        } else say(cut.has(id) ? "Single cable cut — no backup path here" : "Cable repaired", cut.has(id) ? "bad" : "ok");
      },
      toggleNode(id) {
        down.has(id) ? down.delete(id) : down.add(id);
        nodeEls[id].classList.toggle("down", down.has(id));
      },
      reset() {
        cut.forEach(id => linkEls[id].g.classList.remove("cut")); cut.clear();
        down.forEach(id => nodeEls[id].classList.remove("down")); down.clear();
        if (running) running.stop = true;
        gPk.innerHTML = ""; cap.className = "topo-cap";
        Object.values(nodeEls).forEach(g => g.classList.remove("hot", "blocked", "dim"));
      }
    };
    return api;
  }

  let cssDone = false;
  function injectCSS() {
    if (cssDone) return; cssDone = true;
    const s = document.createElement("style");
    s.textContent = `
.topo{position:relative;overflow:hidden;border-radius:inherit;--n:var(--topo-node,#fff);--s:var(--topo-stroke,#ddd);--t:var(--topo-text,#111);--m:var(--topo-muted,#888);--ln:var(--topo-link,#bbb);--a:var(--topo-accent,#7050ff);--ok:var(--topo-ok,#1fae5b);--bad:var(--topo-bad,#e5484d);font-family:var(--topo-font,system-ui)}
.topo-svg{width:100%;height:auto;display:block;overflow:visible}
.topo-link .wire{stroke:var(--ln);stroke-width:2;transition:stroke .2s}
.topo-link .hit{stroke:transparent;stroke-width:16;cursor:pointer}
.topo-link:hover .wire{stroke:var(--a)}
.topo-link.tunnel .wire{stroke-dasharray:6 6;stroke:var(--a);opacity:.5;animation:topodash 1s linear infinite}
.topo-link .wire.lit{stroke:var(--a);stroke-width:3.5}
.topo-link .cutmark{display:none;fill:var(--bad);font:700 16px var(--topo-font,system-ui);text-anchor:middle}
.topo-link.cut .wire{stroke:var(--bad);stroke-dasharray:4 5;opacity:.7}
.topo-link.cut .cutmark{display:block}
@keyframes topodash{to{stroke-dashoffset:-12}}
.topo-node{cursor:pointer;transition:opacity .3s}
.topo-node .box{fill:var(--n);stroke:var(--s);stroke-width:1.5;transition:stroke .2s,transform .2s}
.topo-node:hover .box,.topo-node:focus .box{stroke:var(--a);stroke-width:2.5}
.topo-node .icon{fill:none;stroke:var(--t);stroke-width:1.4;stroke-linecap:round;stroke-linejoin:round}
.topo-node .lbl{fill:var(--t);font:600 12px var(--topo-font,system-ui)}
.topo-node.hot .box{stroke:var(--a);stroke-width:2.5}
.topo-node.blocked .box{stroke:var(--bad);stroke-width:3;animation:toposhake .4s}
.topo-node.down{opacity:.35}.topo-node.down .box{stroke:var(--bad);stroke-dasharray:4 4}
.topo-node.dim{opacity:.18}
.topo-node.tile .lbl{font-size:16px}
.topo-node.tile .icon{stroke-width:.75}
.topo-node.focus .box{stroke:var(--a);stroke-width:2.5;filter:drop-shadow(0 0 10px var(--a))}
.topo-link .wire.focus{stroke:var(--a);stroke-width:3}
@keyframes toposhake{25%{transform:translateX(-3px)}75%{transform:translateX(3px)}}
.pk{pointer-events:none;fill:var(--a);filter:drop-shadow(0 0 6px var(--a))}.pk.dead{fill:var(--bad);filter:drop-shadow(0 0 8px var(--bad))}
.topo-tip{position:absolute;left:0;top:0;max-width:280px;padding:12px 14px;border-radius:12px;background:var(--topo-tip-bg,rgba(20,20,22,.92));color:var(--topo-tip-text,#f5f5f7);font-size:13px;line-height:1.45;pointer-events:none;opacity:0;transition:opacity .15s;backdrop-filter:blur(12px);box-shadow:0 10px 30px rgba(0,0,0,.25);z-index:5}
.topo-tip.on{opacity:1}
.topo-tip ul,.topo-panel ul{margin:6px 0;padding:0;list-style:none}
.topo-tip li:before,.topo-panel li:before{content:"✓ ";color:var(--ok)}.topo-tip li.bad:before,.topo-panel li.bad:before{content:"✕ ";color:var(--bad)}
.topo-tip .muted,.topo-panel .muted{opacity:.6}.topo .mono{font-family:var(--topo-mono,ui-monospace,monospace);font-size:12px}
.topo-tip .zone{display:flex;align-items:center;gap:6px;opacity:.8;font-size:12px}.topo-tip .zone i{width:8px;height:8px;border-radius:2px;display:inline-block}
.topo .ok{color:var(--ok)}.topo .bad{color:var(--bad)}
.topo-cap{position:absolute;left:12px;top:12px;padding:8px 12px;border-radius:999px;background:var(--topo-tip-bg,rgba(20,20,22,.9));color:var(--topo-tip-text,#fff);font-size:13px;opacity:0;transform:translateY(-6px);transition:.25s;max-width:min(420px,calc(100% - 24px))}
.topo-cap.on{opacity:1;transform:none}.topo-cap.bad{box-shadow:inset 0 0 0 1.5px var(--bad)}.topo-cap.ok{box-shadow:inset 0 0 0 1.5px var(--ok)}.topo-cap.warn{box-shadow:inset 0 0 0 1.5px #ffb020}
.topo-panel{position:absolute;top:0;right:0;bottom:0;width:min(420px,100%);overflow:auto;padding:22px;background:var(--topo-panel-bg,rgba(20,20,22,.96));color:var(--topo-tip-text,#f5f5f7);border-radius:inherit;transform:translateX(105%);transition:transform .35s cubic-bezier(.2,.8,.2,1);z-index:6;font-size:14px}
.topo-panel.on{transform:none}
.topo-panel h4{margin:4px 0 8px;font-size:22px}
.topo-panel pre{background:rgba(127,127,127,.15);padding:12px;border-radius:10px;font:12px/1.55 var(--topo-mono,ui-monospace,monospace);overflow:auto;white-space:pre}
.topo-panel button{font:inherit;cursor:pointer;border:0;background:rgba(127,127,127,.2);color:inherit;border-radius:999px;padding:8px 14px}
.topo-panel .x{position:absolute;top:14px;right:14px;padding:6px 10px}
.topo-panel .kill{margin-top:10px;background:var(--bad);color:#fff}
@media (max-width:760px){.topo-tip{display:none}.topo-panel{position:fixed;left:0;right:0;top:auto;bottom:0;width:100%;max-height:72vh;border-radius:22px 22px 0 0;transform:translateY(105%);z-index:100;padding:22px 18px 30px;box-shadow:0 -20px 50px rgba(0,0,0,.5)}.topo-panel.on{transform:none}.topo-cap{font-size:12px}}
`;
    document.head.appendChild(s);
  }

  window.Topo = { mount };
})();
