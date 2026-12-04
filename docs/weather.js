"use strict";
/* Kathir - farm weather tab.
   Weather is fetched live from Open-Meteo every time the tab is opened (and at most every 30 minutes
   while it stays open), so it is always today's forecast - nothing here is stored on the server. */
(function () {
  var KA = window.KA, $ = function (id) { return document.getElementById(id); };

  var STR = {
    en: {
      wx_title: "Weather for your farm", wx_search_ph: "Pincode (6 digits) or village / town name", wx_search: "Search",
      wx_refresh: "Refresh", wx_myplaces: "My places", wx_save: "Save place", wx_saved: "Saved", wx_remove: "Remove",
      wx_nick_ph: "Nickname, e.g. North field", wx_looking: "Looking up “{q}”…", wx_pick: "Several places match. Pick one:",
      wx_nf_pin: "Could not find that place. Check the pincode, or try the village or town name.",
      wx_nf_name: "Could not find that place. Check the spelling, or try a nearby larger town.",
      wx_fail: "Could not load the weather. Check your internet connection and try again.", wx_retry: "Try again",
      wx_loading: "Loading forecast…", wx_updated: "Updated {t}", wx_now: "Now", wx_today: "Today",
      wx_highlow: "High / low", wx_raintoday: "Rain today", wx_rain3: "Rain, next 3 days", wx_et3: "Crop water loss, next 3 days",
      wx_rain7p: "Rain, last 7 days", wx_rain30p: "Rain, last 30 days", wx_soil: "Soil moisture today",
      wx_watch: "What to watch in the next 7 days", wx_clear: "All clear",
      wx_clear_t: "No heavy rain, strong gusts, heat or cold flagged in the next 7 days.",
      wx_a_rain_h: "Heavy rain", wx_a_rain_t: "{d}: about {v} mm expected. Check field drainage and hold fertiliser and spraying.",
      wx_a_gust_h: "Strong gusts", wx_a_gust_t: "{d}: gusts up to {v} km/h. Tall or heavy-fruit crops (such as banana) can be damaged; consider propping.",
      wx_a_heat_h: "Heat", wx_a_heat_t: "{d}: high near {v}°C. Water stress is likely; irrigate in the early morning or evening.",
      wx_a_cool_h: "Cool night", wx_a_cool_t: "{d}: low near {v}°C.",
      wx_water: "Water",
      wx_w_ok: "Next 3 days: forecast rain ({r} mm) is at least the crop water loss ({e} mm). You may be able to delay irrigation. Check soil moisture in the field first.",
      wx_w_low: "Next 3 days: forecast rain ({r} mm) is less than the crop water loss ({e} mm). Irrigation may be needed, depending on your crop and soil.",
      wx_w_7: "Next 7 days: forecast rain {r} mm against crop water loss {e} mm. Crop water loss is the reference value (ET0); a real crop uses a share of it that depends on the crop and its growth stage.",
      wx_days: "Next 5 days", wx_wind: "wind up to {v} km/h", wx_chance: "{p}% chance",
      wx_f_field: "Sowing, planting, fertiliser", wx_f_spray: "Spraying", wx_f_harvest: "Harvest and drying",
      wx_nowin: "No good window", wx_r_good: "Good", wx_r_caution: "Caution", wx_r_avoid: "Avoid", wx_r_none: "No data",
      wx_rainchart: "Rain per day (mm): last 30 days and next 7 days", wx_past: "Past (model estimate, not a rain gauge)", wx_fc: "Forecast",
      wx_soilchart: "Soil moisture, 9–27 cm deep (% of soil volume)", wx_soil_na: "Soil moisture data is not available for this location right now.",
      wx_soil_note: "Wet or dry depends on your soil type. Compare with how your own field looks and feels.",
      wx_pastl: "Past", wx_how: "How these hints work",
      wx_h1: "Spraying: a window counts as good when wind is 15 km/h or less, no rain falls in that hour or the next 3 hours, the rain chance is under 40%, and the temperature is 33°C or lower. Always follow the product label.",
      wx_h2: "Sowing, planting, fertiliser: good with under 5 mm rain in the day, caution at 5–15 mm, avoid at 15 mm or more.",
      wx_h3: "Harvest and drying: good with under 1 mm rain, rain chance under 30% and 6 or more sunshine hours. Caution under 5 mm. Avoid otherwise.",
      wx_h4: "Alerts: heavy rain from 50 mm a day, wind gusts from 40 km/h, highs from 38°C, nights down to 15°C.",
      wx_h5: "These are common rules of thumb, not advice for a specific crop. For crop advice, use the IMD district farming advisory (mausam.imd.gov.in) or your state agricultural university.",
      wx_h6: "Weather data: Open-Meteo, which publishes output from national weather models that start from satellite and ground observations. Pincode lookup: postalpincode.in.",
      wx_n_po: "Position found from the post office name “{n}”, so it can be a few kilometres from your exact field.",
      wx_n_osm: "Position taken from OpenStreetMap for this pincode, so it can be a few kilometres from your exact field.",
      wx_wrong: "If this is the wrong place, search by village name instead.",
      wx_v_good: "Good day for harvest and drying.", wx_v_caution: "Some rain is possible. Plan harvest and drying with care.",
      wx_v_avoid: "Wet day. Avoid harvest and drying outdoors.", wx_nosave: "This browser window cannot save places, so they will be lost when you close it.",
      wx_empty: "Search a pincode or village name above to see the forecast for your farm.", wx_chart_today: "Today"
    },
    ta: {
      wx_title: "உங்கள் வயலுக்கான வானிலை", wx_search_ph: "அஞ்சல் குறியீடு (6 இலக்கம்) அல்லது ஊர் பெயர்", wx_search: "தேடு",
      wx_refresh: "புதுப்பி", wx_myplaces: "என் இடங்கள்", wx_save: "இடத்தைச் சேமி", wx_saved: "சேமிக்கப்பட்டது", wx_remove: "நீக்கு",
      wx_nick_ph: "பெயர், எ.கா. வடக்கு வயல்", wx_looking: "“{q}” தேடுகிறது…", wx_pick: "பல இடங்கள் பொருந்துகின்றன. ஒன்றைத் தேர்ந்தெடுக்கவும்:",
      wx_nf_pin: "அந்த இடம் கிடைக்கவில்லை. அஞ்சல் குறியீட்டைச் சரிபார்க்கவும் அல்லது ஊர் பெயரை முயற்சிக்கவும்.",
      wx_nf_name: "அந்த இடம் கிடைக்கவில்லை. எழுத்துப்பிழையைச் சரிபார்க்கவும் அல்லது அருகிலுள்ள பெரிய ஊரை முயற்சிக்கவும்.",
      wx_fail: "வானிலையை ஏற்ற முடியவில்லை. இணைய இணைப்பைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.", wx_retry: "மீண்டும் முயற்சி",
      wx_loading: "முன்னறிவிப்பு ஏற்றப்படுகிறது…", wx_updated: "புதுப்பிக்கப்பட்டது {t}", wx_now: "இப்போது", wx_today: "இன்று",
      wx_highlow: "அதிகபட்சம் / குறைந்தபட்சம்", wx_raintoday: "இன்றைய மழை", wx_rain3: "அடுத்த 3 நாள் மழை", wx_et3: "அடுத்த 3 நாள் பயிர் நீர் இழப்பு",
      wx_rain7p: "கடந்த 7 நாள் மழை", wx_rain30p: "கடந்த 30 நாள் மழை", wx_soil: "இன்றைய மண் ஈரப்பதம்",
      wx_watch: "அடுத்த 7 நாட்களில் கவனிக்க வேண்டியவை", wx_clear: "பிரச்சினை இல்லை",
      wx_clear_t: "அடுத்த 7 நாட்களில் கனமழை, பலத்த காற்று, வெப்பம் அல்லது குளிர் எச்சரிக்கை இல்லை.",
      wx_a_rain_h: "கனமழை", wx_a_rain_t: "{d}: சுமார் {v} மி.மீ மழை எதிர்பார்ப்பு. வயல் வடிகாலைச் சரிபார்க்கவும்; உரமிடுதல், மருந்து தெளித்தலை நிறுத்தி வைக்கவும்.",
      wx_a_gust_h: "பலத்த காற்று", wx_a_gust_t: "{d}: காற்று மணிக்கு {v} கி.மீ வரை வீசலாம். உயரமான அல்லது கனமான காய்ப்புள்ள பயிர்கள் (வாழை போன்றவை) சேதமடையலாம்; முட்டுக்கொடுக்கவும்.",
      wx_a_heat_h: "வெப்பம்", wx_a_heat_t: "{d}: அதிகபட்சம் சுமார் {v}°C. நீர் பற்றாக்குறை ஏற்படலாம்; அதிகாலை அல்லது மாலையில் நீர் பாய்ச்சவும்.",
      wx_a_cool_h: "குளிர் இரவு", wx_a_cool_t: "{d}: குறைந்தபட்சம் சுமார் {v}°C.",
      wx_water: "நீர்ப்பாசனம்",
      wx_w_ok: "அடுத்த 3 நாட்கள்: மழை முன்னறிவிப்பு ({r} மி.மீ) பயிர் நீர் இழப்புக்கு ({e} மி.மீ) சமமாகவோ அதிகமாகவோ உள்ளது. நீர் பாய்ச்சுவதைத் தள்ளிப்போடலாம். முதலில் வயலில் மண் ஈரத்தைப் பாருங்கள்.",
      wx_w_low: "அடுத்த 3 நாட்கள்: மழை முன்னறிவிப்பு ({r} மி.மீ) பயிர் நீர் இழப்பை ({e} மி.மீ) விடக் குறைவு. பயிர் மற்றும் மண்ணைப் பொறுத்து நீர் பாய்ச்ச வேண்டியிருக்கலாம்.",
      wx_w_7: "அடுத்த 7 நாட்கள்: மழை முன்னறிவிப்பு {r} மி.மீ; பயிர் நீர் இழப்பு {e} மி.மீ. இது குறிப்பு மதிப்பு (ET0); உண்மையான பயிர் பயன்படுத்தும் அளவு பயிர் மற்றும் வளர்ச்சிப் பருவத்தைப் பொறுத்தது.",
      wx_days: "அடுத்த 5 நாட்கள்", wx_wind: "காற்று மணிக்கு {v} கி.மீ வரை", wx_chance: "{p}% வாய்ப்பு",
      wx_f_field: "விதைப்பு, நடவு, உரமிடல்", wx_f_spray: "மருந்து தெளித்தல்", wx_f_harvest: "அறுவடை, உலர்த்தல்",
      wx_nowin: "நல்ல நேரம் இல்லை", wx_r_good: "நல்லது", wx_r_caution: "கவனம்", wx_r_avoid: "தவிர்க்கவும்", wx_r_none: "தகவல் இல்லை",
      wx_rainchart: "தினசரி மழை (மி.மீ): கடந்த 30 நாட்கள் மற்றும் அடுத்த 7 நாட்கள்", wx_past: "கடந்தவை (மாதிரி மதிப்பீடு; மழைமானி அல்ல)", wx_fc: "முன்னறிவிப்பு",
      wx_soilchart: "மண் ஈரப்பதம், 9–27 செ.மீ ஆழம் (மண் அளவில் %)", wx_soil_na: "இந்த இடத்துக்கான மண் ஈரப்பதத் தகவல் இப்போது கிடைக்கவில்லை.",
      wx_soil_note: "ஈரமா வறண்டதா என்பது உங்கள் மண் வகையைப் பொறுத்தது. உங்கள் வயலின் நிலையோடு ஒப்பிடுங்கள்.",
      wx_pastl: "கடந்தவை", wx_how: "இந்த ஆலோசனைகள் எப்படி கணிக்கப்படுகின்றன",
      wx_h1: "மருந்து தெளித்தல்: காற்று மணிக்கு 15 கி.மீ அல்லது குறைவு, அந்த மணிநேரத்திலும் அடுத்த 3 மணிநேரத்திலும் மழை இல்லை, மழை வாய்ப்பு 40%க்குக் குறைவு, வெப்பம் 33°C அல்லது குறைவு என்றால் நல்ல நேரம். எப்போதும் மருந்து லேபிள் வழிமுறையைப் பின்பற்றவும்.",
      wx_h2: "விதைப்பு, நடவு, உரமிடல்: நாளில் 5 மி.மீக்குக் குறைவான மழை என்றால் நல்லது; 5–15 மி.மீ என்றால் கவனம்; 15 மி.மீ அல்லது அதற்கு மேல் என்றால் தவிர்க்கவும்.",
      wx_h3: "அறுவடை, உலர்த்தல்: 1 மி.மீக்குக் குறைவான மழை, 30%க்குக் குறைவான வாய்ப்பு, 6 மணிநேரமோ அதற்கு மேலோ வெயில் இருந்தால் நல்லது. 5 மி.மீக்குக் குறைவு என்றால் கவனம்; மற்றவை தவிர்க்கவும்.",
      wx_h4: "எச்சரிக்கைகள்: நாளுக்கு 50 மி.மீ முதல் கனமழை, மணிக்கு 40 கி.மீ முதல் பலத்த காற்று, 38°C முதல் வெப்பம், 15°C வரை இறங்கும் இரவு.",
      wx_h5: "இவை பொதுவான நடைமுறை விதிகள்; குறிப்பிட்ட பயிருக்கான ஆலோசனை அல்ல. பயிர் ஆலோசனைக்கு IMD மாவட்ட வேளாண் ஆலோசனை (mausam.imd.gov.in) அல்லது மாநில வேளாண் பல்கலைக்கழகத்தை அணுகவும்.",
      wx_h6: "வானிலை தரவு: Open-Meteo. இது செயற்கைக்கோள் மற்றும் தரை அளவீடுகளிலிருந்து தொடங்கும் தேசிய வானிலை மாதிரிகளின் முடிவுகளை வெளியிடுகிறது. அஞ்சல் குறியீடு தேடல்: postalpincode.in.",
      wx_n_po: "அஞ்சல் அலுவலகப் பெயர் “{n}” மூலம் இடம் கண்டறியப்பட்டது; உங்கள் சரியான வயலிலிருந்து சில கி.மீ வேறுபடலாம்.",
      wx_n_osm: "இந்த அஞ்சல் குறியீட்டுக்கான இடம் OpenStreetMap-இலிருந்து எடுக்கப்பட்டது; உங்கள் சரியான வயலிலிருந்து சில கி.மீ வேறுபடலாம்.",
      wx_wrong: "இது தவறான இடமாக இருந்தால், ஊர் பெயரைக் கொண்டு தேடுங்கள்.",
      wx_v_good: "அறுவடை, உலர்த்தலுக்கு நல்ல நாள்.", wx_v_caution: "சிறிது மழை வரலாம். அறுவடை, உலர்த்தலை கவனமாகத் திட்டமிடுங்கள்.",
      wx_v_avoid: "ஈரமான நாள். வெளியில் அறுவடை, உலர்த்தலைத் தவிர்க்கவும்.", wx_nosave: "இந்த உலாவி சாளரத்தில் இடங்களைச் சேமிக்க முடியாது; மூடியதும் அவை அழியும்.",
      wx_empty: "உங்கள் வயலுக்கான முன்னறிவிப்பைக் காண மேலே அஞ்சல் குறியீடு அல்லது ஊர் பெயரைத் தேடுங்கள்.", wx_chart_today: "இன்று"
    }
  };
  for (var lg in STR) for (var sk in STR[lg]) I18N[lg][sk] = STR[lg][sk];

  var T = KA.T, esc = KA.esc, S = KA.S;
  var DAILY = "temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,et0_fao_evapotranspiration,wind_speed_10m_max,wind_gusts_10m_max,sunshine_duration";
  var HOURLY = "temperature_2m,precipitation,wind_speed_10m,precipitation_probability,soil_moisture_9_to_27cm";
  var SEED = { id: "11.231,77.718", name: "Avalpundurai (638115)", lat: 11.231, lon: 77.718, detail: "Erode, Tamil Nadu" };
  var FRESH_MS = 30 * 60 * 1000;

  var full = {}, lite = {}, status = "", choices = null, token = 0, shown = false, pendingNew = null, failed = false;

  // ---------- helpers ----------
  function f(v, d) { return (v === null || v === undefined || isNaN(v)) ? "–" : Number(v).toFixed(d); }
  function sum(a, i, j) { var s = 0; for (var k = Math.max(0, i); k <= j && k < a.length; k++) { if (a[k] != null) s += a[k]; } return s; }
  function pad(h) { return (h < 10 ? "0" : "") + h + ":00"; }
  function loc() { return S.lang === "ta" ? "ta-IN" : "en-GB"; }
  function lbl(iso) { var p = iso.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString(loc(), { weekday: "short", day: "numeric", month: "short" }); }
  function shortLbl(iso) { var p = iso.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString(loc(), { day: "numeric", month: "short" }); }
  function pid(lat, lon) { return lat.toFixed(3) + "," + lon.toFixed(3); }
  function nowIn(tz) {
    var parts = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date());
    var o = {}; parts.forEach(function (x) { o[x.type] = x.value; });
    return { date: o.year + "-" + o.month + "-" + o.day, hour: parseInt(o.hour, 10) };
  }
  function isSaved(id) { return S.places.some(function (p) { return p.id === id; }); }
  function current() { return S.places.filter(function (p) { return p.id === S.wsel; })[0] || S.places[0] || null; }

  // ---------- fetching ----------
  function getJSON(url) { return fetch(url).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }); }
  function base(p) { return "https://api.open-meteo.com/v1/forecast?latitude=" + p.lat + "&longitude=" + p.lon + "&current=temperature_2m&timezone=auto"; }
  function toModel(j, withHourly) {
    var d = j.daily; if (!d || !d.time) throw new Error("bad data");
    var M = { tz: j.timezone || "UTC", cur: j.current ? j.current.temperature_2m : null, at: Date.now(),
      D: { time: d.time, tmax: d.temperature_2m_max, tmin: d.temperature_2m_min, rain: d.precipitation_sum, pp: d.precipitation_probability_max,
           et0: d.et0_fao_evapotranspiration, wind: d.wind_speed_10m_max, gust: d.wind_gusts_10m_max, sun: d.sunshine_duration } };
    M.NOW = nowIn(M.tz);
    var ti = M.D.time.indexOf(M.NOW.date);
    if (ti < 0) { for (var i = 0; i < M.D.time.length; i++) { if (M.D.time[i] >= M.NOW.date) { ti = i; break; } } }
    if (ti < 0) throw new Error("date mismatch");
    M.TI = ti;
    if (withHourly) {
      var h = j.hourly; if (!h || !h.time) throw new Error("bad data");
      M.H = { time: h.time, temp: h.temperature_2m, precipitation: h.precipitation, wind: h.wind_speed_10m, pp: h.precipitation_probability, sm: h.soil_moisture_9_to_27cm || [] };
    }
    return M;
  }
  function fetchFull(p) { return getJSON(base(p) + "&daily=" + DAILY + "&hourly=" + HOURLY + "&past_days=30&forecast_days=7").then(function (j) { return toModel(j, true); }); }
  function fetchLite(p) { return getJSON(base(p) + "&daily=" + DAILY + "&forecast_days=7").then(function (j) { return toModel(j, false); }); }

  // ---------- finding a place ----------
  function geocode(name, count) {
    return getJSON("https://geocoding-api.open-meteo.com/v1/search?count=" + (count || 5) + "&language=en&format=json&name=" + encodeURIComponent(name)).then(function (j) { return j.results || []; });
  }
  function placeFromGeo(g, label) {
    var bits = [g.name, g.admin2, g.admin1].filter(function (x, i, a) { return x && a.indexOf(x) === i; });
    return { id: pid(g.latitude, g.longitude), name: label || bits.join(", "), lat: +g.latitude.toFixed(4), lon: +g.longitude.toFixed(4), detail: [g.admin2, g.admin1].filter(Boolean).join(", ") };
  }
  function viaPostal(q) {
    return getJSON("https://api.postalpincode.in/pincode/" + q).then(function (arr) {
      var po = arr && arr[0] && arr[0].PostOffice; if (!po || !po.length) throw new Error("unknown pincode");
      var state = po[0].State, names = [];
      po.slice(0, 4).forEach(function (o) { if (names.indexOf(o.Name) < 0) names.push(o.Name); });
      [po[0].Block, po[0].District].forEach(function (n) { if (n && n !== "NA" && names.indexOf(n) < 0) names.push(n); });
      var i = 0;
      function next() {
        if (i >= names.length) throw new Error("not located");
        var nm = names[i++];
        return geocode(nm, 10).then(function (res) {
          var hit = res.filter(function (g) { return g.country_code === "IN" && g.admin1 === state; })[0] || null;
          if (!hit) return next();
          var p = placeFromGeo(hit, nm + ", " + po[0].District + " (" + q + ")");
          p.noteKey = "wx_n_po"; p.noteVar = nm;
          return p;
        });
      }
      return next();
    });
  }
  function viaOsm(q) {
    return getJSON("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=in&postalcode=" + q).then(function (j) {
      if (!j.length) throw new Error("none");
      var parts = j[0].display_name.split(", "), lat = parseFloat(j[0].lat), lon = parseFloat(j[0].lon);
      return { id: pid(lat, lon), name: parts.slice(0, 3).join(", ") + " (" + q + ")", lat: +lat.toFixed(4), lon: +lon.toFixed(4), noteKey: "wx_n_osm" };
    });
  }
  function resolve(q) {
    q = q.trim();
    if (/^\d{6}$/.test(q)) return viaPostal(q).then(function (p) { return [p]; }).catch(function () { return viaOsm(q).then(function (p) { return [p]; }); });
    return geocode(q, 5).then(function (res) { if (!res.length) throw new Error("none"); return res.map(function (g) { return placeFromGeo(g); }); });
  }

  // ---------- farm rules ----------
  function alertsOf(D, TI) {
    var out = [];
    for (var i = TI; i < D.time.length; i++) {
      var d = lbl(D.time[i]);
      if (D.rain[i] != null && D.rain[i] >= 50) out.push({ c: "avoid", h: T("wx_a_rain_h"), t: T("wx_a_rain_t", { d: d, v: f(D.rain[i], 0) }) });
      if (D.gust[i] != null && D.gust[i] >= 40) out.push({ c: "avoid", h: T("wx_a_gust_h"), t: T("wx_a_gust_t", { d: d, v: f(D.gust[i], 0) }) });
      if (D.tmax[i] != null && D.tmax[i] >= 38) out.push({ c: "avoid", h: T("wx_a_heat_h"), t: T("wx_a_heat_t", { d: d, v: f(D.tmax[i], 0) }) });
      if (D.tmin[i] != null && D.tmin[i] <= 15) out.push({ c: "caution", h: T("wx_a_cool_h"), t: T("wx_a_cool_t", { d: d, v: f(D.tmin[i], 0) }) });
    }
    return out;
  }
  function goodHour(M, i) {
    var H = M.H; if (i + 3 >= H.time.length) return false;
    for (var k = 0; k <= 3; k++) { var pr = H.precipitation[i + k]; if (pr == null || pr >= 0.1) return false; }
    var w = H.wind[i], t = H.temp[i], pp = H.pp[i];
    if (w == null || w > 15) return false;
    if (t != null && t > 33) return false;
    if (pp != null && pp >= 40) return false;
    return true;
  }
  function sprayWindow(M, date) {
    var i0 = M.H.time.indexOf(date + "T00:00"); if (i0 < 0) return null;
    var best = null, run = null;
    for (var h = 6; h <= 18; h++) {
      if (date === M.NOW.date && h < M.NOW.hour) { run = null; continue; }
      if (goodHour(M, i0 + h)) {
        if (!run) run = { s: h, e: h + 1 }; else run.e = h + 1;
        if (!best || (run.e - run.s) > (best.e - best.s)) best = { s: run.s, e: run.e };
      } else run = null;
    }
    return (best && (best.e - best.s) >= 2) ? best : null;
  }
  function fieldRating(rain) { return rain == null ? "none" : rain < 5 ? "good" : rain < 15 ? "caution" : "avoid"; }
  function harvestRating(D, i) {
    var r = D.rain[i], pp = D.pp[i], sun = D.sun[i];
    if (r == null) return "none";
    var sunH = sun == null ? null : sun / 3600;
    if (r < 1 && (pp == null || pp < 30) && (sunH == null || sunH >= 6)) return "good";
    return r < 5 ? "caution" : "avoid";
  }
  function soilToday(M) {
    var a = []; M.H.time.forEach(function (t, i) { if (t.slice(0, 10) === M.NOW.date && M.H.sm[i] != null) a.push(M.H.sm[i]); });
    return a.length ? 100 * a.reduce(function (x, y) { return x + y; }, 0) / a.length : null;
  }
  function badge(c) { return '<span class="badge ' + c + '">' + esc(T("wx_r_" + c)) + "</span>"; }

  // ---------- charts (past = solid blue, forecast = orange; dashed line for the forecast) ----------
  var W = 640, HT = 250, L = 40, R = 14, TP = 14, B = 34;
  function ticks(M, n, X) { var t = ""; for (var i = 0; i < n; i += 6) { t += '<text x="' + X(i) + '" y="' + (HT - 8) + '" text-anchor="middle">' + esc(shortLbl(M.D.time[i])) + "</text>"; } return t; }
  function chartRain(M) {
    var D = M.D, TI = M.TI, n = D.time.length, vals = D.rain.filter(function (v) { return v != null; });
    var hi = Math.max(10, Math.ceil(Math.max.apply(null, vals.concat([0])) / 5) * 5);
    var slot = (W - L - R) / n, bw = Math.max(2, slot - 2);
    var X = function (i) { return L + slot * (i + 0.5); }, Y = function (v) { return TP + (HT - TP - B) * (1 - v / hi); };
    var s = '<svg viewBox="0 0 ' + W + " " + HT + '" role="img" aria-label="' + esc(T("wx_rainchart")) + '">';
    var step = Math.max(5, Math.round(hi / 4 / 5) * 5);
    for (var g = 0; g <= hi; g += step) { s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(g) + '" y2="' + Y(g) + '" style="stroke:var(--grid)"/><text x="' + (L - 6) + '" y="' + (Y(g) + 4) + '" text-anchor="end">' + g + "</text>"; }
    D.rain.forEach(function (v, i) {
      if (v == null) return; var by = Y(v);
      s += '<rect x="' + (X(i) - bw / 2) + '" y="' + by + '" width="' + bw + '" height="' + Math.max(0, Y(0) - by) + '" rx="1.5" style="fill:' + (i >= TI ? "var(--s2)" : "var(--s1)") + '"><title>' + esc(lbl(D.time[i]) + ": " + v.toFixed(1) + " mm") + "</title></rect>";
    });
    var tx = X(TI) - slot / 2;
    s += '<line x1="' + tx + '" x2="' + tx + '" y1="' + TP + '" y2="' + (HT - B) + '" style="stroke:var(--text2)" stroke-dasharray="3 3"/><text x="' + (tx + 4) + '" y="' + (TP + 10) + '">' + esc(T("wx_chart_today")) + "</text>";
    return s + ticks(M, n, X) + "</svg>";
  }
  function chartSoil(M) {
    var D = M.D, H = M.H, TI = M.TI, n = D.time.length, by = {};
    H.time.forEach(function (t, i) { var v = H.sm[i]; if (v == null) return; var d = t.slice(0, 10); (by[d] = by[d] || []).push(v); });
    var vals = D.time.map(function (d) { var a = by[d]; return a ? 100 * a.reduce(function (x, y) { return x + y; }, 0) / a.length : null; });
    var ok = vals.filter(function (v) { return v != null; });
    if (!ok.length) return '<p class="muted">' + esc(T("wx_soil_na")) + "</p>";
    var lo = Math.floor(Math.min.apply(null, ok) - 2), hi = Math.ceil(Math.max.apply(null, ok) + 2);
    var X = function (i) { return L + (W - L - R) * (i / (n - 1)); }, Y = function (v) { return TP + (HT - TP - B) * (1 - (v - lo) / (hi - lo)); };
    var s = '<svg viewBox="0 0 ' + W + " " + HT + '" role="img" aria-label="' + esc(T("wx_soilchart")) + '">';
    var step = Math.max(1, Math.round((hi - lo) / 4));
    for (var g = lo; g <= hi; g += step) { s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(g) + '" y2="' + Y(g) + '" style="stroke:var(--grid)"/><text x="' + (L - 6) + '" y="' + (Y(g) + 4) + '" text-anchor="end">' + g + "%</text>"; }
    function line(from, to, col, dash) {
      var pts = []; for (var i = from; i <= to; i++) { if (vals[i] != null) pts.push(X(i) + "," + Y(vals[i])); }
      return pts.length > 1 ? '<polyline fill="none" style="stroke:' + col + '" stroke-width="2.5" stroke-linejoin="round"' + (dash ? ' stroke-dasharray="5 4"' : "") + ' points="' + pts.join(" ") + '"/>' : "";
    }
    s += line(0, TI, "var(--s1)", false) + line(TI, n - 1, "var(--s2)", true);
    s += '<line x1="' + X(TI) + '" x2="' + X(TI) + '" y1="' + TP + '" y2="' + (HT - B) + '" style="stroke:var(--text2)" stroke-dasharray="3 3"/><text x="' + (X(TI) + 4) + '" y="' + (TP + 10) + '">' + esc(T("wx_chart_today")) + "</text>";
    return s + ticks(M, n, X) + "</svg>";
  }

  // ---------- rendering ----------
  function placeBar() {
    var h = '<div class="chips" role="group" aria-label="' + esc(T("wx_myplaces")) + '">';
    S.places.forEach(function (p) {
      var M = lite[p.id] || full[p.id], on = current() && current().id === p.id;
      var t = M && M.cur != null ? '<span class="chip-t">' + f(M.cur, 0) + "°</span>" : "";
      h += '<span class="chip' + (on ? " on" : "") + '"><button type="button" class="chip-main" data-act="pick" data-id="' + esc(p.id) + '" aria-pressed="' + on + '">' + esc(p.name) + t + "</button>" +
        '<button type="button" class="chip-x" data-act="del" data-id="' + esc(p.id) + '" aria-label="' + esc(T("wx_remove") + " " + p.name) + '">×</button></span>';
    });
    return h + "</div>";
  }
  function searchBar() {
    return '<form class="search" id="wx-form" autocomplete="off"><input id="wx-q" type="text" inputmode="search" placeholder="' + esc(T("wx_search_ph")) + '" aria-label="' + esc(T("wx_search_ph")) + '">' +
      '<button class="btn" type="submit">' + esc(T("wx_search")) + "</button></form>" + (status ? '<p class="muted" role="status">' + status + "</p>" : "") +
      (choices ? '<div class="choices"><p class="muted">' + esc(T("wx_pick")) + "</p>" + choices.map(function (p, i) {
        return '<button type="button" class="btn ghost" data-act="choose" data-i="' + i + '">' + esc(p.name) + (p.detail ? ' <span class="muted">· ' + esc(p.detail) + "</span>" : "") + "</button>";
      }).join("") + "</div>" : "");
  }
  function heroHtml(p, M) {
    var D = M.D, TI = M.TI, al = alertsOf(D, TI).filter(function (a) { return a.c === "avoid"; });
    var hr = harvestRating(D, TI), verdict = al.length ? al[0].t : T(hr === "none" ? "wx_v_caution" : "wx_v_" + hr);
    var upd = new Date(M.at).toLocaleTimeString(loc(), { hour: "2-digit", minute: "2-digit" });
    return '<div class="wxhero"><div class="wxhero-top"><div><div class="wxhero-place">' + esc(p.name) + '</div><div class="wxhero-sub">' + (p.detail ? esc(p.detail) + " · " : "") + f(p.lat, 2) + "°N, " + f(p.lon, 2) + "°E</div></div>" +
      '<button type="button" class="btn ghost light" data-act="refresh">' + esc(T("wx_refresh")) + "</button></div>" +
      '<div class="wxhero-main"><div class="wxhero-temp">' + f(M.cur, 0) + '<span>°C</span></div><div class="wxhero-facts"><div><b>' + f(D.tmax[TI], 0) + "° / " + f(D.tmin[TI], 0) + "°</b><span>" + esc(T("wx_highlow")) + "</span></div>" +
      "<div><b>" + f(D.rain[TI], 1) + " mm" + (D.pp[TI] != null ? " · " + f(D.pp[TI], 0) + "%" : "") + "</b><span>" + esc(T("wx_raintoday")) + "</span></div></div></div>" +
      '<p class="wxhero-verdict">' + esc(verdict) + '</p><p class="wxhero-upd">' + esc(T("wx_updated", { t: upd })) + "</p></div>";
  }
  function detailHtml(p, M) {
    var D = M.D, TI = M.TI, i, h = "";
    var r3 = sum(D.rain, TI, TI + 2), e3 = sum(D.et0, TI, TI + 2), r7 = sum(D.rain, TI, TI + 6), p7 = sum(D.rain, TI - 7, TI - 1), p30 = sum(D.rain, 0, TI - 1), soil = soilToday(M);
    var k = [[T("wx_rain3"), f(r3, 0) + " mm"], [T("wx_et3"), f(e3, 0) + " mm"], [T("wx_rain7p"), f(p7, 0) + " mm"], [T("wx_rain30p"), f(p30, 0) + " mm"], [T("wx_soil"), soil == null ? "–" : f(soil, 0) + "%"]];
    h += heroHtml(p, M);
    if (p.noteKey) h += '<p class="info">' + esc(T(p.noteKey, { n: p.noteVar || "" })) + " " + esc(T("wx_wrong")) + "</p>";
    h += '<div class="kpis">' + k.map(function (x) { return '<div class="kpi"><b>' + esc(x[1]) + "</b><span>" + esc(x[0]) + "</span></div>"; }).join("") + "</div>";

    var al = alertsOf(D, TI);
    h += '<section class="panel"><h2>' + esc(T("wx_watch")) + '</h2><ul class="alerts">' + (al.length ? al.map(function (a) { return '<li><span class="badge ' + a.c + '">' + esc(a.h) + "</span> " + esc(a.t) + "</li>"; }).join("") :
      '<li><span class="badge good">' + esc(T("wx_clear")) + "</span> " + esc(T("wx_clear_t")) + "</li>") + "</ul></section>";

    h += '<section class="panel"><h2>' + esc(T("wx_water")) + "</h2><p>" + esc(r3 >= e3 ? T("wx_w_ok", { r: f(r3, 0), e: f(e3, 0) }) : T("wx_w_low", { r: f(r3, 0), e: f(e3, 0) })) + '</p><p class="muted">' +
      esc(T("wx_w_7", { r: f(r7, 0), e: f(sum(D.et0, TI, TI + 6), 0) })) + "</p></section>";

    h += '<section class="panel"><h2>' + esc(T("wx_days")) + '</h2><div class="days">';
    for (i = TI; i < Math.min(D.time.length, TI + 5); i++) {
      var fr = fieldRating(D.rain[i]), hr = harvestRating(D, i), sw = sprayWindow(M, D.time[i]);
      h += '<div class="day"><div class="day-head"><b>' + esc(lbl(D.time[i])) + (i === TI ? " · " + esc(T("wx_today")) : "") + "</b><span><b>" + f(D.tmax[i], 0) + "°</b> / " + f(D.tmin[i], 0) + "°</span></div>" +
        '<div class="muted">' + f(D.rain[i], 1) + " mm" + (D.pp[i] != null ? " · " + esc(T("wx_chance", { p: f(D.pp[i], 0) })) : "") + " · " + esc(T("wx_wind", { v: f(D.wind[i], 0) })) + "</div>" +
        '<dl class="rates"><div><dt>' + esc(T("wx_f_field")) + "</dt><dd>" + badge(fr) + "</dd></div>" +
        "<div><dt>" + esc(T("wx_f_spray")) + "</dt><dd>" + (sw ? '<span class="badge good">' + esc(T("wx_r_good")) + "</span> " + pad(sw.s) + "–" + pad(sw.e) : '<span class="badge avoid">' + esc(T("wx_nowin")) + "</span>") + "</dd></div>" +
        "<div><dt>" + esc(T("wx_f_harvest")) + "</dt><dd>" + badge(hr) + "</dd></div></dl></div>";
    }
    h += "</div></section>";

    var lg = '<div class="legend"><span><i style="background:var(--s1)"></i>' + esc(T("wx_pastl")) + '</span><span><i style="background:var(--s2)"></i>' + esc(T("wx_fc")) + "</span></div>";
    h += '<section class="panel"><h2>' + esc(T("wx_rainchart")) + '</h2><div class="chart">' + chartRain(M) + "</div>" + lg + '<p class="muted">' + esc(T("wx_past")) + "</p></section>";
    h += '<section class="panel"><h2>' + esc(T("wx_soilchart")) + '</h2><div class="chart">' + chartSoil(M) + "</div>" + lg + '<p class="muted">' + esc(T("wx_soil_note")) + "</p></section>";
    h += '<details class="panel how"><summary>' + esc(T("wx_how")) + "</summary><ul>" + ["wx_h1", "wx_h2", "wx_h3", "wx_h4", "wx_h5", "wx_h6"].map(function (x) { return "<li>" + esc(T(x)) + "</li>"; }).join("") + "</ul></details>";
    return h;
  }
  function render() {
    var root = $("wx"); if (!root) return;
    var p = current(), body = "";
    if (!p) body = '<p class="muted">' + esc(T("wx_empty")) + "</p>";
    else if (failed && !full[p.id]) body = '<div class="banner warn">' + esc(T("wx_fail")) + '</div><p><button class="btn" type="button" data-act="refresh">' + esc(T("wx_retry")) + "</button></p>";
    else if (!full[p.id]) body = '<p class="muted">' + esc(T("wx_loading")) + "</p>";
    else body = detailHtml(p, full[p.id]);
    var keep = $("wx-q") ? $("wx-q").value : "", hadFocus = document.activeElement && document.activeElement.id === "wx-q";
    root.innerHTML = "<h2 class=\"wx-h\">" + esc(T("wx_title")) + "</h2>" + placeBar() + searchBar() + (S.canSave === false ? '<p class="muted">' + esc(T("wx_nosave")) + "</p>" : "") + body;
    if ($("wx-q")) { $("wx-q").value = keep; if (hadFocus) $("wx-q").focus(); }
  }

  // ---------- loading ----------
  function loadLite() {
    S.places.forEach(function (p) { fetchLite(p).then(function (M) { lite[p.id] = M; }).catch(function () {}).then(function () { if (shown) render(); }); });
  }
  function loadFull(force) {
    var p = current(); if (!p) { render(); return; }
    var have = full[p.id];
    if (have && !force && Date.now() - have.at < FRESH_MS) { render(); return; }
    var my = ++token; failed = false; render();
    fetchFull(p).then(function (M) { if (my !== token) return; full[p.id] = M; lite[p.id] = M; failed = false; render(); })
      .catch(function () { if (my !== token) return; failed = true; render(); });
  }

  // ---------- events ----------
  function persist() { try { KA.save(); S.canSave = true; } catch (e) { S.canSave = false; } }
  function onSearch(q) {
    q = q.trim(); if (!q) return;
    choices = null; status = esc(T("wx_looking", { q: q })); render();
    resolve(q).then(function (list) {
      status = "";
      if (list.length === 1) { openPlace(list[0]); } else { choices = list; render(); }
    }).catch(function () { status = esc(T(/^\d{6}$/.test(q) ? "wx_nf_pin" : "wx_nf_name")); render(); });
  }
  function openPlace(p) {
    choices = null; status = "";
    var have = S.places.filter(function (x) { return x.id === p.id; })[0];
    if (have) { S.wsel = have.id; }
    else { S.places = S.places.concat([p]).slice(-6); S.wsel = p.id; }
    persist(); loadFull(true); loadLiteFor(p);
  }
  function loadLiteFor(p) { fetchLite(p).then(function (M) { lite[p.id] = M; if (shown) render(); }).catch(function () {}); }

  document.addEventListener("click", function (e) {
    var t = e.target.closest ? e.target.closest("#wx [data-act]") : null; if (!t) return;
    var act = t.getAttribute("data-act"), id = t.getAttribute("data-id");
    if (act === "pick") { S.wsel = id; persist(); loadFull(false); }
    else if (act === "del") {
      S.places = S.places.filter(function (p) { return p.id !== id; });
      if (S.wsel === id) S.wsel = S.places[0] ? S.places[0].id : null;
      persist(); loadFull(false);
    }
    else if (act === "choose") { var p = (choices || [])[+t.getAttribute("data-i")]; if (p) openPlace(p); }
    else if (act === "refresh") { loadFull(true); loadLite(); }
  });
  document.addEventListener("submit", function (e) {
    if (e.target && e.target.id === "wx-form") { e.preventDefault(); onSearch($("wx-q").value); }
  });

  // ---------- public ----------
  window.KW = {
    init: function () {
      if (!Array.isArray(S.places) || !S.places.length) { S.places = [SEED]; S.wsel = SEED.id; persist(); }
        },
    show: function () { shown = true; loadFull(false); loadLite(); },
    hide: function () { shown = false; },
    relang: function () { if (shown) render(); }
  };
  window.KW.init();
  if (S.tab === "weather") KA.setTab("weather", true);
})();
