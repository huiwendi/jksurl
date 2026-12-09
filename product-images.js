// ============================================================
// product-images.js - 상품 이미지 매핑 (재고 API 공개 데이터 기준)
//   주문 items_json 에는 이미지가 저장되지 않으므로
//   바코드 → 상품코드 → 상품명+옵션 → 상품명(대표이미지) 순서로 재고에서 역조회한다.
//   → 과거 주문도 그대로 이미지 표시 가능 (백엔드/GAS 변경 불필요)
// ============================================================
var ProductImages = (function () {
  var CACHE_KEY = 'jks_img_map_v1';
  var TTL = 6 * 3600 * 1000;
  var _promise = null, _map = null, _groups = null;

  // 옵션 문자열 정규화 (주문서의 "(옵션없음)" 제거 + 공백 정리)
  function normOpt(s) {
    return String(s || '').replace(/^\(옵션없음\)$/, '').replace(/\s+/g, ' ').trim();
  }

  // 600KB 원본 대신 URL 을 배열에 1번만 담고 각 키는 index 로 (sessionStorage 절약)
  function buildMap(groups) {
    var urls = [], idx = {};
    function put(map, key, url) {
      if (!key || !url) return;
      if (!(url in idx)) { idx[url] = urls.length; urls.push(url); }
      map[key] = idx[url];
    }
    var map = { u: urls, b: {}, s: {}, n: {}, no: {} };
    (groups || []).forEach(function (g) {
      var gname = String(g.name || '').trim();
      var gimg = String(g.image || '').trim();
      if (gname && gimg) put(map.n, gname, gimg);
      (g.options || []).forEach(function (o) {
        var img = String(o.image || '').trim() || gimg;
        if (!img) return;
        put(map.b, String(o.barcode || '').trim(), img);
        put(map.s, String(o.skuCode || '').trim(), img);
        var on = normOpt(o.optName);
        if (gname && on) put(map.no, gname + '\u0001' + on, img);
      });
    });
    return map;
  }

  // 이미 재고 목록을 받아온 페이지는 이걸로 바로 재사용 (재요청 없음)
  function prime(groups) {
    _groups = groups || [];
    _map = buildMap(_groups);
    try {
      sessionStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), map: _map }));
    } catch (e) {}
    _promise = Promise.resolve({ map: _map, groups: _groups, cached: false });
    return { map: _map, groups: _groups, cached: false };
  }

  // { map, groups } — groups 는 실제로 받아온 경우에만 채워진다(캐시 hit 시 null)
  function load() {
    if (_promise) return _promise;
    _promise = (async function () {
      try {
        var raw = sessionStorage.getItem(CACHE_KEY);
        if (raw) {
          var c = JSON.parse(raw);
          if (c && c.ts && c.map && c.map.u && (Date.now() - c.ts) < TTL) {
            _map = c.map;
            return { map: _map, groups: null, cached: true };
          }
        }
      } catch (e) {}
      var res = null;
      try { res = await ApiClient.inventory.getGroups(); } catch (e) {}
      if (res && res.success) {
        _groups = res.groups || [];
        _map = buildMap(_groups);
        try {
          sessionStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), map: _map }));
        } catch (e) {}
        return { map: _map, groups: _groups, cached: false };
      }
      _map = { u: [], b: {}, s: {}, n: {}, no: {} };
      return { map: _map, groups: null, cached: false };
    })();
    return _promise;
  }

  // ============ 缩略图缓存（R2） ============
  // 大图（pstatic / 自家 R2 / ezadmin）原图 90~400KB、每张约 1 秒；
  // 已离线生成 240px WebP 缩略图放到 https://img.jks2000.top/skuimge/th/<base64url(url)>.webp
  // 加载失败自动回落原图（onerror），所以新图没缩略图也不会坏。
  var THUMB_BASE = 'https://img.jks2000.top/skuimge/th/';
  var HEAVY_HOSTS = ['shop-phinf.pstatic.net', 'img.jks2000.top', 'ka01.ezadmin.co.kr', 'jks898.x.ddnsto.com'];

  function isHeavy(url) {
    if (!url) return false;
    for (var i = 0; i < HEAVY_HOSTS.length; i++) {
      if (url.indexOf(HEAVY_HOSTS[i]) >= 0) return true;
    }
    return false;
  }
  function b64url(s) {
    try {
      return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    } catch (e) { return ''; }
  }
  // 원본 URL → 실제로 <img src> 에 넣을 URL (썸네일이 있으면 썸네일)
  function thumb(url) {
    if (!url) return '';
    if (!isHeavy(url)) return url;      // cafe24 tiny 는 이미 2~12KB
    var k = b64url(url);
    return k ? (THUMB_BASE + k + '.webp') : url;
  }
  // <img> 속성 문자열: src=썸네일, data-full=원본, onerror 回落
  function imgAttrs(url, extra) {
    var t = thumb(url);
    var e = extra ? (' ' + extra) : '';
    if (t === url) return 'src="' + url.replace(/"/g, '&quot;') + '"' + e;
    return 'src="' + t.replace(/"/g, '&quot;') + '" data-full="' + url.replace(/"/g, '&quot;') + '"' +
      ' onerror="this.onerror=null;this.src=this.dataset.full"' + e;
  }

  function urlFor(it, map) {
    map = map || _map;
    if (!map || !map.u) return '';
    function at(i) { return (i == null) ? '' : (map.u[i] || ''); }
    var bc = String((it && it.barcode) || '').trim();
    if (bc && map.b[bc] != null) return at(map.b[bc]);
    var sk = String((it && it.skuCode) || '').trim();
    if (sk && map.s[sk] != null) return at(map.s[sk]);
    var nm = String((it && it.name) || '').trim();
    var op = normOpt(it && it.optName);
    if (nm && op && map.no[nm + '\u0001' + op] != null) return at(map.no[nm + '\u0001' + op]);
    if (nm && map.n[nm] != null) return at(map.n[nm]);
    return '';
  }

  // 마크업:
  //   <a class="it-thumb" data-bc="" data-sku="" data-name="" data-opt="">
  //     <img class="it-img" alt=""><span class="it-ph">📷</span></a>
  // root 생략 시 document 전체. 이미 처리된 노드는 data-img-done 으로 건너뛴다.
  function fill(root, selector) {
    var scope = (typeof root === 'string') ? document.querySelector(root) : (root || document);
    if (!scope) return;
    var thumbs = scope.querySelectorAll(selector || '.it-thumb');
    if (!thumbs.length) return;
    load().then(function (r) {
      Array.prototype.forEach.call(thumbs, function (t) {
        if (t.getAttribute('data-img-done')) return;
        t.setAttribute('data-img-done', '1');
        var url = urlFor({
          barcode: t.getAttribute('data-bc'),
          skuCode: t.getAttribute('data-sku'),
          name: t.getAttribute('data-name'),
          optName: t.getAttribute('data-opt')
        }, r.map);
        if (!url) return;
        var img = t.querySelector('img');
        if (img) {
          // 목록·상세는 작게 보이므로 썸네일 우선, 실패하면 원본
          var sm = thumb(url);
          img.onload = function () { t.classList.add('ok'); };
          img.onerror = function () {
            if (sm !== url && img.src.indexOf(sm.slice(-24)) >= 0) { img.src = url; return; }
            t.classList.remove('ok');
          };
          img.src = sm;
        }
        // 원본 크게 보기 링크는 원본 URL 유지
        t.setAttribute('href', url);
        t.setAttribute('target', '_blank');
        t.setAttribute('rel', 'noopener');
      });
    });
  }

  return {
    load: load, prime: prime, urlFor: urlFor, normOpt: normOpt, fill: fill,
    thumb: thumb, imgAttrs: imgAttrs, isHeavy: isHeavy, THUMB_BASE: THUMB_BASE
  };
})();
