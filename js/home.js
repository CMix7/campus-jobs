/* =========================================================
 * home.js — 首页逻辑
 * 统计卡片 / 多条件筛选 / 14列表格 / 分页 / 卡片视图
 * ========================================================= */

renderNav("home");

(function () {
  /* ---------- 状态 ---------- */
  var state = {
    nature: "全部性质",
    industry: "全部行业",
    types: new Set(),
    grades: new Set(),
    locs: new Set(),
    deadline: "all",
    q: "",
    page: 1,
    size: 20,
    showExpired: false
  };
  var baseDate = getBaseDate();
  var base2Date = fmtISO(addDays(parseDate(baseDate), -2));
  var user = getUser();

  function fmtISO(d) {
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function jobGrades(j) { var m = j.batch.match(/20\d{2}届/g); return m ? m : []; }

  /* ---------- Hero 与统计 ---------- */
  var name = SITE.name;
  $("#heroTitle").innerHTML =
    esc(name.split(" ")[0] || name) + '<span class="hl-pink"> 校招</span>' +
    '<span class="hl-violet"> / 秋招 / 实习</span><br>信息<span class="hl-blue">免费汇总表</span>';
  $("#heroSlogan").textContent = SITE.slogan;
  $("#heroDesc").textContent = SITE.desc +
    " 岗位数据每 " + SITE.updateCycleDays + " 天批量更新一次，当前为功能演示版（岗位为示例数据，替换正式数据后本页数字自动重算）。";

  function computeStats() {
    var today = 0, last3 = 0;
    var setToday = {}, set3 = {};
    JOBS.forEach(function (j) {
      if (j.updated === baseDate && !setToday[j.company]) { setToday[j.company] = 1; today++; }
      if (j.updated >= base2Date && !set3[j.company]) { set3[j.company] = 1; last3++; }
    });
    return {
      today: today,
      last3: last3,
      total: JOBS.length,
      latest: baseDate.split("-").join("")
    };
  }
  function renderStats() {
    var s = computeStats();
    $("#statsRow").innerHTML =
      '<div class="stat-card"><div class="stat-label">🔥 今日更新企业</div><div class="stat-value">' + s.today + '<small> 家</small></div><span class="emoji">🏢</span></div>' +
      '<div class="stat-card"><div class="stat-label">⚡ 近3天更新企业</div><div class="stat-value">' + s.last3 + '<small> 家</small></div><span class="emoji">📈</span></div>' +
      '<div class="stat-card"><div class="stat-label">📚 累计发布岗位</div><div class="stat-value">' + s.total + '<small> 条</small></div><span class="emoji">💼</span></div>' +
      '<div class="stat-card"><div class="stat-label">🕒 最近更新日期</div><div class="stat-value" style="font-size:28px;">' + s.latest + '</div><span class="emoji">✨</span></div>';
  }
  renderStats();

  /* ---------- 下拉与 chips ---------- */
  NATURES.forEach(function (n) { $("#fNature").insertAdjacentHTML("beforeend", "<option>" + n + "</option>"); });
  INDUSTRIES.forEach(function (n) { $("#fIndustry").insertAdjacentHTML("beforeend", "<option>" + n + "</option>"); });

  function renderChips(box, items, set) {
    box.innerHTML = "";
    items.forEach(function (t) {
      var b = document.createElement("button");
      b.className = "chip" + (set.has(t) ? " on" : "");
      b.textContent = t;
      b.onclick = function () {
        set.has(t) ? set.delete(t) : set.add(t);
        state.page = 1; renderChips(box, items, set); render();
      };
      box.appendChild(b);
    });
  }
  renderChips($("#typeChips"), RECRUIT_TYPES, state.types);
  renderChips($("#gradeChips"), GRADES, state.grades);

  /* 地点多选弹层 */
  var locBtn = $("#locBtn"), locDrop = $("#locDrop");
  function renderLocDrop() {
    var html = "";
    Object.keys(LOCATION_GROUPS).forEach(function (g) {
      html += '<div class="loc-group"><h5>' + g + "</h5><div>";
      LOCATION_GROUPS[g].forEach(function (c) {
        html += '<button class="chip' + (state.locs.has(c) ? " on" : "") + '" data-loc="' + c + '">' + c + "</button>";
      });
      html += "</div></div>";
    });
    html += '<div class="loc-actions"><button class="btn btn-pink btn-xs" id="locClear">清空地点</button><button class="btn btn-violet btn-xs" id="locDone">完成 ∨</button></div>';
    locDrop.innerHTML = html;
    $all("[data-loc]", locDrop).forEach(function (b) {
      b.onclick = function () {
        var c = b.getAttribute("data-loc");
        state.locs.has(c) ? state.locs.delete(c) : state.locs.add(c);
        state.page = 1; renderLocDrop(); render();
      };
    });
    $("#locClear").onclick = function () { state.locs.clear(); state.page = 1; renderLocDrop(); render(); };
    $("#locDone").onclick = function () { locDrop.hidden = true; };
  }
  locBtn.onclick = function (e) { e.stopPropagation(); renderLocDrop(); locDrop.hidden = !locDrop.hidden; };
  document.addEventListener("click", function (e) {
    if (!locDrop.hidden && !locDrop.contains(e.target) && e.target !== locBtn) locDrop.hidden = true;
  });

  function syncLocBtn() {
    locBtn.textContent = state.locs.size
      ? "📍 " + Array.from(state.locs).join(" / ") + "（" + state.locs.size + "）"
      : "📍 选择地点（可多选）";
    locBtn.className = "chip" + (state.locs.size ? " on" : "");
  }

  /* ---------- 筛选 ---------- */
  $("#fNature").onchange = function () { state.nature = this.value; state.page = 1; render(); };
  $("#fIndustry").onchange = function () { state.industry = this.value; state.page = 1; render(); };
  $("#fDeadline").onchange = function () { state.deadline = this.value; state.page = 1; render(); };
  $("#showExpired").onchange = function () { state.showExpired = this.checked; render(); };
  $("#pageSize").onchange = function () { state.size = +this.value; state.page = 1; render(); };
  var searchTimer = null;
  $("#fSearch").oninput = function () {
    var v = this.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () { state.q = v.trim(); state.page = 1; render(); }, 220);
  };
  $("#btnReset").onclick = function () {
    state.nature = "全部性质"; state.industry = "全部行业"; state.types.clear();
    state.grades.clear(); state.locs.clear(); state.deadline = "all";
    state.q = ""; state.page = 1; state.showExpired = false;
    $("#fNature").value = "全部性质"; $("#fIndustry").value = "全部行业";
    $("#fDeadline").value = "all"; $("#fSearch").value = ""; $("#showExpired").checked = false;
    renderChips($("#typeChips"), RECRUIT_TYPES, state.types);
    renderChips($("#gradeChips"), GRADES, state.grades);
    render(); toast("已重置全部筛选");
  };

  function passFilter(j, includeExpired) {
    if (!includeExpired && isExpired(j)) return false;
    if (state.nature !== "全部性质" && j.nature !== state.nature) return false;
    if (state.industry !== "全部行业" && j.industry !== state.industry) return false;
    if (state.types.size && !j.types.some(function (t) { return state.types.has(t); })) return false;
    if (state.grades.size) {
      /* batch 中「2027届」截取为「27届」，与筛选chips对齐 */
      var ok = jobGrades(j).some(function (g) { return state.grades.has(g.slice(2)); });
      if (!ok) return false;
    }
    if (state.locs.size) {
      var hit = j.locations.some(function (c) { return state.locs.has(c); });
      if (!hit && state.locs.has("远程") && j.remote) hit = true;
      if (!hit) return false;
    }
    if (state.deadline === "soon" && !deadlineSoon(j)) return false;
    if (state.deadline === "rolling" && !(j.deadline === "招满为止" || j.deadline === "尽快投递")) return false;
    if (state.q) {
      var q = state.q.toLowerCase();
      var hay = (j.company + " " + j.positions.join(" ") + " " + j.industry + " " + j.id + " " + j.batch + " " + j.deadline).toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  }

  function getFiltered() {
    return JOBS.filter(function (j) { return passFilter(j, state.showExpired); }).sort(function (a, b) {
      return b.updated.localeCompare(a.updated) || a.id.localeCompare(b.id);
    });
  }

  /* ---------- 渲染：表格 ---------- */
  function locText(j) {
    var arr = j.locations.slice(0, 4).map(esc).join(" / ");
    if (j.locations.length > 4) arr += ' <span class="tag-tag" style="font-weight:900;color:#3a86ff;">+' + (j.locations.length - 4) + "</span>";
    if (j.remote) arr += ' <span class="tag tag-blue">【远程】</span>';
    return arr;
  }
  function salaryCell(j) {
    if (j.salaryOpen) {
      return '<b style="font-weight:900;">' + esc(j.salaryText) + "</b><small>仅网络参考</small>";
    }
    return user
      ? '<b style="font-weight:900;">' + esc(j.salaryText) + "</b><small>仅网络参考</small>"
      : '<button class="locked" data-login>🔒 登录后可见</button>';
  }
  function linkCell(url) {
    if (url) return '<a class="ext-link" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">查看公告 ↗</a>';
    return user ? '<span class="muted">暂无公开外链</span>' : '<button class="locked" data-login>🔒 登录后可见</button>';
  }
  function applyCell(url) {
    if (url) return '<a class="ext-link" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">投递官网 ↗</a>';
    return user ? '<span class="muted">暂无公开外链</span>' : '<button class="locked" data-login>🔒 登录后可见</button>';
  }
  function deadlineCell(j) {
    if (j.deadline === "招满为止") return '<span class="deadline-text">招满为止</span>';
    if (j.deadline === "尽快投递") return '<span style="color:#fb5607;font-weight:900;">尽快投递</span>';
    var soon = deadlineSoon(j);
    return '<span class="deadline-date' + (soon ? " soon" : "") + '">' + esc(j.deadline) + "</span>" +
           (isExpired(j) ? ' <span class="tag" style="background:#6d6787;color:#fff;">已截止</span>' : "");
  }
  function progressCell(j) {
    return inProgress(j.id)
      ? '<a class="tag tag-mint" href="progress.html" style="text-align:center;">✓ 已在进展表</a>'
      : '<button class="btn btn-xs" data-add="' + j.id + '">+ 进展表</button>';
  }
  function updatedCell(j) {
    var t = "";
    if (j.updated === baseDate) t = ' <span class="tag tag-pink">今日更新</span>';
    else if (j.updated >= base2Date) t = ' <span class="tag tag-yellow">近期更新</span>';
    return "<b style='font-weight:900;'>" + fmtMD(j.updated) + "</b>" + t;
  }

  /* ---------- 渲染：卡片 ---------- */
  function cardHTML(j) {
    var badge = j.updated === baseDate ? '<span class="tag tag-pink">🔥 今日更新</span>'
      : (j.updated >= base2Date ? '<span class="tag tag-yellow">近期更新</span>' : "");
    var salary = j.salaryOpen || user
      ? '<span class="card-salary">' + esc(j.salaryText) + "</span>"
      : '<span class="card-salary locked" data-login>🔒 登录后可见</span>';
    var applyBtn = j.apply
      ? '<a class="btn btn-pink btn-sm" href="' + esc(j.apply) + '" target="_blank" rel="noopener noreferrer">🚀 立即投递</a>'
      : (user ? '<span class="muted">暂无公开链接</span>'
              : '<button class="btn btn-violet btn-sm" data-login>🔒 登录后投递</button>');
    return '<article class="job-card">' +
      '<div class="card-top"><div class="card-company">' + esc(j.company) + '</div>' + badge + "</div>" +
      '<div class="card-meta">' +
        '<span class="tag tag-violet">' + esc(j.batch) + "</span>" +
        '<span class="tag tag-border">' + esc(j.industry) + "</span>" +
        '<span class="tag tag-blue">' + esc(j.locations.slice(0, 3).join("/")) + (j.locations.length > 3 ? "+N" : "") + (j.remote ? " 远程" : "") + "</span>" +
      "</div>" +
      '<p class="card-pos"><b style="font-weight:900;">招聘岗位：</b>' + esc(j.positions.join("、")) + "</p>" +
      '<div class="card-bottom">' + salary + applyBtn + "</div>" +
      '<div>' + progressCell(j) + "</div>" +
      "</article>";
  }

  /* ---------- 分页 ---------- */
  function pageLinkHTML(cur, total) {
    function btn(txt, p, dis, on) {
      return '<button class="page-btn' + (on ? " on" : "") + '"' + (dis ? " disabled" : ' data-page="' + p + '"') + ">" + txt + "</button>";
    }
    var h = btn("‹ 上一页", state.page - 1, state.page <= 1);
    var pages = [];
    for (var i = 1; i <= total; i++) {
      if (i === 1 || i === total || Math.abs(i - state.page) <= 1) pages.push(i);
      else if (pages[pages.length - 1] !== "...") pages.push("...");
    }
    pages.forEach(function (p) {
      if (p === "...") h += '<span class="page-ellipsis">…</span>';
      else h += btn(p, p, false, p === state.page);
    });
    h += btn("下一页 ›", state.page + 1, state.page >= total);
    h += '<span class="page-jump">跳至 <input type="number" min="1" max="' + total + '" id="pageJump" value="' + state.page + '"> 页</span>';
    return h;
  }

  /* ---------- 总渲染 ---------- */
  function render() {
    user = getUser();
    var list = getFiltered();
    var total = Math.max(1, Math.ceil(list.length / state.size));
    if (state.page > total) state.page = total;

    var start = (state.page - 1) * state.size;
    var pageItems = list.slice(start, start + state.size);

    /* 结果计数 */
    var expiredCount = JOBS.filter(isExpired).length;
    $("#resultCount").innerHTML = "共 <b>" + list.length + "</b> 条岗位" +
      (pageItems.length ? " · 第 " + state.page + " / " + total + " 页" : "");
    if (expiredCount && !state.showExpired) {
      $("#resultCount").insertAdjacentHTML("beforeend",
        ' <span class="tag" style="background:rgba(109,103,135,.12);color:#6d6787;">已自动隐藏 ' + expiredCount + " 条过期岗位</span>");
    }

    /* 表格 */
    var body = $("#jobBody");
    body.innerHTML = "";
    $("#emptyBox").hidden = pageItems.length > 0;
    pageItems.forEach(function (j) {
      var tr = document.createElement("tr");
      if (j.updated === baseDate) tr.className = "row-new";
      else if (j.updated >= base2Date) tr.className = "row-recent";
      tr.innerHTML =
        "<td>" + esc(j.id) + "</td>" +
        "<td>" + updatedCell(j) + "</td>" +
        '<td class="cell-company">' + esc(j.company) + "</td>" +
        "<td>" + esc(j.industry) + "</td>" +
        "<td>" + natureTag(j.nature) + "</td>" +
        '<td class="cell-positions">' + esc(j.positions.join("、")) + "</td>" +
        "<td>" + locText(j) + "</td>" +
        '<td class="cell-salary">' + salaryCell(j) + "</td>" +
        '<td class="cell-intro">' + esc(j.intro) + "</td>" +
        "<td>" + linkCell(j.announcement) + "</td>" +
        '<td><b style="font-weight:900;">' + esc(j.batch) + "</b></td>" +
        "<td>" + deadlineCell(j) + "</td>" +
        "<td>" + applyCell(j.apply) + "</td>" +
        '<td class="cell-center">' + progressCell(j) + "</td>";
      body.appendChild(tr);
    });

    /* 卡片 */
    $("#cardGrid").innerHTML = pageItems.map(cardHTML).join("") ||
      '<div class="empty-box" style="grid-column:1/-1;"><div class="big">🔭</div><h4>本页没有岗位</h4><p>换个筛选条件试试～</p></div>';

    /* 分页（上/下两处） */
    var pag = pageItems.length || list.length ? pageLinkHTML(state.page, total) : "";
    ["#paginationTop", "#paginationBottom"].forEach(function (sel) {
      var el = $(sel);
      el.innerHTML = pag;
      $all("[data-page]", el).forEach(function (b) {
        b.onclick = function () {
          state.page = +b.getAttribute("data-page");
          render();
          window.scrollTo({ top: $("#filterPanel").offsetTop - 90, behavior: "smooth" });
        };
      });
      var inp = $("#pageJump", el);
      if (inp) inp.onkeydown = function (e) {
        if (e.key === "Enter") {
          var p = parseInt(this.value, 10);
          if (p >= 1 && p <= total) { state.page = p; render(); window.scrollTo({ top: 0, behavior: "smooth" }); }
          else toast("页码范围：1 - " + total, false);
        }
      };
    });

    bindDynamic();
    syncLocBtn();
  }

  function natureTag(n) {
    var map = { "民营": "tag-border", "国企": "tag-blue", "央企": "tag-violet", "事业单位": "tag-mint", "社会组织": "tag-yellow", "外企": "tag-pink" };
    return '<span class="tag ' + (map[n] || "tag-border") + '">' + esc(n) + "</span>";
  }

  /* 动态绑定：登录占位 / 加进展表 */
  function bindDynamic() {
    $all("[data-login]").forEach(function (b) {
      b.onclick = requireLoginTip;
    });
    $all("[data-add]").forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute("data-add");
        var job = JOBS.find(function (j) { return j.id === id; });
        if (!job) return;
        var r = addToProgress(job);
        if (r === "added") toast("✓ 已加入「我的投递进展」", true);
        else toast("这条岗位已在进展表中");
        render();
      };
    });
  }

  render();
})();
