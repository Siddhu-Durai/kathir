"use strict";
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var DEMO = /[?&]demo=1/.test(location.search);
  var BASE = DEMO ? "demo-data/" : "data/";
  var KEY = "farmprice.v1";
  var S = { lang: "en", crop: null, market: "region", range: "1y", nutG: 450, costs: 0, offer: "", unit: "kg",
            pin: "", place: null };
  var meta = null, data = null, cache = {};

  // ---------- storage ----------
  function load() { try { var o = JSON.parse(localStorage.getItem(KEY) || "{}"); for (var k in o) if (k in S) S[k] = o[k]; } catch (e) {} }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }

  // ---------- helpers ----------
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function T(k, vars) {
    var s = (I18N[S.lang] && I18N[S.lang][k]) || I18N.en[k] || k;
    if (vars) for (var v in vars) s = s.split("{" + v + "}").join(vars[v]);
    return s;
  }
  function inr(n) { return n == null || isNaN(n) ? "-" : Math.round(n).toLocaleString("en-IN"); }
  function rs(n, d) { return n == null || isNaN(n) ? "-" : "₹" + (d != null ? n.toFixed(d) : inr(n)); }
  function dstr(iso) {
    var d = new Date(iso + "T00:00:00Z");
    return d.toLocaleDateString(S.lang === "ta" ? "ta-IN" : "en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  }
  function dshort(ms) { return new Date(ms).toLocaleDateString(S.lang === "ta" ? "ta-IN" : "en-IN", { day: "numeric", month: "short", timeZone: "UTC" }); }
  function ms(iso) { return Date.parse(iso + "T00:00:00Z"); }
  function daysSince(iso) {
    var now = new Date(), t = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((t - ms(iso)) / 86400000);
  }
  function isCoconut() { return S.crop === "coconut"; }
  function cropName(c) { return S.lang === "ta" ? c.name_ta : c.name_en; }
  function view() { return !data ? null : (S.market === "region" ? data.region : data.markets[S.market] || data.region); }

  // ---------- chart ----------
  function niceTicks(lo, hi, n) {
    var span = hi - lo || 1, step = Math.pow(10, Math.floor(Math.log10(span / n))), err = span / n / step;
    step *= err >= 7 ? 10 : err >= 3 ? 5 : err >= 1.5 ? 2 : 1;
    var a = Math.floor(lo / step) * step, out = [];
    for (var v = a; v <= hi + step * 0.001; v += step) out.push(v);
    return out;
  }
  function drawChart(el, o) {
    var W = o.w || 720, H = o.h || 270, L = 54, R = 16, Tp = 12, B = 28;
    var xs = [], ys = [];
    o.series.forEach(function (s) { s.pts.forEach(function (p) { xs.push(p[0]); ys.push(p[1]); }); });
    (o.band || []).forEach(function (p) { xs.push(p[0]); ys.push(p[1], p[2]); });
    (o.hlines || []).forEach(function (h) { ys.push(h.y); });
    if (!xs.length) { el.innerHTML = ""; return; }
    var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs);
    var y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys), pad = (y1 - y0) * 0.08 || y1 * 0.05;
    y0 -= pad; y1 += pad;
    var yt = niceTicks(y0, y1, 4); y0 = Math.min(y0, yt[0]); y1 = Math.max(y1, yt[yt.length - 1]);
    function X(v) { return L + (v - x0) / ((x1 - x0) || 1) * (W - L - R); }
    function Y(v) { return Tp + (1 - (v - y0) / ((y1 - y0) || 1)) * (H - Tp - B); }
    var g = "";
    yt.forEach(function (v) {
      g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" style="stroke:var(--grid)" stroke-width="1"/>' +
           '<text x="' + (L - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end" font-size="11" style="fill:var(--text2)">' + o.yFmt(v) + '</text>';
    });
    var nx = 5;
    for (var i = 0; i <= nx; i++) {
      var xv = x0 + (x1 - x0) * i / nx;
      g += '<text x="' + X(xv) + '" y="' + (H - 8) + '" text-anchor="' + (i === 0 ? "start" : i === nx ? "end" : "middle") + '" font-size="11" style="fill:var(--text2)">' + esc(o.xFmt(xv)) + '</text>';
    }
    if (o.band && o.band.length) {
      var top = o.band.map(function (p) { return X(p[0]) + "," + Y(p[2]); });
      var bot = o.band.slice().reverse().map(function (p) { return X(p[0]) + "," + Y(p[1]); });
      g += '<polygon points="' + top.concat(bot).join(" ") + '" style="fill:' + o.bandColor + '" opacity="0.2"/>';
    }
    (o.hlines || []).forEach(function (h) {
      g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(h.y) + '" y2="' + Y(h.y) + '" style="stroke:var(--text2)" stroke-width="1.2" stroke-dasharray="5 4"/>' +
           '<text x="' + (W - R - 2) + '" y="' + (Y(h.y) - 4) + '" text-anchor="end" font-size="11" style="fill:var(--text2)">' + esc(h.label) + '</text>';
    });
    o.series.forEach(function (s) {
      g += '<polyline fill="none" stroke-linejoin="round" stroke-linecap="round" stroke-width="2" ' + (s.dash ? 'stroke-dasharray="6 4" ' : "") +
           'style="stroke:' + s.color + '" points="' + s.pts.map(function (p) { return X(p[0]).toFixed(1) + "," + Y(p[1]).toFixed(1); }).join(" ") + '"/>';
    });
    g += '<g class="hv" style="display:none"><line y1="' + Tp + '" y2="' + (H - B) + '" style="stroke:var(--text2)" stroke-width="1"/>' +
         o.series.map(function () { return '<circle r="4.5" style="fill:var(--surface)" stroke-width="2"/>'; }).join("") + "</g>";
    var label = o.series.map(function (s) { return s.name; }).join(", ");
    el.innerHTML = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(o.title + ": " + label) + '">' + g + "</svg>" +
      '<div class="tip" style="display:none"></div>' +
      (o.series.length > 1 || o.band ? '<div class="legend">' + o.series.map(function (s) { return '<span><i style="background:' + s.color + '"></i>' + esc(s.name) + "</span>"; }).join("") +
        (o.band ? '<span><i style="background:' + o.bandColor + ';opacity:.4;height:9px"></i>' + esc(o.bandName) + "</span>" : "") + "</div>" : "");
    var svg = el.querySelector("svg"), tip = el.querySelector(".tip"), hv = svg.querySelector(".hv");
    function move(ev) {
      var r = svg.getBoundingClientRect(), px = (ev.clientX - r.left) / r.width * W;
      var xv = x0 + (px - L) / (W - L - R) * (x1 - x0);
      var rows = [], best = null;
      o.series.forEach(function (s, si) {
        var lo = 0, hi = s.pts.length - 1;
        while (lo < hi) { var m = (lo + hi) >> 1; if (s.pts[m][0] < xv) lo = m + 1; else hi = m; }
        if (lo > 0 && Math.abs(s.pts[lo - 1][0] - xv) < Math.abs(s.pts[lo][0] - xv)) lo--;
        var p = s.pts[lo]; if (!best || Math.abs(p[0] - xv) < Math.abs(best - xv)) best = p[0];
        rows.push([si, p]);
      });
      if (best == null) return;
      hv.style.display = "";
      hv.querySelector("line").setAttribute("x1", X(best)); hv.querySelector("line").setAttribute("x2", X(best));
      var circles = hv.querySelectorAll("circle"), html = "<b>" + esc(dstr(new Date(best).toISOString().slice(0, 10))) + "</b>";
      rows.forEach(function (rw, k) {
        circles[k].setAttribute("cx", X(rw[1][0])); circles[k].setAttribute("cy", Y(rw[1][1])); circles[k].style.stroke = o.series[rw[0]].color;
        html += "<br>" + esc(o.series[rw[0]].name) + ": " + o.tipFmt(rw[1][1]);
      });
      if (o.band) {
        var bp = null; o.band.forEach(function (p) { if (!bp || Math.abs(p[0] - best) < Math.abs(bp[0] - best)) bp = p; });
        if (bp && Math.abs(bp[0] - best) < 4 * 86400000) html += "<br>" + esc(o.bandName) + ": " + o.tipFmt(bp[1]) + " - " + o.tipFmt(bp[2]);
      }
      tip.innerHTML = html; tip.style.display = "";
      var left = X(best) / W * r.width + 10; if (left > r.width - 170) left -= 190;
      tip.style.left = Math.max(0, left) + "px"; tip.style.top = "6px";
    }
    function leave() { hv.style.display = "none"; tip.style.display = "none"; }
    svg.addEventListener("pointermove", move); svg.addEventListener("pointerdown", move); svg.addEventListener("pointerleave", leave);
  }

  function drawBars(el, idx, cur) {
    var W = 540, H = 240, L = 44, R = 10, Tp = 14, B = 26, vals = idx.map(function (v) { return (v - 1) * 100; });
    var m = Math.max(5, Math.ceil(Math.max.apply(null, vals.map(Math.abs)) / 5) * 5);
    function Y(v) { return Tp + (1 - (v + m) / (2 * m)) * (H - Tp - B); }
    var names = S.lang === "ta" ? ["ஜன", "பிப்", "மார்", "ஏப்", "மே", "ஜூன்", "ஜூலை", "ஆக", "செப்", "அக்", "நவ", "டிச"] : ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    var g = "", bw = (W - L - R) / 12;
    [-m, -m / 2, 0, m / 2, m].forEach(function (v) {
      g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" style="stroke:' + (v === 0 ? "var(--text2)" : "var(--grid)") + '"/>' +
           '<text x="' + (L - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end" font-size="11" style="fill:var(--text2)">' + (v > 0 ? "+" : "") + v + '%</text>';
    });
    vals.forEach(function (v, i) {
      var x = L + i * bw + bw * 0.18, w = bw * 0.64, y = Math.min(Y(v), Y(0)), h = Math.max(1, Math.abs(Y(v) - Y(0)));
      g += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="3" style="fill:' + (i === cur ? "var(--s1)" : "var(--muted-bar)") + '"><title>' +
           esc(names[i] + ": " + (v > 0 ? "+" : "") + v.toFixed(1) + "%") + "</title></rect>" +
           '<text x="' + (x + w / 2) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="11" style="fill:var(--text2)">' + esc(names[i]) + "</text>";
      if (i === cur || Math.abs(v) >= m * 0.6) g += '<text x="' + (x + w / 2) + '" y="' + (v >= 0 ? y - 3 : y + h + 11) + '" text-anchor="middle" font-size="10" style="fill:var(--text)">' + (v > 0 ? "+" : "") + v.toFixed(0) + "</text>";
    });
    el.innerHTML = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(T("seasonal")) + '">' + g + "</svg>";
  }

  // ---------- render ----------
  function renderStatic() {
    document.documentElement.lang = S.lang === "ta" ? "ta" : "en";
    $("t-title").textContent = T("title"); $("t-tagline").textContent = T("tagline");
    $("l-crop").textContent = T("crop"); $("l-market").textContent = T("market");
    $("lang").textContent = T("lang"); document.title = T("doc_title");
    $("h-hist").textContent = T("hist"); $("h-outlook").textContent = T("outlook"); $("h-seasonal").textContent = T("seasonal");
    $("sources").innerHTML = "<h2>" + esc(T("sources")) + "</h2><p>" + esc(T("about")) + "</p>" + ["src1", "src2", "src3", "src4", "src5"].map(function (k) { return "<p>" + esc(T(k)) + "</p>"; }).join("");
    $("foot").textContent = meta ? T("updated", { d: dstr(meta.generated.slice(0, 10)) }) : "";
    var rg = $("range");
    rg.innerHTML = [["90", "r30"], ["1y", "r1y"], ["all", "rall"]].map(function (r) {
      return '<button type="button" data-r="' + r[0] + '" aria-pressed="' + (S.range === r[0]) + '">' + esc(T(r[1])) + "</button>";
    }).join("");
    Array.prototype.forEach.call(rg.querySelectorAll("button"), function (b) {
      b.onclick = function () { S.range = b.getAttribute("data-r"); save(); renderStatic(); renderCharts(); };
    });
  }

  function renderSelectors() {
    var cs = $("crop");
    cs.innerHTML = (meta ? meta.crops : []).map(function (c) {
      return '<option value="' + esc(c.id) + '"' + (c.id === S.crop ? " selected" : "") + ">" + esc(cropName(c)) + (c.has_data ? "" : " (-)") + "</option>";
    }).join("");
    var ms_ = $("market"), opts = '<option value="region">' + esc(T("all_tn")) + "</option>";
    if (data) {
      Object.keys(data.markets).sort(function (a, b) { return data.markets[a].name.localeCompare(data.markets[b].name); }).forEach(function (k) {
        var m = data.markets[k];
        opts += '<option value="' + esc(k) + '"' + (k === S.market ? " selected" : "") + ">" + esc(m.name + (m.district ? " (" + m.district + ")" : "")) + "</option>";
      });
    }
    ms_.innerHTML = opts; ms_.value = (data && (S.market === "region" || data.markets[S.market])) ? S.market : "region";
  }

  function renderBanners() {
    var b = "";
    if (DEMO || (data && data.synthetic)) b += '<div class="banner demo">' + esc(T("demo_banner")) + "</div>";
    var v = view();
    if (v) {
      var n = daysSince(v.stats.last_date);
      if (!DEMO && !(data && data.synthetic)) {
        if (n > 7) b += '<div class="banner bad">' + esc(T("stale_bad", { n: n })) + "</div>";
        else if (n > 2) b += '<div class="banner warn">' + esc(T("stale_warn", { n: n })) + "</div>";
      }
      if (v.suspect_latest) b += '<div class="banner warn">' + esc(T("suspect")) + "</div>";
    }
    if (meta && meta.fetch_status && meta.fetch_status.ok === false) b += '<div class="banner warn">' + esc(T("fetch_failed")) + "</div>";
    $("banners").innerHTML = b;
  }

  function renderToday() {
    var v = view(), st = v.stats, coco = isCoconut(), kg = st.last / 100;
    var nut = coco ? kg * S.nutG / 1000 : null;
    var h = "<h2>" + esc(T("today")) + (S.market !== "region" ? " - " + esc(v.name) : "") + '</h2><div class="big">' + rs(kg, 1) + " <small>" + esc(T("per_kg")) + "</small></div>" +
      '<div class="muted">' + rs(st.last) + " " + esc(T("per_qtl")) + " &middot; " + esc(T("reported", { d: dstr(st.last_date) })) + "</div>";
    if (coco) h += '<div class="muted">' + rs(nut, 1) + " " + esc(T("per_nut")) + " &middot; " + rs(nut * 1000) + " " + esc(T("per_1000")) + "</div>";
    h += '<div class="kv">' +
      '<div><b>' + rs(st.min / 100, 1) + " - " + rs(st.max / 100, 1) + "</b><span>" + esc(T("range")) + " (" + esc(T("per_kg")) + ")</span></div>" +
      '<div><b>' + rs(st.avg7 / 100, 1) + "</b><span>" + esc(T("avg7")) + "</span></div>" +
      '<div><b>' + rs(st.avg30 / 100, 1) + "</b><span>" + esc(T("avg30")) + "</span></div>" +
      '<div><b>' + rs(st.avg90 / 100, 1) + "</b><span>" + esc(T("avg90")) + "</span></div></div>";
    if (st.pct90 != null) h += '<p class="muted">' + esc(T("pct90", { p: st.pct90 })) + "</p>";
    if (data.msp) h += '<p class="muted">' + esc(T("msp") + ": " + T("msp_note", { v: rs(data.msp.value), s: data.msp.season })) + "</p>";
    h += '<p class="muted">' + esc(T("obs", { n: inr(data.observations), d: dstr(data.first_date) })) + "</p>";
    $("today").innerHTML = h;
  }

  function renderSignal() {
    var v = view(), sg = v.signal, el = $("signal");
    var h = "<h2>" + esc(T("signal")) + "</h2>";
    if (!sg) { el.innerHTML = h; return; }
    h += '<span class="pill ' + sg.label + '">' + esc(T("s_" + sg.label)) + '</span> <span class="muted">' + esc(sg.confidence === "medium" ? T("conf_med") : T("conf_low")) + "</span>";
    h += "<h3>" + esc(T("why")) + '</h3><ul class="why">' + sg.reasons.map(function (r) { return "<li>" + esc(T("r_" + r.k, { v: r.v })) + "</li>"; }).join("") + "</ul>";
    h += '<p class="muted">' + esc(T("score_note", { s: sg.score })) + "</p>";
    var bt = v.backtest;
    h += "<h3>" + esc(T("bt_title")) + "</h3>";
    if (!bt || !bt.available) h += '<p class="muted">' + esc(T("bt_na")) + "</p>";
    else {
      h += '<p class="muted">' + ["wait", "sell"].filter(function (k) { return bt.by[k]; }).map(function (k) {
        return esc(T("bt_line", { lab: T("bt_" + k), n: bt.by[k].n, avg: (bt.by[k].avg > 0 ? "+" : "") + bt.by[k].avg })) + "<br>";
      }).join("") + "</p>";
      h += '<p class="muted"><b>' + esc(bt.verdict === "edge" ? T("bt_edge", { w: bt.works.map(function (k) { return T("bt_" + k); }).join(", ") }) : T("bt_noedge")) + "</b></p>";
    }
    if (v.stickiness != null) h += '<p class="muted">' + esc(T("sticky", { p: Math.round(v.stickiness * 100) })) + "</p>";
    h += '<p class="muted">' + esc(T("caution")) + "</p>";
    el.innerHTML = h;
  }

  function offerPerKg() {
    var o = parseFloat(S.offer); if (!(o > 0)) return null;
    var g = S.nutG > 0 ? S.nutG : 450;
    return S.unit === "nut" ? o / (g / 1000) : S.unit === "k" ? o / g : S.unit === "qtl" ? o / 100 : o;
  }
  function renderBargain() {
    var coco = isCoconut(), el = $("bargain");
    var units = (coco ? [["nut", "u_nut"], ["k", "u_1000"]] : []).concat([["kg", "u_kg"], ["qtl", "u_qtl"]]);
    if (!units.some(function (u) { return u[0] === S.unit; })) S.unit = "kg";
    var h = "<h2>" + esc(T("bargain")) + '</h2><p class="note">' + esc(T("bargain_intro")) + '</p><div class="form">' +
      '<label>' + esc(T("offer")) + '<input id="b-offer" type="number" inputmode="decimal" min="0" step="any" value="' + esc(S.offer) + '"></label>' +
      '<label>&nbsp;<select id="b-unit">' + units.map(function (u) { return '<option value="' + u[0] + '"' + (u[0] === S.unit ? " selected" : "") + ">" + esc(T(u[1])) + "</option>"; }).join("") + "</select></label>" +
      '<label>' + esc(T("costs")) + '<input id="b-costs" type="number" inputmode="decimal" min="0" step="any" value="' + esc(S.costs) + '"></label>' +
      (coco ? '<label>' + esc(T("nut_weight")) + '<input id="b-nut" type="number" inputmode="decimal" min="50" step="any" value="' + esc(S.nutG) + '"></label>' : "") +
      '</div><p class="note">' + esc(T("costs_hint")) + (coco ? " " + esc(T("nut_hint")) : "") + '</p><div id="b-out" aria-live="polite"></div>';
    el.innerHTML = h;
    function upd() { S.offer = $("b-offer").value; S.unit = $("b-unit").value; S.costs = parseFloat($("b-costs").value) || 0;
      if ($("b-nut")) S.nutG = parseFloat($("b-nut").value) || 450; save(); bargainOut(); }
    ["b-offer", "b-unit", "b-costs", "b-nut"].forEach(function (id) { var e = $(id); if (e) { e.oninput = upd; e.onchange = upd; } });
    bargainOut();
  }
  function bargainOut() {
    var v = view(), st = v.stats, coco = isCoconut(), g = S.nutG > 0 ? S.nutG : 450, c = parseFloat(S.costs) || 0;
    var ref = st.last / 100 - c, ask = Math.max(st.last, st.avg7) / 100 - c;
    function line(kg) { return rs(kg, 1) + " " + T("per_kg") + (coco ? " &middot; " + rs(kg * g / 1000, 2) + " " + esc(T("per_nut")) + " &middot; " + rs(kg * g) + " " + esc(T("per_1000")) : ""); }
    var h = "";
    if (ref > 0) {
      h += '<div class="result"><b>' + esc(T("ref_price")) + ":</b> " + line(ref) + '<br><span class="muted">' + esc(T("ref_note")) + "</span></div>";
      var o = offerPerKg();
      if (o == null) h += '<p class="muted">' + esc(T("v_none")) + "</p>";
      else {
        var d = o / ref - 1, k = d >= 0.02 ? ["v_above", "good"] : d >= -0.02 ? ["v_fair", "good"] : d >= -0.08 ? ["v_below", "mid"] : ["v_far", "low"];
        h += '<div class="result ' + k[1] + '"><b>' + esc(T("your_offer")) + ":</b> " + rs(o, 1) + " " + esc(T("per_kg")) + " (" + (d >= 0 ? "+" : "") + (d * 100).toFixed(1) + "% " + esc(T("diff_vs")) + ")<br>" + esc(T(k[0])) + "</div>";
        if (d < 0.02 && ask > o) h += '<div class="result"><b>' + esc(T("counter")) + ":</b> " + rs(ref, 1) + " - " + rs(ask, 1) + " " + esc(T("per_kg")) +
          (coco ? " (" + rs(ref * g / 1000, 2) + " - " + rs(ask * g / 1000, 2) + " " + esc(T("per_nut")) + ")" : "") + '<br><span class="muted">' + esc(T("counter_note")) + "</span></div>";
      }
    }
    $("b-out").innerHTML = h;
  }

  function renderCharts() {
    var v = view(); if (!v) return;
    var ser = v.series.map(function (r) { return [ms(r[0]), r[1] / 100]; });
    var last = ser[ser.length - 1][0], cut = S.range === "90" ? last - 90 * 86400000 : S.range === "1y" ? last - 365 * 86400000 : 0;
    var pts = ser.filter(function (p) { return p[0] >= cut; });
    var hl = data.msp ? [{ y: data.msp.value / 100, label: T("msp") + " " + rs(data.msp.value / 100, 1) }] : [];
    var name = T("market") === "" ? "" : (S.market === "region" ? T("all_tn").split(" (")[0] : v.name);
    var fk = function (n) { return rs(n, 1); };
    drawChart($("c-hist"), { title: T("hist"), series: [{ name: name + " (" + T("per_kg") + ")", color: "var(--s1)", pts: pts }], hlines: hl,
      yFmt: function (n) { return "₹" + n.toFixed(0); }, tipFmt: fk, xFmt: function (x) { return new Date(x).toLocaleDateString(S.lang === "ta" ? "ta-IN" : "en-IN", { month: "short", year: "2-digit", timeZone: "UTC" }); } });

    var ol = v.outlook;
    if (ol) {
      var recent = ser.filter(function (p) { return p[0] >= last - 90 * 86400000; });
      var mid = [[last, ser[ser.length - 1][1]]].concat(ol.weeks.map(function (w) { return [ms(w.date), w.mid / 100]; }));
      var band = [[last, ser[ser.length - 1][1], ser[ser.length - 1][1]]].concat(ol.weeks.map(function (w) { return [ms(w.date), w.low / 100, w.high / 100]; }));
      drawChart($("c-outlook"), { title: T("outlook"), series: [{ name: T("hist"), color: "var(--s1)", pts: recent }, { name: T("outlook"), color: "var(--s2)", pts: mid, dash: true }],
        band: band, bandColor: "var(--s2)", bandName: S.lang === "ta" ? "வரம்பு" : "Likely range", w: 540, h: 260,
        yFmt: function (n) { return "₹" + n.toFixed(0); }, tipFmt: fk, xFmt: dshort });
      $("n-outlook").textContent = T("outlook_note") + (ol.method === "flat" ? " " + T("outlook_flat") : "");
    } else { $("c-outlook").innerHTML = ""; $("n-outlook").textContent = ""; }

    var se = v.seasonal;
    if (se) {
      drawBars($("c-seasonal"), se.index, new Date().getMonth());
      $("n-seasonal").textContent = se.source === "region" ? T("seasonal_region") + " " + T("seasonal_note", { y: se.years }) : T("seasonal_note", { y: se.years });
    } else { $("c-seasonal").innerHTML = ""; $("n-seasonal").textContent = T("seasonal_none"); }
  }

  function renderMarkets() {
    var keys = Object.keys(data.markets), reg = data.region.stats.last;
    if (!keys.length) { $("markets").innerHTML = ""; return; }
    keys.sort(function (a, b) { return data.markets[b].stats.last - data.markets[a].stats.last; });
    var h = "<h2>" + esc(T("markets")) + '</h2><div class="tablewrap"><table><thead><tr><th>' + esc(T("th_market")) + "</th><th>" + esc(T("th_district")) + '</th><th class="n">' + esc(T("th_last")) + " (" + esc(T("per_kg")) + ')</th><th>' + esc(T("th_date")) +
      '</th><th class="n">' + esc(T("th_avg7")) + '</th><th class="n">' + esc(T("th_vs")) + "</th></tr></thead><tbody>";
    keys.forEach(function (k) {
      var m = data.markets[k], d = (m.stats.last / reg - 1) * 100;
      h += '<tr data-k="' + esc(k) + '" tabindex="0"' + (k === S.market ? ' class="sel"' : "") + "><td>" + esc(m.name) + "</td><td>" + esc(m.district) + '</td><td class="n">' + rs(m.stats.last / 100, 1) + "</td><td>" + esc(dstr(m.stats.last_date)) +
        '</td><td class="n">' + rs(m.stats.avg7 / 100, 1) + '</td><td class="n">' + (d >= 0 ? "+" : "") + d.toFixed(1) + "%</td></tr>";
    });
    $("markets").innerHTML = h + "</tbody></table></div>";
    Array.prototype.forEach.call($("markets").querySelectorAll("tbody tr"), function (tr) {
      function pick() { setMarket(tr.getAttribute("data-k")); window.scrollTo({ top: 0, behavior: "smooth" }); }
      tr.onclick = pick; tr.onkeydown = function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } };
    });
  }

  function renderNoData() {
    var el = $("nodata");
    if (data) { el.hidden = true; $("content").hidden = false; return; }
    $("content").hidden = true; el.hidden = false;
    el.innerHTML = "<h2>" + esc(T("nodata_title")) + "</h2><p>" + esc(T("nodata_body")) + "</p>" + (DEMO ? "" : '<p><a class="btn" style="display:inline-block;text-decoration:none" href="?demo=1">' + esc(T("nodata_demo")) + "</a></p>");
  }

  function renderAll() {
    renderStatic(); renderSelectors(); renderNoData(); renderBanners();
    if (data) { renderToday(); renderSignal(); renderBargain(); renderCharts(); renderMarkets(); }
    renderWeather();
  }

  // ---------- weather ----------
  function wcls(d, i) {
    var rain = d.precipitation_sum[i] || 0, p = d.precipitation_probability_max ? d.precipitation_probability_max[i] : 0;
    return rain < 1 && p < 30 ? "good" : rain >= 5 || p >= 60 ? "bad" : "ok";
  }
  function renderWeather() {
    var pl = S.place, h = "<h2>" + esc(T("weather")) + '</h2><div class="row"><label>' + esc(T("pincode")) + '<input id="w-pin" inputmode="numeric" maxlength="6" value="' + esc(S.pin) + '" placeholder="638115"></label><button class="btn" id="w-go" type="button">' + esc(T("find")) + "</button></div>";
    h += '<p class="note" id="w-msg">' + (pl ? esc(T("place") + ": " + pl.name + (pl.district ? " - " + T("district_is", { d: pl.district }) : "")) : esc(T("w_hint"))) + '</p><div id="w-out"></div>';
    $("weather").innerHTML = h;
    $("w-go").onclick = findPin; $("w-pin").onkeydown = function (e) { if (e.key === "Enter") findPin(); };
    if (pl) loadWeather();
  }
  function jget(url) { return fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  function findPin() {
    var pin = $("w-pin").value.replace(/\D/g, ""); S.pin = pin; var msg = $("w-msg");
    if (pin.length !== 6) { msg.textContent = T("w_nopin"); return; }
    msg.textContent = T("loading");
    jget("https://api.postalpincode.in/pincode/" + pin).then(function (r) {
      var rec = r && r[0]; if (!rec || rec.Status !== "Success" || !rec.PostOffice || !rec.PostOffice.length) throw new Error("nopin");
      var po = rec.PostOffice, state = po[0].State, district = po[0].District, names = po.map(function (p) { return p.Name; }).concat([district]);
      var i = 0;
      function next() {
        if (i >= names.length) throw new Error("nogeo");
        return jget("https://geocoding-api.open-meteo.com/v1/search?count=10&country_code=IN&name=" + encodeURIComponent(names[i++])).then(function (g) {
          var hit = (g.results || []).filter(function (x) { return x.admin1 === state; })[0];
          return hit ? { name: po[0].Name + ", " + district, lat: hit.latitude, lon: hit.longitude, district: district } : next();
        });
      }
      return next();
    }).then(function (pl) {
      S.place = pl; save();
      var key = Object.keys(data ? data.markets : {}).filter(function (k) { return data.markets[k].district.toLowerCase() === pl.district.toLowerCase(); })[0];
      if (key && S.market === "region") { S.market = key; save(); renderAll(); $("w-msg").textContent += " " + T("market_picked", { m: data.markets[key].name }); }
      else renderWeather();
    }).catch(function (e) { $("w-msg").textContent = e && (e.message === "nopin" || e.message === "nogeo") ? T("w_nopin") : T("w_fail"); });
  }
  function loadWeather() {
    var pl = S.place, out = $("w-out");
    out.textContent = T("loading");
    jget("https://api.open-meteo.com/v1/forecast?latitude=" + pl.lat + "&longitude=" + pl.lon + "&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max&timezone=auto&forecast_days=7")
      .then(function (w) {
        var d = w.daily;
        out.innerHTML = '<div class="wdays">' + d.time.map(function (t, i) {
          var c = wcls(d, i), lab = c === "good" ? T("w_good") : c === "bad" ? T("w_bad") : T("w_ok");
          return '<div class="wd"><b>' + esc(dstr(t)) + "</b>" + Math.round(d.temperature_2m_min[i]) + "&deg; / " + Math.round(d.temperature_2m_max[i]) + "&deg;C<br>" + esc(T("w_rain")) + " " + (d.precipitation_sum[i] || 0).toFixed(1) + " mm" +
            (d.precipitation_probability_max ? " (" + d.precipitation_probability_max[i] + "%)" : "") + '<br><span class="tag2 ' + c + '">' + esc(lab) + "</span></div>";
        }).join("") + "</div>";
      }).catch(function () { out.textContent = T("w_fail"); });
  }

  // ---------- data ----------
  function setMarket(k) { S.market = k; save(); renderAll(); }
  function loadCrop(id) {
    S.crop = id; save();
    var entry = meta.crops.filter(function (c) { return c.id === id; })[0];
    if (!entry || !entry.has_data) { data = null; renderAll(); return Promise.resolve(); }
    if (cache[id]) { data = cache[id]; fixMarket(); renderAll(); return Promise.resolve(); }
    return fetch(BASE + id + ".json?v=" + encodeURIComponent(meta.generated), { cache: "no-cache" }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (j) { cache[id] = data = j; fixMarket(); renderAll(); })
      .catch(function () { data = null; renderAll(); $("nodata").hidden = false; $("nodata").textContent = T("err_load"); });
  }
  function fixMarket() { if (S.market !== "region" && !(data && data.markets[S.market])) S.market = "region"; }

  function init() {
    load();
    $("lang").onclick = function () { S.lang = S.lang === "en" ? "ta" : "en"; save(); renderAll(); };
    $("crop").onchange = function () { S.market = "region"; loadCrop($("crop").value); };
    $("market").onchange = function () { setMarket($("market").value); };
    renderStatic();
    fetch(BASE + "meta.json", { cache: "no-store" }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (m) {
      meta = m;
      var withData = m.crops.filter(function (c) { return c.has_data; }), def = m.crops.filter(function (c) { return c.default && c.has_data; })[0] || withData[0] || m.crops[0];
      var want = m.crops.filter(function (c) { return c.id === S.crop; })[0] || def;
      return want ? loadCrop(want.id) : (data = null, renderAll());
    }).catch(function () { meta = null; data = null; renderAll(); });
  }
  init();
})();
