/* CBRO INTERNATIONAL interaction layer.
   Framer appear states start hidden; this layer reveals each element only when
   it is fully in view (cards wait for full view), slides image curtains away,
   runs the marquee, counters, catalog, enquiry basket and WhatsApp forms. */
(function () {
  "use strict";
  var EASE = "cubic-bezier(.22,1,.36,1)";
  var DEPTH = (document.body && document.body.getAttribute("data-depth")) || "";
  var V = (document.body && document.body.getAttribute("data-v")) || "1";
  var WA = "923333728888";
  function safe(fn) { try { fn(); } catch (e) { if (window.console) console.warn(e); } }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  /* ---------- Toast ---------- */
  var toastEl = null, toastTimer = null;
  function toast(msg) {
    if (!toastEl) { toastEl = document.createElement("div"); toastEl.className = "cb-toast"; document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { toastEl.classList.remove("show"); }, 2600);
  }

  /* ---------- Basket store ---------- */
  var BKEY = "cbro-basket-v1";
  function basketRead() { try { return JSON.parse(localStorage.getItem(BKEY) || "[]"); } catch (e) { return []; } }
  function basketWrite(items) { try { localStorage.setItem(BKEY, JSON.stringify(items)); } catch (e) {} updateBasketCounts(); }
  function basketCount() { return basketRead().reduce(function (n, i) { return n + (i.qty || 1); }, 0); }
  function updateBasketCounts() {
    var n = basketCount();
    document.querySelectorAll(".cb-basket-count").forEach(function (el) { el.textContent = n; });
    document.querySelectorAll("[data-cb-basket-count]").forEach(function (el) { el.textContent = n; });
  }
  function basketAdd(item, qty) {
    var items = basketRead(), found = null;
    items.forEach(function (i) { if (i.id === item.id) found = i; });
    if (found) found.qty = (found.qty || 1) + (qty || 1);
    else items.push({ id: item.id, code: item.code, name: item.name, category: item.category, image: item.image, qty: qty || 1 });
    basketWrite(items);
  }
  safe(updateBasketCounts);

  /* ---------- Enquire buttons (cards) ---------- */
  safe(function () {
    document.addEventListener("click", function (e) {
      var btn = e.target.closest ? e.target.closest(".cb-enquire") : null;
      if (!btn) return;
      e.preventDefault(); e.stopPropagation();
      basketAdd({ id: btn.getAttribute("data-id"), code: btn.getAttribute("data-code"), name: btn.getAttribute("data-name"),
                  category: btn.getAttribute("data-category"), image: btn.getAttribute("data-image") }, 1);
      var old = btn.textContent; btn.textContent = "Added ✓"; btn.classList.add("added");
      toast("Added to Enquiry Basket: " + btn.getAttribute("data-code"));
      setTimeout(function () { btn.textContent = old; btn.classList.remove("added"); }, 1700);
    });
    document.addEventListener("keydown", function (e) {
      var btn = e.target.closest ? e.target.closest(".cb-enquire") : null;
      if (btn && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); btn.click(); }
    });
  });

  /* ---------- Image fallback ---------- */
  safe(function () {
    document.addEventListener("error", function (e) {
      var img = e.target;
      if (img && img.tagName === "IMG" && img.classList.contains("cb-prod-img") && !img.dataset.cbFallback) {
        img.dataset.cbFallback = "1"; img.src = DEPTH + "assets/img/hero.jpg?v=" + V;
      }
    }, true);
  });

  /* ---------- Reveal system (full-view rule) ---------- */
  var revealItems = [];
  function isCardEl(el) {
    var n = el.getAttribute("data-framer-name") || "";
    return el.classList.contains("cb-prod-card") || /^(Product \d+|Project \d+|Stat \d+|Room \d+|Swatch)$/.test(n) ||
      el.hasAttribute("data-cb-card");
  }
  function fullyInView(el) {
    var r = el.getBoundingClientRect(), vh = window.innerHeight || document.documentElement.clientHeight;
    if (!r.width && !r.height) return false;
    if (r.height > vh) return r.top <= 2 && r.bottom >= vh - 2;
    return r.top >= -2 && r.bottom <= vh + 2;
  }
  function visibleFraction(r, vh) {
    var vis = Math.min(r.bottom, vh) - Math.max(r.top, 0);
    return r.height > 0 ? vis / r.height : 0;
  }
  function revealEl(el, delay) {
    var mobile = window.innerWidth <= 809, dur = mobile ? ".65s" : ".9s";
    el.style.transition = "opacity " + dur + " " + EASE + " " + (delay || 0) + "ms, transform " + dur + " " + EASE + " " + (delay || 0) + "ms, filter " + dur + " " + EASE + " " + (delay || 0) + "ms";
    el.classList.add("cb-revealed");
  }
  function registerReveal(el, kind) {
    if (!el || el.dataset.cbRegistered) return;
    if (el.closest && (el.closest('[data-framer-name="Marquee"]') || el.closest('[data-framer-name="Rotating ring"]') || el.closest('[data-framer-name="Round badge"]'))) return;
    el.dataset.cbRegistered = "1"; el.classList.add("cb-reveal");
    revealItems.push({ el: el, kind: kind || (isCardEl(el) ? "card" : "appear"), seenAt: 0, done: false });
  }
  function checkReveals() {
    var vh = window.innerHeight || document.documentElement.clientHeight, now = Date.now(), mobile = window.innerWidth <= 809;
    var stagger = {};
    revealItems.forEach(function (item) {
      if (item.done) return;
      var el = item.el, r = el.getBoundingClientRect();
      if (!r.width && !r.height) return;
      if (r.bottom <= 0) {
        item.done = true;
        if (item.kind === "curtain") { el.style.transition = "none"; el.style.transform = "translateY(102%)"; }
        else { el.style.transition = "none"; el.classList.add("cb-revealed"); }
        if (el.hasAttribute("data-cb-count")) animateCount(el);
        el.querySelectorAll("[data-cb-count]").forEach(animateCount);
        return;
      }
      var inView = r.bottom > 0 && r.top < vh;
      if (!inView) { item.fracSince = 0; return; }
      var ready = item.kind === "curtain" ? fullyInView(el.parentElement || el) : fullyInView(el);
      if (!ready) {
        var frac = visibleFraction(item.kind === "curtain" && el.parentElement ? el.parentElement.getBoundingClientRect() : r, vh);
        if (frac >= 0.9) { if (!item.fracSince) item.fracSince = now; if (now - item.fracSince > 1200) ready = true; }
        else item.fracSince = 0;
      }
      if (!ready) return;
      item.done = true;
      var key = item.kind;
      stagger[key] = (stagger[key] || 0) + 1;
      var delay = item.kind === "card" ? Math.min(stagger[key] - 1, 5) * (mobile ? 40 : 90) : 0;
      if (item.kind === "curtain") {
        el.style.transition = "transform 1s " + EASE + " " + (120 + delay) + "ms";
        el.style.transform = "translateY(102%)";
        setTimeout(function () { el.style.visibility = "hidden"; }, 1250 + delay);
      } else revealEl(el, delay);
      if (el.hasAttribute("data-cb-count")) animateCount(el);
      el.querySelectorAll("[data-cb-count]").forEach(animateCount);
    });
  }
  function animateCount(el) {
    if (el.dataset.cbCounted) return; el.dataset.cbCounted = "1";
    var target = parseInt(el.getAttribute("data-cb-count"), 10); if (isNaN(target)) return;
    var suffix = el.getAttribute("data-cb-suffix") || "", start = null, dur = 1300;
    function step(ts) {
      if (!start) start = ts;
      var p = Math.min((ts - start) / dur, 1), eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(target * eased) + suffix;
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  safe(function () {
    document.querySelectorAll("[data-framer-appear-id]").forEach(function (el) {
      if ((el.getAttribute("data-framer-name") || "") === "Curtain") registerReveal(el, "curtain");
      else registerReveal(el, "appear");
    });
    document.querySelectorAll('[data-framer-name="Curtain"]').forEach(function (el) { registerReveal(el, "curtain"); });
    document.querySelectorAll("[style]").forEach(function (el) {
      var s = el.getAttribute("style") || "";
      if (/opacity:\s*0\.001/.test(s) || /opacity:\s*0(?![\d.])/.test(s)) registerReveal(el);
      var m = s.match(/transform:\s*translateY\((\d+)px\)/);
      if (m && parseInt(m[1], 10) >= 16 && (el.getAttribute("data-framer-name") || "") !== "Curtain") registerReveal(el);
    });
    document.querySelectorAll(".cb-prod-card,[data-cb-card]").forEach(function (el) { registerReveal(el, "card"); });
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function () { checkReveals(); }, { threshold: [0, .25, .6, .9, 1] });
      revealItems.forEach(function (i) { io.observe(i.el); });
    }
    window.addEventListener("scroll", checkReveals, { passive: true });
    window.addEventListener("resize", checkReveals);
    setTimeout(checkReveals, 200); setInterval(checkReveals, 300);
  });

  /* ---------- Announcement bar ---------- */
  safe(function () {
    var bar = document.querySelector('section[data-framer-name="Message 1"]');
    if (!bar) return;
    var msgEl = bar.querySelector('[data-framer-name="Message"] .framer-text span, [data-framer-name="Message"] span');
    var msgs = [
      { t: "DENTAL INSTRUMENTS CATALOG: 478 INSTRUMENTS · 37 CATEGORIES", h: DEPTH + "catalog.html" },
      { t: "REQUEST A QUOTATION ON WHATSAPP: +92 333 3728888", h: "https://wa.me/" + WA },
      { t: "CRAFTED IN SIALKOT, PAKISTAN · CBROINTL.COM", h: DEPTH + "about.html" }
    ], idx = 0;
    function show(i) {
      idx = (i + msgs.length) % msgs.length;
      if (msgEl) { msgEl.style.transition = "opacity .25s"; msgEl.style.opacity = "0";
        setTimeout(function () { msgEl.textContent = msgs[idx].t; msgEl.style.opacity = "1"; }, 250); }
    }
    var prev = bar.querySelector('[data-framer-name="Previous"]'), next = bar.querySelector('[data-framer-name="Next"]');
    if (prev) prev.addEventListener("click", function () { show(idx - 1); });
    if (next) next.addEventListener("click", function () { show(idx + 1); });
    var msgBox = bar.querySelector('[data-framer-name="Message"]');
    if (msgBox) msgBox.addEventListener("click", function () { window.location.href = msgs[idx].h; });
    setInterval(function () { show(idx + 1); }, 5200);
  });

  /* ---------- Header panels: menu + catalog dropdown ---------- */
  safe(function () {
    var cats = window.CBRO_CATS || [];
    var panel = document.createElement("div"); panel.className = "cb-panel"; panel.setAttribute("aria-hidden", "true");
    var catLinks = cats.map(function (c) {
      return '<a class="cb-cat-link" href="' + DEPTH + "category/" + c[2] + '.html">' + esc(c[0]) + "<span>" + c[1] + "</span></a>";
    }).join("");
    panel.innerHTML = '<div class="cb-panel-card"><div class="cb-panel-head">' +
      '<a class="cb-logo" href="' + DEPTH + 'index.html"><img src="' + DEPTH + "assets/img/logo.png?v=" + V + '" alt="CBRO INTERNATIONAL logo"><span>CBRO<small>INTERNATIONAL</small></span></a>' +
      '<button class="cb-panel-close" aria-label="Close menu">✕</button></div>' +
      "<nav>" +
      '<a href="' + DEPTH + 'index.html">Home</a>' +
      '<a href="' + DEPTH + 'catalog.html">Catalog<span>478 instruments</span></a>' +
      '<a href="' + DEPTH + 'applications.html">Applications</a>' +
      '<a href="' + DEPTH + 'about.html">About</a>' +
      '<a href="' + DEPTH + 'contact.html">Contact</a>' +
      '<a href="' + DEPTH + 'basket.html">Enquiry Basket<span data-cb-basket-count>0</span></a>' +
      '<a href="' + DEPTH + "assets/CBRO-Catalog.pdf?v=" + V + '">Download catalog<span>PDF</span></a>' +
      "</nav><h3>Categories</h3><nav>" + catLinks + "</nav>" +
      '<h3>Contact</h3><nav><a href="https://wa.me/' + WA + '" target="_blank" rel="noopener">WhatsApp<span>+92 333 3728888</span></a>' +
      '<a href="mailto:Info@cbrointl.com">Email<span>Info@cbrointl.com</span></a></nav></div>';
    document.body.appendChild(panel);
    function openPanel() { panel.classList.add("open"); panel.setAttribute("aria-hidden", "false"); updateBasketCounts(); }
    function closePanel() { panel.classList.remove("open"); panel.setAttribute("aria-hidden", "true"); }
    panel.addEventListener("click", function (e) { if (e.target === panel) closePanel(); });
    panel.querySelector(".cb-panel-close").addEventListener("click", closePanel);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") { closePanel(); dd.classList.remove("open"); } });
    document.querySelectorAll('[data-framer-name="Menu button"]').forEach(function (b) {
      b.addEventListener("click", openPanel);
      b.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") openPanel(); });
    });
    var dd = document.createElement("div"); dd.className = "cb-dropdown";
    dd.innerHTML = '<a href="' + DEPTH + 'catalog.html"><b>All instruments</b><span>478</span></a>' + cats.map(function (c) {
      return '<a href="' + DEPTH + "category/" + c[2] + '.html">' + esc(c[0]) + "<span>" + c[1] + "</span></a>";
    }).join("");
    document.body.appendChild(dd);
    document.querySelectorAll('[aria-label="Show Catalog menu"]').forEach(function (b) {
      b.addEventListener("click", function (e) {
        e.preventDefault(); e.stopPropagation();
        var r = b.getBoundingClientRect();
        dd.style.top = (window.scrollY + r.bottom + 10) + "px";
        dd.style.left = Math.max(10, Math.min(window.scrollX + r.left - 140, window.innerWidth - 400)) + "px";
        dd.classList.toggle("open");
      });
    });
    document.addEventListener("click", function (e) { if (!dd.contains(e.target)) dd.classList.remove("open"); });
  });

  /* ---------- Rooms preview (home) ---------- */
  safe(function () {
    var preview = document.querySelector('[data-framer-name="Preview"]');
    if (!preview) return;
    var img = preview.querySelector("img");
    var cap = preview.querySelector('[data-framer-name="h-rooms-capt"] .framer-text, [data-framer-name="h-rooms-capt"] span');
    document.querySelectorAll('[data-framer-name="Room row"]').forEach(function (row) {
      function activate() {
        document.querySelectorAll(".cb-room-active").forEach(function (r) { r.classList.remove("cb-room-active"); });
        row.classList.add("cb-room-active");
        var src = row.getAttribute("data-cb-preview"), text = row.getAttribute("data-cb-caption");
        if (img && src) { img.src = src; img.removeAttribute("srcset"); }
        if (cap && text) cap.textContent = text;
        preview.querySelectorAll('[data-framer-name="Curtain"]').forEach(function (c) { c.style.transform = "translateY(102%)"; });
      }
      row.addEventListener("mouseenter", activate); row.addEventListener("focus", activate);
    });
  });

  /* ---------- Product page: qty, add, zoom ---------- */
  safe(function () {
    var qtyEl = document.querySelector("[data-cb-qty-value]");
    document.querySelectorAll("[data-cb-qty]").forEach(function (b) {
      b.addEventListener("click", function () {
        var v = parseInt(qtyEl.textContent, 10) || 1;
        v = b.getAttribute("data-cb-qty") === "+" ? v + 1 : Math.max(1, v - 1);
        qtyEl.textContent = v;
      });
    });
    var addBtn = document.querySelector("#cb-add-basket");
    if (addBtn) addBtn.addEventListener("click", function () {
      var q = qtyEl ? (parseInt(qtyEl.textContent, 10) || 1) : 1;
      basketAdd({ id: addBtn.getAttribute("data-id"), code: addBtn.getAttribute("data-code"), name: addBtn.getAttribute("data-name"),
                  category: addBtn.getAttribute("data-category"), image: addBtn.getAttribute("data-image") }, q);
      addBtn.textContent = "Added to basket ✓";
      toast("Added to Enquiry Basket: " + addBtn.getAttribute("data-code") + " × " + q);
      var vb = document.querySelector("#cb-view-basket"); if (vb) vb.style.display = "inline-flex";
      setTimeout(function () { addBtn.textContent = "Add to Enquiry Basket"; }, 2200);
    });
    var zoomBox = document.querySelector(".cb-zoomable");
    if (zoomBox) {
      var zimg = zoomBox.querySelector("img");
      zoomBox.addEventListener("mousemove", function (e) {
        var r = zoomBox.getBoundingClientRect();
        zimg.style.transformOrigin = ((e.clientX - r.left) / r.width * 100) + "% " + ((e.clientY - r.top) / r.height * 100) + "%";
        zimg.style.transform = "scale(2.1)";
      });
      zoomBox.addEventListener("mouseleave", function () { zimg.style.transform = ""; });
    }
  });

  /* ---------- Forms ---------- */
  function waLink(lines) { return "https://wa.me/" + WA + "?text=" + encodeURIComponent(lines.join("\n")); }
  safe(function () {
    var form = document.querySelector("#cb-quote-form");
    if (form) {
      var params = new URLSearchParams(window.location.search);
      var prod = params.get("product"), app = params.get("application");
      var pf = form.querySelector('[name="product"]'), mf = form.querySelector('[name="message"]');
      if (prod && pf) pf.value = prod;
      if (app && mf && !mf.value) mf.value = "I am interested in instruments for: " + app + ". Please send a quotation.";
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var get = function (n) { var el = form.querySelector('[name="' + n + '"]'); return el ? el.value.trim() : ""; };
        var consent = form.querySelector('[name="consent"]');
        var err = document.querySelector("#cb-quote-error");
        if (!get("name") || !get("email") || !get("message") || (consent && !consent.checked)) {
          if (err) { err.textContent = "Please complete your name, email and message, and tick the contact consent."; err.classList.add("show"); }
          return;
        }
        if (err) err.classList.remove("show");
        var lines = ["Assalamualaikum, I would like a quotation from CBRO INTERNATIONAL.", "",
          "Name: " + get("name"), "Company: " + (get("company") || "-"), "I am a: " + (get("role") || "-"),
          "Email: " + get("email"), "Country: " + (get("country") || "-"),
          "Product or code: " + (get("product") || "-"), "Quantity: " + (get("quantity") || "-"), "", "Message: " + get("message")];
        window.open(waLink(lines), "_blank");
        var ok = document.querySelector("#cb-quote-success"); if (ok) ok.classList.add("show");
        form.reset();
      });
    }
    document.querySelectorAll("form[data-cb-catalog-form]").forEach(function (f) {
      f.addEventListener("submit", function (e) {
        e.preventDefault();
        var input = f.querySelector('input[type="email"],input[name="email"],input');
        var email = input ? input.value.trim() : "";
        if (!email || email.indexOf("@") < 0) { toast("Please enter your email address."); return; }
        window.location.href = "mailto:Info@cbrointl.com?subject=" + encodeURIComponent("CBRO catalog request") +
          "&body=" + encodeURIComponent("Assalamualaikum, please send me the CBRO INTERNATIONAL dental instruments catalog and updates.\n\nMy email: " + email);
        toast("Opening your email app to send the catalog request.");
      });
    });
  });

  /* ---------- Basket page ---------- */
  safe(function () {
    var wrap = document.querySelector("#cb-basket-items");
    if (!wrap) return;
    var emptyEl = document.querySelector("#cb-basket-empty"), formWrap = document.querySelector("#cb-basket-formwrap");
    function render() {
      var items = basketRead();
      document.querySelectorAll("[data-cb-basket-total]").forEach(function (el) { el.textContent = basketCount(); });
      if (!items.length) {
        wrap.innerHTML = ""; if (emptyEl) emptyEl.style.display = "block"; if (formWrap) formWrap.style.display = "none"; return;
      }
      if (emptyEl) emptyEl.style.display = "none"; if (formWrap) formWrap.style.display = "block";
      wrap.innerHTML = items.map(function (i, idx) {
        return '<div class="cb-basket-item"><img class="cb-prod-img" src="' + esc(i.image) + '" alt="' + esc(i.name) + '">' +
          '<div class="cb-bi-main"><h4>' + esc(i.name) + "</h4><p>" + esc(i.code) + " · " + esc(i.category) + "</p></div>" +
          '<span class="cb-qty"><button type="button" data-cb-dec="' + idx + '" aria-label="Decrease quantity">−</button><span>' + i.qty + '</span><button type="button" data-cb-inc="' + idx + '" aria-label="Increase quantity">+</button></span>' +
          '<button type="button" class="cb-remove" data-cb-remove="' + idx + '">Remove</button></div>';
      }).join("");
      wrap.querySelectorAll("[data-cb-inc]").forEach(function (b) { b.addEventListener("click", function () { var it = basketRead(); it[+b.getAttribute("data-cb-inc")].qty++; basketWrite(it); render(); }); });
      wrap.querySelectorAll("[data-cb-dec]").forEach(function (b) { b.addEventListener("click", function () { var it = basketRead(), i = +b.getAttribute("data-cb-dec"); it[i].qty = Math.max(1, it[i].qty - 1); basketWrite(it); render(); }); });
      wrap.querySelectorAll("[data-cb-remove]").forEach(function (b) { b.addEventListener("click", function () { var it = basketRead(); it.splice(+b.getAttribute("data-cb-remove"), 1); basketWrite(it); render(); }); });
    }
    render();
    var clearBtn = document.querySelector("#cb-basket-clear");
    if (clearBtn) clearBtn.addEventListener("click", function () { basketWrite([]); render(); });
    var form = document.querySelector("#cb-basket-form");
    if (form) form.addEventListener("submit", function (e) {
      e.preventDefault();
      var items = basketRead();
      var get = function (n) { var el = form.querySelector('[name="' + n + '"]'); return el ? el.value.trim() : ""; };
      var err = document.querySelector("#cb-basket-error");
      if (!items.length || !get("name") || !get("email")) {
        if (err) { err.textContent = "Please add at least one instrument and complete your name and email."; err.classList.add("show"); } return;
      }
      if (err) err.classList.remove("show");
      var lines = ["Assalamualaikum, I would like a quotation from CBRO INTERNATIONAL.", "",
        "Name: " + get("name"), "Email: " + get("email"), "Company / Institution: " + (get("company") || "-"), "",
        "Instruments (" + basketCount() + "):"];
      items.forEach(function (i) { lines.push("- " + i.code + " · " + i.name + " × " + i.qty); });
      if (get("message")) lines.push("", "Message / specifications: " + get("message"));
      window.open(waLink(lines), "_blank");
      var ok = document.querySelector("#cb-basket-success"); if (ok) ok.classList.add("show");
      basketWrite([]); render();
    });
  });

  /* ---------- Catalog ---------- */
  safe(function () {
    var grid = document.querySelector("#cb-grid");
    if (!grid || !window.CBRO_PRODUCTS) return;
    var products = window.CBRO_PRODUCTS;
    var params = new URLSearchParams(window.location.search);
    var state = { cat: params.get("cat") || "All", q: params.get("q") || "", shown: 24 };
    var search = document.querySelector("#cb-search"), showing = document.querySelector("#cb-showing"),
        clearBtn = null;
    if (search && search.parentElement) {
      clearBtn = document.createElement("button");
      clearBtn.type = "button"; clearBtn.className = "cb-search-clear"; clearBtn.textContent = "\u00d7";
      clearBtn.setAttribute("aria-label", "Clear search"); clearBtn.style.display = "none";
      search.parentElement.appendChild(clearBtn);
      clearBtn.addEventListener("click", function () { search.value = ""; clearBtn.style.display = "none"; search.dispatchEvent(new Event("input", { bubbles: true })); search.focus(); });
      search.addEventListener("input", function () { clearBtn.style.display = search.value ? "flex" : "none"; });
    }
    var moreBtn = document.querySelector("#cb-loadmore"), empty = document.querySelector("#cb-empty"),
        catview = document.querySelector("#cb-catview");
    if (search && state.q) search.value = state.q;
    function setNamedText(root, name, val) {
      var el = root.querySelector('[data-framer-name="' + name + '"]');
      if (!el) return;
      var t = el.querySelector("span") || el.querySelector("p,h4,h3,h2") || el;
      t.textContent = val;
    }
    function buildCard(p) {
      var tpl = document.querySelector("#cb-card-template");
      if (tpl && tpl.content && tpl.content.firstElementChild) {
        var node = tpl.content.firstElementChild.cloneNode(true);
        var anchors = node.tagName === "A" ? [node] : node.querySelectorAll("a");
        anchors.forEach(function (a) {
          a.setAttribute("href", "product/" + p.id + ".html");
          a.classList.add("cb-prod-card");
          a.querySelectorAll("img").forEach(function (img) {
            img.setAttribute("src", p.image); img.setAttribute("alt", p.name);
            img.removeAttribute("srcset"); img.classList.add("cb-prod-img"); img.setAttribute("loading", "lazy");
          });
          setNamedText(a, "Designer", p.category);
          setNamedText(a, "Name", p.name);
          setNamedText(a, "Code", p.code);
          var badge = a.querySelector('[data-framer-name="Badge"]');
          if (badge) {
            if (p.isFeatured) setNamedText(badge, "Badge label", "Featured");
            else badge.remove();
          }
          var info = a.querySelector('[data-framer-name="Info"]');
          var existing = info ? info.querySelector(".cb-enquire") : null;
          if (existing) {
            existing.setAttribute("aria-label", "Add " + p.code + " to enquiry basket");
            existing.setAttribute("data-id", p.id); existing.setAttribute("data-code", p.code);
            existing.setAttribute("data-name", p.name); existing.setAttribute("data-category", p.category);
            existing.setAttribute("data-image", p.image); existing.textContent = "Enquire";
            existing.classList.remove("added");
          } else if (info) {
            var span = document.createElement("span");
            span.className = "cb-enquire"; span.setAttribute("role", "button"); span.setAttribute("tabindex", "0");
            span.setAttribute("aria-label", "Add " + p.code + " to enquiry basket");
            span.setAttribute("data-id", p.id); span.setAttribute("data-code", p.code);
            span.setAttribute("data-name", p.name); span.setAttribute("data-category", p.category);
            span.setAttribute("data-image", p.image); span.textContent = "Enquire";
            info.appendChild(span);
          }
        });
        return node;
      }
      var wrap = document.createElement("div");
      wrap.innerHTML = '<a class="cb-prod-card" href="product/' + esc(p.id) + '.html"><img class="cb-prod-img" src="' + esc(p.image) + '" alt="' + esc(p.name) + '"><div>' + esc(p.name) + "</div></a>";
      return wrap.firstElementChild;
    }
    function filtered() {
      var q = state.q.trim().toLowerCase();
      return products.filter(function (p) {
        if (state.cat !== "All" && p.category !== state.cat) return false;
        if (!q) return true;
        return (p.name + " " + p.code + " " + p.category).toLowerCase().indexOf(q) >= 0;
      });
    }
    function render() {
      var list = filtered();
      grid.innerHTML = "";
      list.slice(0, state.shown).forEach(function (p) { grid.appendChild(buildCard(p)); });
      if (showing) showing.textContent = "Showing " + Math.min(state.shown, list.length) + " of " + list.length + " instruments";
      if (moreBtn) moreBtn.style.display = state.shown < list.length ? "inline-flex" : "none";
      if (empty) empty.style.display = list.length ? "none" : "block";
      grid.style.display = list.length ? "grid" : "none";
      if (catview) {
        if (state.cat !== "All") {
          var slug = state.cat.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
          catview.innerHTML = 'Viewing category: <b>' + esc(state.cat) + '</b> · <a href="category/' + slug + '.html">Open the ' + esc(state.cat) + " category page</a>";
          catview.classList.add("show");
        } else catview.classList.remove("show");
      }
      document.querySelectorAll("[data-cb-chip]").forEach(function (chip) {
        chip.classList.toggle("cb-chip-active", chip.getAttribute("data-cb-chip") === state.cat);
      });
      grid.querySelectorAll(".cb-prod-card").forEach(function (el) {
        el.style.opacity = "0.001"; el.style.transform = "translateY(24px)"; registerReveal(el, "card");
      });
      setTimeout(checkReveals, 60);
    }
    document.querySelectorAll("[data-cb-chip]").forEach(function (chip) {
      chip.addEventListener("click", function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
        e.preventDefault();
        state.cat = chip.getAttribute("data-cb-chip"); state.shown = 24; render();
        var url = new URL(window.location.href);
        if (state.cat === "All") url.searchParams.delete("cat"); else url.searchParams.set("cat", state.cat);
        history.replaceState(null, "", url);
      });
    });
    if (search) {
      var deb = null;
      search.addEventListener("input", function () {
        clearTimeout(deb);
        deb = setTimeout(function () { state.q = search.value; state.shown = 24; render(); }, 180);
      });
    }
    if (moreBtn) moreBtn.addEventListener("click", function () { state.shown += 24; render(); });
    render();
  });
})();
