/* VISA WORLD affiliate layer.
 * Reads public/affiliates.json at runtime — edit that ONE file to add real
 * affiliate URLs or toggle boxes on/off, no HTML edits, no rebuild needed.
 * All affiliate links are emitted with rel="nofollow sponsored noopener"
 * target="_blank" per Google's link guidelines.
 * Any element with [data-affiliates] is filled automatically:
 *   <section data-affiliates></section>            → full "Travel Essentials" card
 *   <div data-affiliates="compact"></div>       → compact row (country dialog)
 */
(function (global) {
  "use strict";

  var DEFAULT_DISCLOSURE = "Some links on VISA WORLD are affiliate links. We may earn a small commission at no extra cost to you.";
  var state = { data: null, ready: null };

  function base() { return window.VW_BASE || "."; }
  function esc(value) {
    return String(value === null || value === undefined ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  /* Google-compliant affiliate link attributes */
  function linkAttrs() { return 'rel="nofollow sponsored noopener" target="_blank"'; }

  function ready() {
    if (!state.ready) {
      state.ready = fetch(base() + "/affiliates.json", { cache: "no-cache" })
        .then(function (response) { if (!response.ok) throw new Error("affiliates.json " + response.status); return response.json(); })
        .catch(function () { return { disclosure: DEFAULT_DISCLOSURE, items: [] }; });
    }
    return state.ready;
  }

  function activeItems(data) {
    return (data.items || []).filter(function (item) { return item.enabled && item.url; });
  }

  function buttonHtml(item, compact) {
    var href = item.url && item.url !== "#" ? item.url : "#";
    return '<a class="affiliate-btn' + (compact ? " compact" : "") + '" ' + linkAttrs() + ' href="' + esc(href) + '">' +
      '<span class="aff-icon" aria-hidden="true">' + esc(item.icon || "🔗") + '</span>' +
      '<span class="aff-text"><strong>' + esc(item.label || "Partner") + ' — ' + esc(item.title || "") + '</strong>' +
      (compact ? "" : "<small>" + esc(item.description || "") + "</small>") + "</span>" +
      '<span class="aff-cta">' + esc(item.cta || "Visit") + ' →</span></a>';
  }

  function renderInto(element, variant) {
    if (!element || element.getAttribute("data-affiliates-done")) return;
    element.setAttribute("data-affiliates-done", "1");
    ready().then(function (data) {
      var items = activeItems(data);
      if (!items.length) { element.style.display = "none"; return; }
      var compact = variant === "compact" || element.getAttribute("data-affiliates") === "compact";
      var html;
      if (compact) {
        html = '<div class="aff-compact">' + items.map(function (item) { return buttonHtml(item, true); }).join("") + "</div>";
      } else {
        html = '<div class="travel-essentials glass">' +
          '<div class="te-head"><p class="eyebrow">Travel essentials</p><h2>Before you go</h2>' +
          '<p class="te-sub">Hand-picked partners to keep you connected, covered and booked — exclusive deals for VISA WORLD readers.</p></div>' +
          '<div class="te-grid">' + items.map(function (item) { return buttonHtml(item, false); }).join("") + "</div>" +
          '<p class="te-disclosure">' + esc(data.disclosure || DEFAULT_DISCLOSURE) + "</p></div>";
      }
      element.innerHTML = html;
    });
  }

  function renderAll() {
    var nodes = document.querySelectorAll("[data-affiliates]");
    for (var i = 0; i < nodes.length; i++) renderInto(nodes[i], nodes[i].getAttribute("data-affiliates"));
  }

  function applyDisclosure() {
    ready().then(function (data) {
      var node = document.getElementById("affiliateDisclosure");
      if (node && data.disclosure) node.textContent = data.disclosure;
    });
  }

  global.Affiliates = {
    ready: ready,
    renderAll: renderAll,
    renderInto: renderInto,
    applyDisclosure: applyDisclosure,
    linkAttrs: linkAttrs,
    get data() { return state.data; }
  };

  document.addEventListener("DOMContentLoaded", function () {
    renderAll();
    applyDisclosure();
  });
})(window);