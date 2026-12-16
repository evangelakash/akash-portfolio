/* Shared motion. Transform/opacity only, one rAF loop, reduced-motion aware. */
(function(){
  'use strict';

  /* ---- inside the house's case-study popup ----
     The popup supplies the chrome, so the page drops its own nav; links back to
     the homepage and Esc close the popup instead of navigating the frame. */
  if (window.parent !== window && /(?:^|[?&])embed(?:[=&]|$)/.test(location.search)) {
    document.documentElement.classList.add('embed');
    var toParent = function(){ window.parent.postMessage({ type: 'close-case' }, location.origin); };
    document.addEventListener('click', function(e){
      var a = e.target.closest && e.target.closest('a[href]');
      if (a && /^(index|house)\.html(#.*)?$/.test(a.getAttribute('href'))) { e.preventDefault(); toParent(); }
    });
    document.addEventListener('keydown', function(e){ if (e.key === 'Escape') toParent(); });
  }
  var rmq = matchMedia('(prefers-reduced-motion: reduce)');
  var reduced = rmq.matches;
  /* Toggling Reduce Motion mid-session used to do nothing until a reload. */
  if (rmq.addEventListener) rmq.addEventListener('change', function(){ location.reload(); });

  /* ---- entrance + scroll reveals ---- */
  document.documentElement.classList.add('js');
  requestAnimationFrame(function(){ document.body.classList.add('is-ready'); });

  var reveals = [].slice.call(document.querySelectorAll('.reveal'));
  if (reduced || !('IntersectionObserver' in window)) {
    reveals.forEach(function(el){ el.classList.add('is-in'); });
  } else {
    var ro = new IntersectionObserver(function(entries){
      entries.forEach(function(e){
        if (!e.isIntersecting) return;
        e.target.classList.add('is-in');
        ro.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.08 });
    reveals.forEach(function(el){ ro.observe(el); });
  }

  /* ---- hero: layered parallax, pointer + scroll ---- */
  var stack = document.querySelector('.stack');
  if (stack && !reduced && matchMedia('(pointer:fine)').matches) {
    var planes = [].slice.call(stack.querySelectorAll('.plane')).map(function(el){
      return { el: el, px: +el.dataset.px || 0, py: +el.dataset.py || 0,
               s: +el.dataset.s || 0, rot: +el.dataset.rot || 0,
               base: el.dataset.base || '' };
    });
    var tx = 0, ty = 0, cx = 0, cy = 0;
    addEventListener('mousemove', function(e){
      var r = stack.getBoundingClientRect();
      tx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width/2)) / (innerWidth/2)));
      ty = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height/2)) / (innerHeight/2)));
    }, { passive: true });

    var hero = document.querySelector('.hero') || document.body;

    /* offsetHeight forces layout, so read it once and on resize, never per frame */
    var heroH = hero.offsetHeight || 1;
    addEventListener('resize', function(){ heroH = hero.offsetHeight || 1; }, { passive: true });

    var raf = 0, live = false;

    function tick(){
      cx += (tx - cx) * 0.08;                       // the lag is what gives them mass
      cy += (ty - cy) * 0.08;
      var sp = Math.max(0, Math.min(1, scrollY / heroH));
      planes.forEach(function(p){
        var x = cx * p.px, y = cy * p.py + sp * p.s;
        var rot = p.rot ? ' rotate(' + (cx * p.rot).toFixed(2) + 'deg)' : '';
        p.el.style.transform = 'translate3d(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px,0)' + p.base + rot;
      });
      raf = requestAnimationFrame(tick);
    }

    /* The loop used to run for the life of the page, writing transforms to five
       promoted layers while the hero was thousands of pixels off screen. */
    function start(){ if (live) return; live = true;
      planes.forEach(function(p){ p.el.style.willChange = 'transform'; });
      raf = requestAnimationFrame(tick); }
    function stop(){ if (!live) return; live = false;
      cancelAnimationFrame(raf);
      planes.forEach(function(p){ p.el.style.willChange = 'auto'; }); }

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function(es){
        es[es.length - 1].isIntersecting ? start() : stop();
      }, { threshold: 0 }).observe(stack);
    } else { start(); }

    document.addEventListener('visibilitychange', function(){
      document.hidden ? stop() : (stack.getBoundingClientRect().bottom > 0 && start());
    });
  }

  /* ---- hero scene: its loops pause whenever the hero is off screen ----
     Observers batch entries, so a fast scroll away and back delivers both.
     The last entry is the current state; the first one is stale. */
  if (stack && !reduced && 'IntersectionObserver' in window) {
    new IntersectionObserver(function(es){
      stack.classList.toggle('is-idle', !es[es.length - 1].isIntersecting);
    }, { threshold: 0 }).observe(stack);
  }

  /* ---- hero scene: the hover story ----
     Hover plays it and staying keeps it looping; leaving winds it down. Touch
     has no hover, so it plays once when the scene scrolls into view and again
     on tap. Reduced motion skips straight to the finished workflow. */
  if (stack && stack.hasAttribute('data-phase')) {
    var STEPS = [['typing',0],['thinking',900],['confused',2300],['ideas',4300],
                 ['idea',5700],['build',6700],['run',8300],['success',10300]];
    var storyTimers = [];
    function setPhase(p){ stack.setAttribute('data-phase', p); }
    function clearStory(){ storyTimers.forEach(clearTimeout); storyTimers = []; }
    function playStory(loop){
      clearStory();
      if (reduced) { setPhase('success'); return; }
      STEPS.forEach(function(s){ storyTimers.push(setTimeout(function(){ setPhase(s[0]); }, s[1])); });
      storyTimers.push(setTimeout(function(){
        if (!loop) { setPhase('idle'); return; }
        setPhase('typing');
        storyTimers.push(setTimeout(function(){ playStory(true); }, 700));
      }, 13600));
    }
    function stopStory(){ clearStory(); setPhase('idle'); }
    if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
      stack.addEventListener('pointerenter', function(){ playStory(true); });
      stack.addEventListener('pointerleave', stopStory);
    } else {
      var storySeen = false;
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function(es){
          var e = es[es.length - 1];
          if (e.isIntersecting && !storySeen) { storySeen = true; playStory(false); }
        }, { threshold: 0.6 }).observe(stack);
      }
      stack.addEventListener('click', function(){ playStory(false); });
    }
  }

  /* ---- scroll cue: draws once, retires once you've scrolled ---- */
  var cue = document.querySelector('.cue');
  if (cue) {
    document.querySelectorAll('.cue path').forEach(function(p){
      p.style.setProperty('--len', Math.ceil(p.getTotalLength()));
    });
    var done = false;
    addEventListener('scroll', function(){
      if (done || scrollY < innerHeight * 0.14) return;
      cue.classList.add('is-done'); done = true;
    }, { passive: true });
  }

  /* ---- sketch diagrams: draw themselves in when their section arrives ---- */
  var sketches = [].slice.call(document.querySelectorAll('.sketch'));
  sketches.forEach(function(sk){
    sk.querySelectorAll('.ink').forEach(function(p){
      if (p.getTotalLength) p.style.setProperty('--len', Math.ceil(p.getTotalLength()));
    });
  });
  if (sketches.length) {
    if (reduced || !('IntersectionObserver' in window)) {
      sketches.forEach(function(s){ s.classList.add('is-drawn'); });
    } else {
      var so = new IntersectionObserver(function(entries){
        entries.forEach(function(e){
          if (!e.isIntersecting) return;
          e.target.classList.add('is-drawn');
          so.unobserve(e.target);
        });
      }, { rootMargin: '0px 0px -18% 0px', threshold: 0.2 });
      sketches.forEach(function(s){ so.observe(s); });
    }
  }

  /* ---- case study index: scroll spy ----
     The two-column pages carry .cs-index in their left column; a page still on the
     old template carries .cs-rail. The same spy drives whichever one is there. */
  var rail = document.querySelector('.cs-index') || document.querySelector('.cs-rail');
  if (rail) {
    var links = [].slice.call(rail.querySelectorAll('a'));
    var secs  = links.map(function(a){ return document.querySelector(a.getAttribute('href')); });
    /* The current section is the last one whose top has passed the middle of the screen, or
       the first. It used to be whichever section last crossed a band across the middle, and a
       fast jump (Home, "Back to top") crosses nothing, so the highlight stayed where it was.
       Read on scroll, at most once a frame. */
    var here = -1, queued = false;
    var spy = function(){
      queued = false;
      var line = innerHeight / 2, i = 0;
      secs.forEach(function(s, k){ if (s && s.getBoundingClientRect().top <= line) i = k; });
      if (i === here) return;
      here = i;
      links.forEach(function(l, k){
        l.classList.toggle('is-here', k === i);
        /* the tick said "you are here" to sighted users only */
        if (k === i) l.setAttribute('aria-current', 'true');
        else l.removeAttribute('aria-current');
      });
    };
    var queueSpy = function(){ if (!queued) { queued = true; requestAnimationFrame(spy); } };
    addEventListener('scroll', queueSpy, { passive: true });
    addEventListener('resize', queueSpy, { passive: true });
    spy();
  }

  /* ---- s15 prompt demo: the process assembles while you read ----
     Explanatory loop. Runs only while on screen, never when the visitor
     asks for reduced motion, and tears itself down when it leaves.     */
  var pd = document.querySelector('.pd');
  if (pd) {
    var SENTENCE = 'an agent that reviews pull requests';
    var typeEl = pd.querySelector('.pd-type');
    var caret  = pd.querySelector('.pd-caret');
    var nodes  = [].slice.call(pd.querySelectorAll('.pd-node'));
    var lines  = [].slice.call(pd.querySelectorAll('.pd-link, .pd-stem, .pd-rail, .pd-feed'));

    lines.forEach(function(l){ l.style.setProperty('--len', Math.ceil(l.getTotalLength())); });

    if (reduced) {
      typeEl.textContent = SENTENCE;                  // static end state
    } else {
      var timers = [], running = false;

      var at = function(ms, fn){ timers.push(setTimeout(fn, ms)); };
      var clearAll = function(){ timers.forEach(clearTimeout); timers = []; };

      var reset = function(){
        typeEl.textContent = '';
        caret.setAttribute('x', 70);
        pd.classList.remove('is-built');
        nodes.forEach(function(n){ n.classList.remove('on'); });
        lines.forEach(function(l){ l.classList.remove('on'); });
      };

      var cycle = function(){
        if (!running) return;
        reset();
        pd.classList.add('is-typing');
        for (var i = 1; i <= SENTENCE.length; i++) {
          (function(i){
            at(i * 34, function(){
              typeEl.textContent = SENTENCE.slice(0, i);
              caret.setAttribute('x', 70 + typeEl.getComputedTextLength() + 3);
            });
          })(i);
        }
        var t = SENTENCE.length * 34;
        // the point of the demo: assembly starts before the sentence is finished
        at(t * 0.55,        function(){ nodes[0].classList.add('on'); lines[2].classList.add('on'); });
        at(t * 0.55 + 260,  function(){ lines[0].classList.add('on'); });
        at(t * 0.55 + 420,  function(){ nodes[1].classList.add('on'); lines[3].classList.add('on'); });
        at(t * 0.55 + 680,  function(){ lines[1].classList.add('on'); });
        at(t * 0.55 + 840,  function(){ nodes[2].classList.add('on'); lines[4].classList.add('on'); });
        at(t + 260,         function(){ lines[5].classList.add('on'); lines[6].classList.add('on'); });
        at(t + 520,         function(){ pd.classList.remove('is-typing'); pd.classList.add('is-built'); });
        at(t + 3000,        cycle);                   // hold, then run again
      };

      var io = new IntersectionObserver(function(entries){
        entries.forEach(function(e){
          if (e.isIntersecting && !running) { running = true; cycle(); }
          else if (!e.isIntersecting && running) { running = false; clearAll(); reset(); }
        });
      }, { threshold: 0.35 });
      io.observe(pd);
    }
  }


  /* ---- click to zoom ----
     In the reading column a wide screenshot can land at half its size or less, which
     takes its interface text below reading size. Any such image becomes a button that
     opens it at full size in a native modal dialog: Esc and the Close button shut it,
     focus is held inside while it is open and goes back to the image afterwards.
     Images that already show at (nearly) their own size are left alone. */
  var zoomables = [].slice.call(document.querySelectorAll('.cs-main figure img')).filter(function(img){
    return !img.closest('a, button');
  });
  if (zoomables.length && window.HTMLDialogElement) {
    var box = document.createElement('dialog');
    box.className = 'cs-lightbox';
    box.innerHTML = '<button type="button" class="btn btn--sm cs-lightbox__close">Close</button><img alt="">';
    document.body.appendChild(box);
    var boxImg = box.querySelector('img');
    var opener = null;
    var close = function(){ if (box.open) box.close(); };
    box.querySelector('.cs-lightbox__close').addEventListener('click', close);
    boxImg.addEventListener('click', close);
    box.addEventListener('click', function(e){ if (e.target === box) close(); });   // the empty ground around the image
    box.addEventListener('close', function(){
      boxImg.removeAttribute('src');
      if (opener) opener.focus({ preventScroll: true });
    });
    /* the largest file on offer: the srcset's widest candidate, else the img's own src */
    var largest = function(img){
      var best = img.currentSrc || img.src, bestW = 0, pic = img.parentNode;
      if (pic && pic.tagName === 'PICTURE') {
        [].forEach.call(pic.querySelectorAll('source'), function(s){
          (s.getAttribute('srcset') || '').split(',').forEach(function(c){
            var p = c.trim().split(/\s+/), w = parseInt(p[1], 10) || 0;
            if (p[0] && w >= bestW) { bestW = w; best = p[0]; }
          });
        });
      }
      return best;
    };
    /* A lazy image has no width until it arrives (the CSS sizes it from the file), so each
       one is measured once it has loaded. Shown at 80% of its size or more, it is left alone. */
    var consider = function(img){
      var natural = +img.getAttribute('width') || img.naturalWidth;
      if (!natural || !img.clientWidth || natural / img.clientWidth < 1.25) return;
      var target = img.parentNode.tagName === 'PICTURE' ? img.parentNode : img;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cs-zoom';
      btn.setAttribute('aria-label', 'Enlarge image' + (img.alt ? ': ' + img.alt : ''));
      target.parentNode.insertBefore(btn, target);
      btn.appendChild(target);
      btn.addEventListener('click', function(){
        opener = btn;
        boxImg.src = largest(img);
        boxImg.alt = img.alt;
        boxImg.width = +img.getAttribute('width') || img.naturalWidth;
        box.setAttribute('aria-label', img.alt || 'Enlarged image');
        box.showModal();
        box.scrollTop = 0; box.scrollLeft = 0;
        box.querySelector('.cs-lightbox__close').focus();
      });
    };
    zoomables.forEach(function(img){
      if (img.complete && img.naturalWidth) consider(img);
      else img.addEventListener('load', function(){ consider(img); }, { once: true });
    });
  }

  /* ---- cover videos ----
     A cover plays only while it is on screen (preload="none", so nothing downloads before that), pauses
     when it leaves, and never plays under reduced motion: the poster frame stands in. */
  var covers = [].slice.call(document.querySelectorAll('video[data-autoplay]'));
  if (covers.length && !reduced && 'IntersectionObserver' in window) {
    var vo = new IntersectionObserver(function(entries){
      entries.forEach(function(e){
        var v = e.target;
        if (e.isIntersecting) { var p = v.play(); if (p && p.catch) p.catch(function(){}); }
        else v.pause();
      });
    }, { rootMargin: '120px 0px', threshold: 0.25 });
    covers.forEach(function(v){ vo.observe(v); });
  }

})();

/* The 3D house is a 7 MB download on a host that gives about 80 KB/s here. When a visitor reaches for the
   3D view (hover, or the touch that precedes the tap), it starts arriving into the same cache the 3D page
   reads, so the wait has already begun by the time the page opens. Nothing is fetched otherwise. */
(function warmHouse() {
  const link = document.querySelector('.view-toggle a[href="3d.html"]');
  if (!link || !self.caches || !navigator.onLine) return;
  const conn = navigator.connection;
  if (conn && (conn.saveData || /^(slow-)?2g$/.test(conn.effectiveType || ''))) return;   // not on their data plan
  let started = false;
  const warm = async () => {
    if (started) return;
    started = true;
    try {
      const man = await fetch('img/house3d/house.json').then((r) => r.json());
      const parts = man.parts || { ext: 'house.glb' };
      const store = await caches.open(`akash-portfolio-${man.build}`);
      for (const file of [parts.ext, parts.int].filter(Boolean)) {   // the outside first: it opens the page
        const url = `img/house3d/${file}?v=${man.build}`;
        if (await store.match(url)) continue;
        const res = await fetch(url);
        if (res.ok) await store.put(url, res);
      }
    } catch (e) { /* a warm-up that fails costs nothing */ }
  };
  for (const ev of ['pointerenter', 'touchstart', 'focus']) link.addEventListener(ev, warm, { once: true, passive: true });
})();
