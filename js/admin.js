/* =========================================================
 * admin.js — 管理后台
 * 岗位增删改（草稿机制）+ 一键清理过期 + 发布到 GitHub Pages
 * 配置（仓库名/Token）保存在本机浏览器 localStorage
 * ========================================================= */

renderNav("home");

(function () {
  var K_PASS = "xzh_admin_pass";
  var K_CFG = "xzh_repo_cfg";
  var K_DRAFT = "xzh_admin_draft";

  var pass = LS.get(K_PASS, null);
  var cfg = LS.get(K_CFG, null);
  var draft = LS.get(K_DRAFT, null); /* null=没有草稿（直接用线上数据） */
  var dirty = false; /* 本次会话是否改过 */

  /* ---------- 工具 ---------- */
  function b64utf8(s) {
    var bytes = new TextEncoder().encode(s);
    var bin = "";
    bytes.forEach(function (b) { bin += String.fromCharCode(b); });
    return btoa(bin);
  }
  function todayYMD() { return todayStr(); }
  function nextJobId(list) {
    var ymd = todayYMD().replace(/-/g, "").slice(2); /* YYMMDD */
    var n = 0;
    list.forEach(function (j) {
      if (j.id.slice(0, 6) === ymd) n = Math.max(n, parseInt(j.id.slice(6), 10) || 0);
    });
    return ymd + String(n + 1).padStart(3, "0");
  }
  function currentList() { return draft ? draft : JOBS.slice(); }
  function saveDraft(list) {
    draft = list;
    dirty = true;
    LS.set(K_DRAFT, list);
    renderFlag();
  }

  /* ---------- 密码门 ---------- */
  function renderGate() {
    var box = $("#gateBox");
    if (pass === null) {
      $("#gateTitle").textContent = "🔑 首次使用：设置管理密码";
      box.innerHTML =
        '<label class="field"><span>设置密码（至少4位，保存在本机）</span><input type="password" id="gPass1" placeholder="输入密码"></label>' +
        '<label class="field" style="margin-top:12px;"><span>再输一遍</span><input type="password" id="gPass2" placeholder="确认密码"></label>' +
        '<div class="modal-actions" style="margin-top:16px;"><button class="btn btn-pink" id="gSetBtn">保存并进入</button></div>';
      $("#gSetBtn").onclick = function () {
        var a = $("#gPass1").value, b = $("#gPass2").value;
        if (a.length < 4) { toast("密码至少4位", false); return; }
        if (a !== b) { toast("两次输入不一致", false); return; }
        pass = a; LS.set(K_PASS, a);
        enterApp();
      };
    } else {
      $("#gateTitle").textContent = "🔑 管理员登录";
      box.innerHTML =
        '<label class="field"><span>管理密码</span><input type="password" id="gPass" placeholder="输入密码"></label>' +
        '<div class="modal-actions" style="margin-top:16px;"><button class="btn btn-pink" id="gLoginBtn">进入后台</button></div>';
      $("#gLoginBtn").onclick = function () {
        if ($("#gPass").value === pass) enterApp();
        else toast("密码不对，请重试", false);
      };
    }
  }
  function enterApp() {
    $("#gateSec").hidden = true;
    $("#appSec").hidden = false;
    renderFlag();
    renderTable();
  }

  function renderFlag() {
    $("#draftFlag").hidden = !(draft && dirty);
  }

  /* ---------- 主表格 ---------- */
  function renderTable() {
    var list = currentList();
    var tbody = $("#adminBody");
    $("#adminEmpty").hidden = list.length > 0;
    var m = { added: 0 };
    tbody.innerHTML = "";
    list.slice().sort(function (a, b) { return b.updated.localeCompare(a.updated) || a.id.localeCompare(b.id); }).forEach(function (j) {
      var tr = document.createElement("tr");
      var st;
      if (isExpired(j)) st = '<span class="tag" style="background:#6d6787;color:#fff;">已过期</span>';
      else if (deadlineSoon(j)) st = '<span class="tag tag-tangerine">即将截止</span>';
      else st = '<span class="tag tag-mint">招聘中</span>';
      tr.innerHTML =
        "<td><b>" + esc(j.id) + "</b></td>" +
        "<td>" + esc(j.updated) + (j.updated === todayYMD() ? ' <span class="tag tag-pink">今日</span>' : "") + "</td>" +
        "<td><b style='font-weight:900;'>" + esc(j.company) + "</b></td>" +
        "<td>" + j.positions.length + " 个</td>" +
        "<td>" + esc(j.batch) + "</td>" +
        "<td>" + (/^\d{4}\//.test(j.deadline) ? esc(j.deadline) : '<span style="color:#06d6a0;font-weight:900;">' + esc(j.deadline) + "</span>") + "</td>" +
        "<td>" + st + "</td>" +
        "<td>" +
          '<button class="btn btn-xs" data-edit="' + j.id + '">✏️ 编辑</button> ' +
          '<button class="btn btn-xs" style="background:rgba(109,103,135,.15);color:#6d6787;" data-del="' + j.id + '">🗑 删除</button>' +
        "</td>";
      tbody.appendChild(tr);
    });
    $all("[data-edit]", tbody).forEach(function (b) {
      b.onclick = function () { openEditor(currentList().find(function (x) { return x.id === b.getAttribute("data-edit"); })); };
    });
    $all("[data-del]", tbody).forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute("data-del");
        var it = currentList().find(function (x) { return x.id === id; });
        if (!it) return;
        if (!confirm("删除岗位【" + it.company + "】？（删除后需点「发布更新」才会对线上生效）")) return;
        saveDraft(currentList().filter(function (x) { return x.id !== id; }));
        renderTable();
        toast("已在草稿中删除，记得发布", true);
      };
    });
  }

  /* ---------- 新增 / 编辑 ---------- */
  function openEditor(job) {
    var isNew = !job;
    var list = currentList();
    var j = isNew
      ? { id: nextJobId(list), updated: todayYMD(), company: "", industry: INDUSTRIES[0], nature: NATURES[0],
          positions: [], locations: [], remote: false, salaryOpen: true, salaryText: "约10k/月", intro: "",
          announcement: "", apply: "", batch: "2027届秋招", types: ["校招", "秋招"], deadline: "招满为止" }
      : JSON.parse(JSON.stringify(job));

    var locations = new Set(j.locations);
    var types = new Set(j.types);
    var root = $("#editorRoot");
    root.innerHTML =
      '<div class="modal-mask"><div class="modal-card wide" id="edBox" role="dialog">' +
      '<button class="modal-close" id="edClose">✕</button>' +
      '<h3 class="modal-title">' + (isNew ? "✚ 新增岗位（编号 " + j.id + " 自动分配）" : "✏️ 编辑岗位（编号 " + esc(j.id) + " 保留不变）") + "</h3>" +
      '<div class="form-grid">' +
        '<label class="field"><span>公司全称 *</span><input type="text" id="edCompany" value="' + esc(j.company) + '" placeholder="如：XX股份有限公司"></label>' +
        '<label class="field"><span>行业 *</span><select id="edIndustry">' + INDUSTRIES.map(function (x) { return '<option' + (x === j.industry ? " selected" : "") + ">" + x + "</option>"; }).join("") + "</select></label>" +
        '<label class="field"><span>企业性质 *</span><select id="edNature">' + NATURES.map(function (x) { return '<option' + (x === j.nature ? " selected" : "") + ">" + x + "</option>"; }).join("") + "</select></label>" +
        '<label class="field"><span>批次 / 类型 *</span><input type="text" id="edBatch" value="' + esc(j.batch) + '" placeholder="如：2027届秋招 / 2027届 / 2028届实习"></label>' +
        '<label class="field full"><span>招聘岗位 *（多个岗位用顿号「、」分隔，完整罗列不要省略）</span><textarea class="area" id="edPositions">' + esc(j.positions.join("、")) + "</textarea></label>" +
        '<div class="field full"><span>工作地点（多选）</span><div id="edLocs" style="max-height:150px;overflow:auto;">' + buildLocChips(locations) + "</div></div>" +
        '<label class="field"><span>远程岗位</span><div class="radio-line"><label><input type="checkbox" id="edRemote"' + (j.remote ? " checked" : "") + "> 含【远程】岗位</label></div></label>" +
        '<label class="field"><span>招聘类型筛选标签（多选）</span><div class="chip-group" id="edTypes">' + buildTypeChips(types) + "</div></label>" +
        '<label class="field"><span>参考薪资 *</span><input type="text" id="edSalary" value="' + esc(j.salaryText) + '" placeholder="如：约20k/月"></label>' +
        '<label class="field"><span>薪资是否公开展示</span><div class="radio-line"><label><input type="checkbox" id="edSalaryOpen"' + (j.salaryOpen ? " checked" : "") + "> 公开（不勾=登录后可见，但填写的薪资保留备用）</label></div></label>" +
        '<label class="field"><span>招聘公告链接（留空=显示登录后可见）</span><input type="text" id="edAnnounce" value="' + esc(j.announcement || "") + '" placeholder="https://企业官方公告页"></label>' +
        '<label class="field"><span>投递入口链接（留空=显示登录后可见）</span><input type="text" id="edApply" value="' + esc(j.apply || "") + '" placeholder="https://企业官方网申地址"></label>' +
        '<label class="field full"><span>企业说明（100字以内，客观描述）</span><textarea class="area" id="edIntro" style="min-height:70px;">' + esc(j.intro) + "</textarea></label>" +
        '<div class="field full"><span>截止时间 *</span><div class="radio-line">' +
          '<label><input type="radio" name="edDl" value="date" id="edDlRadioDate"' + (/^\d{4}\//.test(j.deadline) ? " checked" : "") + '> 明确日期</label>' +
          '<input type="date" id="edDlDate" style="border:2px solid rgba(131,56,236,.2);border-radius:12px;padding:8px 12px;">' +
          '<label><input type="radio" name="edDl" value="full"' + (j.deadline === "招满为止" ? " checked" : "") + '> 招满为止</label>' +
          '<label><input type="radio" name="edDl" value="soon"' + (j.deadline === "尽快投递" ? " checked" : "") + '> 尽快投递</label>' +
        "</div></div>" +
        (isNew ? "" : '<div class="field full"><span>更新日期</span><div class="radio-line"><label><input type="checkbox" id="edMarkToday" checked> 标记为今日更新（更新日期改为今天）</label></div></div>') +
      "</div>" +
      '<div class="modal-actions"><button class="btn btn-pink" id="edSave">💾 保存到草稿</button><button class="btn btn-ghost" id="edCancel">取消</button></div>' +
      "</div></div>";

    /* 预填日期 */
    if (/^\d{4}\/\d{2}\/\d{2}$/.test(j.deadline)) $("#edDlDate").value = j.deadline.replace(/\//g, "-");
    function bindChips(sel, set) {
      $all(sel + " .chip").forEach(function (c) {
        c.onclick = function () {
          var v = c.getAttribute("data-v");
          set.has(v) ? set.delete(v) : set.add(v);
          c.classList.toggle("on");
        };
      });
    }
    bindChips("#edLocs", locations);
    bindChips("#edTypes", types);
    $("#edCancel").onclick = function () { root.innerHTML = ""; };
    $("#edClose").onclick = function () { root.innerHTML = ""; };

    $("#edSave").onclick = function () {
      var company = $("#edCompany").value.trim();
      var positions = $("#edPositions").value.split(/[、,，;；\n]/).map(function (s) { return s.trim(); }).filter(Boolean);
      var batch = $("#edBatch").value.trim();
      if (!company) { toast("请填写公司全称", false); return; }
      if (!positions.length) { toast("请填写招聘岗位", false); return; }
      if (!batch) { toast("请填写批次/类型", false); return; }
      var dlRadio = ($all('input[name="edDl"]').find(function (r) { return r.checked; }) || {}).value;
      var deadline;
      if (dlRadio === "date") {
        var d = $("#edDlDate").value;
        if (!d) { toast("请选择截止日期", false); return; }
        deadline = d.replace(/-/g, "/");
      } else if (dlRadio === "full") deadline = "招满为止";
      else deadline = "尽快投递";
      var locArr = Array.from(locations);
      if (!locArr.length) { toast("请至少选择一个工作地点", false); return; }
      var typeArr = Array.from(types);
      if (!typeArr.length) { toast("请至少选择一个招聘类型标签", false); return; }

      var obj = {
        id: j.id,
        updated: isNew ? todayYMD() : ($("#edMarkToday") && $("#edMarkToday").checked ? todayYMD() : j.updated),
        company: company,
        industry: $("#edIndustry").value,
        nature: $("#edNature").value,
        positions: positions,
        locations: locArr,
        remote: $("#edRemote").checked,
        salaryOpen: $("#edSalaryOpen").checked,
        salaryText: $("#edSalary").value.trim() || "约10k/月",
        intro: $("#edIntro").value.trim().slice(0, 120),
        announcement: $("#edAnnounce").value.trim() || null,
        apply: $("#edApply").value.trim() || null,
        batch: batch,
        types: typeArr,
        deadline: deadline
      };
      var list = currentList();
      var i = list.findIndex(function (x) { return x.id === obj.id; });
      if (isNew) list.push(obj);
      else list[i] = obj;
      saveDraft(list);
      renderTable();
      root.innerHTML = "";
      toast(isNew ? "已新增到草稿，记得发布" : "已保存修改，记得发布", true);
    };
  }
  function buildLocChips(set) {
    var html = '<div class="chip-group">';
    Object.keys(LOCATION_GROUPS).forEach(function (g) {
      html += '<div class="loc-group"><h5 style="font-size:13px;color:#8338ec;margin:8px 0 4px;">' + g + "</h5><div>";
      LOCATION_GROUPS[g].forEach(function (c) {
        html += '<button type="button" class="chip' + (set.has(c) ? " on" : "") + '" data-v="' + c + '">' + c + "</button>";
      });
      html += "</div></div>";
    });
    return html + "</div>";
  }
  function buildTypeChips(set) {
    return RECRUIT_TYPES.map(function (t) {
      return '<button type="button" class="chip' + (set.has(t) ? " on" : "") + '" data-v="' + t + '">' + t + "</button>";
    }).join("");
  }

  $("#btnNew").onclick = function () { openEditor(null); };

  /* ---------- 清理过期 ---------- */
  $("#btnClean").onclick = function () {
    var expired = currentList().filter(isExpired);
    if (!expired.length) { toast("没有已过截止日期的岗位需要清理"); return; }
    var names = expired.map(function (j) { return j.company; }).join("、");
    if (!confirm("发现 " + expired.length + " 条已过期岗位：\n" + names.slice(0, 200) + (names.length > 200 ? "…" : "") + "\n\n确认从岗位库中清理？（需发布后线上生效）")) return;
    saveDraft(currentList().filter(function (j) { return !isExpired(j); }));
    renderTable();
    toast("已清理 " + expired.length + " 条过期岗位，记得发布", true);
  };

  /* ---------- 托管配置 ---------- */
  $("#btnCfg").onclick = function () {
    var root = $("#cfgRoot");
    var c = LS.get(K_CFG, null) || { owner: "", repo: "", branch: "main", token: "" };
    root.innerHTML =
      '<div class="modal-mask"><div class="modal-card">' +
      '<button class="modal-close" data-close>✕</button>' +
      '<h3 class="modal-title">⚙️ 托管配置（GitHub）</h3>' +
      '<p class="modal-tip">部署完成后由我帮你填好，不用手动改。Token 只保存在你自己浏览器里，用于发布数据更新。</p>' +
      '<label class="field"><span>GitHub 用户名</span><input type="text" id="cfOwner" value="' + esc(c.owner) + '" placeholder="如 yinxuening"></label>' +
      '<label class="field"><span>仓库名</span><input type="text" id="cfRepo" value="' + esc(c.repo) + '" placeholder="如 campus-jobs"></label>' +
      '<label class="field"><span>分支</span><input type="text" id="cfBranch" value="' + esc(c.branch) + '" placeholder="main"></label>' +
      '<label class="field"><span>访问令牌 Token（细粒度，仅本仓库内容写权限）</span><input type="password" id="cfToken" value="' + esc(c.token) + '" placeholder="github_pat_ 开头"></label>' +
      '<div class="modal-actions"><button class="btn btn-pink" id="cfSave">保存配置</button><button class="btn btn-ghost" data-close>取消</button></div>' +
      "</div></div>";
    var mask = root.firstChild;
    mask.addEventListener("click", function (e) { if (e.target === mask || e.target.hasAttribute("data-close")) root.innerHTML = ""; });
    $("#cfSave").onclick = function () {
      var nc = {
        owner: $("#cfOwner").value.trim(), repo: $("#cfRepo").value.trim(),
        branch: $("#cfBranch").value.trim() || "main", token: $("#cfToken").value.trim()
      };
      if (!nc.owner || !nc.repo || !nc.token) { toast("三项都要填写", false); return; }
      LS.set(K_CFG, nc);
      cfg = nc;
      root.innerHTML = "";
      toast("配置已保存，可以发布了", true);
    };
  };

  /* ---------- 生成 data.js ---------- */
  function buildDataJs(jobs) {
    var head =
      "/* =========================================================\n" +
      " * data.js — 站点配置 + 岗位数据库（由管理后台生成）\n" +
      " * ---------------------------------------------------------\n" +
      " * 【每3天更新规则】\n" +
      " *  · 新增岗位：管理后台「新增岗位」，编号自动分配，更新日期自动今天；\n" +
      " *  · 清理过期：管理后台「清理过期岗位」一键下架已过截止日的岗位；\n" +
      " *  · 更新已有：编辑岗位时编号保留不变，更新日期自动刷新为今天；\n" +
      " *  · 「招满为止/尽快投递」类岗位：每周期人工核验企业公告，关闭即删除；\n" +
      " *  · 首页统计（今日更新企业/近3天更新企业/累计岗位/最近更新日期）自动重算。\n" +
      " * 【核验规则】公司全称、岗位名称、招聘届数、截止时间、公告链接、投递链接\n" +
      " *  至少两个独立来源交叉一致后方可录入。\n" +
      " * 最近发布：" + nowDateTime() + "（管理后台）\n" +
      " * ========================================================= */\n\n";
    var body = head +
      "const SITE = " + JSON.stringify(SITE, null, 2) + ";\n\n" +
      "const INDUSTRIES = " + JSON.stringify(INDUSTRIES) + ";\n\n" +
      "const NATURES = " + JSON.stringify(NATURES) + ";\n\n" +
      "const RECRUIT_TYPES = " + JSON.stringify(RECRUIT_TYPES) + ";\n\n" +
      "const GRADES = " + JSON.stringify(GRADES) + ";\n\n" +
      "const LOCATION_GROUPS = " + JSON.stringify(LOCATION_GROUPS, null, 2) + ";\n\n" +
      "/* 岗位库（共 " + jobs.length + " 条） */\n" +
      "const JOBS = [\n  " + jobs.map(function (j) { return JSON.stringify(j); }).join(",\n  ") + "\n];\n";
    return body;
  }

  /* ---------- 发布 ---------- */
  $("#btnPublish").onclick = function () {
    var c = LS.get(K_CFG, null);
    if (!c || !c.owner || !c.repo || !c.token) {
      toast("请先点「⚙️ 托管配置」填写仓库信息", false);
      $("#btnCfg").onclick();
      return;
    }
    var list = currentList();
    if (!list.length) {
      if (!confirm("岗位库为空！确认要发布一个空岗位库吗？")) return;
    }
    var content = buildDataJs(list);
    publishContent(c, content, function (ok, msg) {
      if (ok) {
        /* 发布成功：更新本地基准、备份下载、清草稿标记 */
        dirty = false;
        LS.set(K_DRAFT, null); LS.del(K_DRAFT);
        draft = null;
        renderFlag();
        downloadBackup(content);
        toast("✅ 发布成功！线上网站约1分钟内生效（GitHub Pages 需重新构建）", true);
      } else {
        toast("发布失败：" + msg, false);
      }
    });
  };

  function publishContent(c, content, done) {
    var api = "https://api.github.com/repos/" + c.owner + "/" + c.repo + "/contents/js/data.js";
    var headers = {
      "Authorization": "Bearer " + c.token,
      "Accept": "application/vnd.github+json"
    };
    /* 第一步：拿当前文件 sha */
    fetch(api + "?ref=" + encodeURIComponent(c.branch), { headers: headers })
      .then(function (r) { return r.status === 200 ? r.json() : null; })
      .catch(function () { return null; })
      .then(function (meta) {
        var body = {
          message: "数据更新 " + nowDateTime() + "（管理后台）",
          content: b64utf8(content),
          branch: c.branch
        };
        if (meta && meta.sha) body.sha = meta.sha;
        return fetch(api, {
          method: "PUT",
          headers: headers,
          body: JSON.stringify(body)
        });
      })
      .then(function (r) {
        if (r.status === 200 || r.status === 201) return r.json();
        if (r.status === 401) throw new Error("Token 无效或已过期（去后台配置里更新 Token）");
        if (r.status === 404) throw new Error("找不到仓库或文件路径（检查配置的用户名/仓库名/分支）");
        if (r.status === 409) throw new Error("文件已被别人更新，请刷新页面重试");
        if (r.status === 403) throw new Error("Token 权限不足或触发限流（Token 需勾选本仓库 Contents 写权限）");
        throw new Error("HTTP " + r.status);
      })
      .then(function () { done(true); })
      .catch(function (e) { done(false, e.message || "网络异常"); });
  }

  function downloadBackup(text) {
    var blob = new Blob(["\ufeff" + text], { type: "text/plain;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "data-" + todayYMD().replace(/-/g, "") + "-backup.txt";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  /* ---------- 初始化 ---------- */
  renderGate();
})();
