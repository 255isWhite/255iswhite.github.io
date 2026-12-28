(function () {
  const host = document.getElementById("wvm-fig-host");
  const scrolly = document.getElementById("fig-scrolly");
  const stage = document.getElementById("fig-stage");
  if (!host || !scrolly || !stage) return;

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  fetch("/images/wvm/wvm_teaser.svg")
    .then((r) => { if (!r.ok) throw new Error("fetch failed"); return r.text(); })
    .then((txt) => {
      host.innerHTML = txt;
      const svg = host.querySelector("svg");
      if (!svg) throw new Error("no svg");
      // 该 SVG 只有 width/height、没有 viewBox：先用原始尺寸补上 viewBox，
      // 再移除固定宽高，才能按正确宽高比随容器自适应缩放。
      if (!svg.getAttribute("viewBox")) {
        const w = parseFloat(svg.getAttribute("width")) || 3860;
        const h = parseFloat(svg.getAttribute("height")) || 930;
        svg.setAttribute("viewBox", "0 0 " + w + " " + h);
      }
      svg.removeAttribute("width");
      svg.removeAttribute("height");
      svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
      if (!reduce) setup(svg);
    })
    .catch(() => {
      host.innerHTML =
        '<img src="/images/wvm/wvm_teaser.svg" alt="World Value Model pipeline teaser" style="width:100%;height:auto;border-radius:12px;">';
    });

  function setup(svg) {
    // 选取所有可绘制叶子元素作为动画单元（排除 <defs> 内的模板元素）
    const nodes = Array.from(svg.querySelectorAll("path, image, use, text")).filter(
      (el) => !el.closest("defs")
    );
    if (!nodes.length) return;

    const RAMP = 0.28; // 单个元素从出现到完全显现占据的进度宽度

    let units = [];

    function measure() {
      const data = nodes.map((el) => {
        let cx = 0, cy = 0;
        try {
          const r = el.getBoundingClientRect();
          cx = r.left + r.width / 2;
          cy = r.top + r.height / 2;
        } catch (e) {}
        const tag = el.tagName.toLowerCase();
        const stroke = el.getAttribute && el.getAttribute("stroke");
        const isStroke = tag === "path" && stroke && stroke !== "none";
        // 箭头的直线段：蓝色描边，用于和坐标轴/网格线等其它描边区分。
        const isArrowLine =
          isStroke && stroke.toUpperCase().indexOf("0099E5") !== -1;
        // 柱状图的柱子：填充 #0099E5 且路径无曲线命令（矩形）；
        // 借此与左侧带曲线的 WVM logo / 箭头三角区分开。
        const fill = (el.getAttribute && el.getAttribute("fill")) || "";
        const d = (el.getAttribute && el.getAttribute("d")) || "";
        const hasCurve = /[csqta]/i.test(d);
        const isBar =
          tag === "path" &&
          fill.toUpperCase().indexOf("0099E5") !== -1 &&
          !hasCurve;
        // 箭头三角：带曲线的小尺寸填充路径（用包围盒大小与大尺寸的
        // WVM logo / 圆柱填充区分开），需与其线段一起逐渐"长出"。
        let isArrow = false;
        if (tag === "path" && fill && fill !== "none" && hasCurve && el.getBBox) {
          try {
            const b = el.getBBox();
            isArrow = Math.max(b.width, b.height) < 400;
          } catch (e) {}
        }
        let len = 0;
        let reverse = false;
        if (isStroke && el.getTotalLength) {
          try {
            len = el.getTotalLength();
            // 统一让描边从几何左端向右端绘制：
            // 若路径起点在终点右侧（即原本右→左），则反转 dashoffset 符号
            if (len && el.getPointAtLength) {
              const s = el.getPointAtLength(0);
              const e = el.getPointAtLength(len);
              reverse = s.x > e.x;
            }
          } catch (e) {}
        }
        return { el, cx, cy, isStroke, isArrowLine, isBar, isArrow, len, reverse };
      });
      const xs = data.map((d) => d.cx);
      const minX = Math.min.apply(null, xs);
      const maxX = Math.max.apply(null, xs);
      const span = maxX - minX || 1;
      data.forEach((d) => {
        d.rp = (d.cx - minX) / span; // 0(最左) .. 1(最右)
        if (d.isStroke && d.len) {
          d.el.style.strokeDasharray = d.len + " " + d.len;
        }
        if (d.isBar) {
          // 锚定柱子底边，配合 scaleY 实现从下往上生长
          d.el.style.transformBox = "fill-box";
          d.el.style.transformOrigin = "50% 100%";
        }
      });

      // 为每个箭头三角找到与之相接的描边线段，沿线段方向擦除显现，
      // 并在时间上紧跟该线段绘制完成，使箭头与直线连成一段连续动画。
      // 箭头自身带有 matrix 翻转变换（会影响裁剪方向判断），故用一个无
      // 变换的 <g> 包裹后，在屏幕对齐的坐标系里对包裹层做 clip-path 擦除。
      // 蓝色箭头线段：缓存屏幕坐标端点，供"找相接点"与"分组"使用。
      const arrowLines = data.filter((d) => d.isArrowLine && d.len);
      arrowLines.forEach((L) => {
        try {
          const m = L.el.getScreenCTM();
          L._a = L.el.getPointAtLength(0).matrixTransform(m);
          L._b = L.el.getPointAtLength(L.len).matrixTransform(m);
        } catch (e) { L._a = L._b = null; }
      });

      data.forEach((d) => {
        if (!d.isArrow) return;
        // 找到与箭头相接的线段端点（conn）：箭头从这里"长出来"。
        let conn = null, host = null, best = Infinity;
        arrowLines.forEach((L) => {
          [L._a, L._b].forEach((pt) => {
            if (!pt) return;
            const dist = Math.hypot(pt.x - d.cx, pt.y - d.cy);
            if (dist < best) { best = dist; conn = pt; host = L; }
          });
        });
        // 擦除方向取"汇入点 → 箭头主体中心"，即从线段相接处朝箭尖显现。
        // 对弯曲箭头同样成立（不依赖线段切线方向，避免沿垂直轴中间发散）。
        d.clipR = d.clipL = d.clipT = d.clipB = false;
        if (conn) {
          const dx = d.cx - conn.x, dy = d.cy - conn.y;
          const th = 0.25 * Math.max(Math.abs(dx), Math.abs(dy));
          d.clipR = dx > th;
          d.clipL = dx < -th;
          d.clipB = dy > th;
          d.clipT = dy < -th;
        }
        if (!d.clipR && !d.clipL && !d.clipT && !d.clipB) d.clipR = true; // 兜底
        let g = d.el.parentNode;
        if (!g || g.getAttribute("data-fig-arrow") !== "1") {
          g = document.createElementNS("http://www.w3.org/2000/svg", "g");
          g.setAttribute("data-fig-arrow", "1");
          d.el.parentNode.insertBefore(g, d.el);
          g.appendChild(d.el);
        }
        d.wrap = g;
        d.host = host;
      });

      // 把同一根箭头的各部分（折线段 + 箭头三角）归为一组，使其共享同一
      // 时间窗口：同时开始、同时结束，整条折线作为一个整体被"画出"。
      // 折线段之间按端点邻近相连，箭头三角并入其相接线段所在的组。
      const parts = data.filter((d) => d.isArrowLine || d.isArrow);
      const idx = new Map();
      parts.forEach((p, i) => idx.set(p, i));
      const parent = parts.map((_, i) => i);
      const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
      const union = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent[ra] = rb; };
      const TH = 16; // 端点视为相连的像素阈值
      for (let i = 0; i < arrowLines.length; i++) {
        for (let j = i + 1; j < arrowLines.length; j++) {
          const A = arrowLines[i], B = arrowLines[j];
          const near = (p, q) => p && q && Math.hypot(p.x - q.x, p.y - q.y) < TH;
          if (near(A._a, B._a) || near(A._a, B._b) || near(A._b, B._a) || near(A._b, B._b)) {
            union(idx.get(A), idx.get(B));
          }
        }
      }
      parts.forEach((p) => { if (p.isArrow && p.host) union(idx.get(p), idx.get(p.host)); });
      const groups = new Map();
      parts.forEach((p) => {
        const r = find(idx.get(p));
        if (!groups.has(r)) groups.set(r, []);
        groups.get(r).push(p);
      });
      groups.forEach((members) => {
        let mn = Infinity, mx = -Infinity;
        members.forEach((p) => { mn = Math.min(mn, p.cx); mx = Math.max(mx, p.cx); });
        const grp = { rp: ((mn + mx) / 2 - minX) / span };
        members.forEach((p) => { p.group = grp; });
      });
      units = data;
    }

    function apply(p) {
      for (let i = 0; i < units.length; i++) {
        const u = units[i];
        if (u.isArrow && u.wrap) {
          // 箭头与同组折线段共享时间窗口：同时开始、同时结束，沿方向线性
          // 擦除显现，与直线段的 dashoffset 绘制保持同一种"画出"质感。
          const start = (u.group ? u.group.rp : u.rp) * (1 - RAMP);
          let a = (p - start) / RAMP;
          a = a < 0 ? 0 : a > 1 ? 1 : a;
          const hide = (1 - a) * 100;
          const t = u.clipT ? hide : 0;
          const r = u.clipR ? hide : 0;
          const b = u.clipB ? hide : 0;
          const l = u.clipL ? hide : 0;
          u.wrap.style.opacity = a <= 0 ? 0 : 1;
          u.wrap.style.clipPath =
            "inset(" + t + "% " + r + "% " + b + "% " + l + "%)";
          continue;
        }
        // 箭头线段用所在组的统一窗口，其它描边/元素按自身位置依次出现。
        const start = (u.group ? u.group.rp : u.rp) * (1 - RAMP);
        let a = (p - start) / RAMP;
        a = a < 0 ? 0 : a > 1 ? 1 : a;
        // 箭头线段只靠 dashoffset 逐渐画出、始终保持满不透明度，
        // 与箭头三角颜色完全一致（避免绘制途中线段偏淡）。
        u.el.style.opacity = u.isArrowLine ? (a > 0 ? 1 : 0) : a;
        if (u.isStroke && u.len) {
          u.el.style.strokeDashoffset = (u.reverse ? -u.len : u.len) * (1 - a);
        }
        if (u.isBar) {
          // 轻微回弹缓动，让柱子从底部生长更有活力
          const e = 1 - Math.pow(1 - a, 3);
          u.el.style.transform = "scaleY(" + e + ")";
        }
      }
    }

    measure();

    // 初始隐藏，等进入视口后用时间轴自动从左到右逐步装配
    apply(0);
    let played = false;
    const DURATION = 1350; // ms

    function play() {
      if (played) return;
      played = true;
      const t0 = performance.now();
      function frame(now) {
        let p = (now - t0) / DURATION;
        if (p > 1) p = 1;
        apply(p);
        if (p < 1) requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    }

    window.addEventListener("resize", () => {
      const wasPlayed = played;
      measure();
      apply(wasPlayed ? 1 : 0);
    });

    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) { play(); io.disconnect(); }
        });
      }, { threshold: 0.35 });
      io.observe(stage);
    } else {
      play();
    }
  }
})();
