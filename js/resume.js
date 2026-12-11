/* =========================================================
 * resume.js — 简历管理模块
 * 多份简历：新建 / 上传 / 在线模板编辑 / 导出txt / 设为默认
 * 数据结构保存在 localStorage（K.resumes）
 * ========================================================= */

renderNav("resume");

(function () {
  var editing = null; /* 当前编辑中的简历对象引用 */

  function getResumes() { return LS.get(K.resumes, []); }
  function setResumes(list) { LS.set(K.resumes, list); }
  function defaultId() { return LS.get(K.defaultResume, ""); }

  function uid() { return "r" + Date.now() + Math.random().toString(36).slice(2, 6); }
  function blankResume(title) {
    return {
      id: uid(), title: title || "我的简历 " + (getResumes().length + 1),
      createdAt: nowDateTime(), updatedAt: nowDateTime(),
      basic: { name: "", phone: "", email: "", intent: "" },
      edu: [], work: [], proj: [],
      skills: "", summary: "",
      file: null, rawText: ""
    };
  }

  /* ---------- 列表渲染 ---------- */
  function render() {
    var list = getResumes();
    var defId = defaultId();
    var grid = $("#resumeGrid");
    if (!list.length) {
      grid.innerHTML =
        '<div class="empty-box" style="grid-column:1/-1;"><div class="big">📄</div>' +
        "<h4>还没有简历</h4><p>点上面的「新建空白简历」或「上传简历文件」开始吧！</p></div>";
      return;
    }
    grid.innerHTML = list.map(function (r) {
      var isDef = r.id === defId;
      return '<article class="resume-card' + (isDef ? " default-ring" : "") + '">' +
        '<span class="badge-emoji">' + (isDef ? "⭐ 默认简历" : "📄 " + esc(r.title)) + "</span>" +
        "<h4>" + esc(r.title) + "</h4>" +
        '<div class="meta">' +
          (r.basic.name ? "👤 " + esc(r.basic.name) + "　" : "") +
          (r.basic.intent ? "🎯 " + esc(r.basic.intent) + "<br>" : "🎯 暂无求职意向<br>") +
          "📚 教育 " + r.edu.length + " 段 ·💼 实习 " + r.work.length + " 段 ·🛠 项目 " + r.proj.length + " 段<br>" +
          "🕒 更新于 " + esc(r.updatedAt) +
          (r.file ? "<br>📎 附件：" + esc(r.file.name) : "") +
        "</div>" +
        '<div class="ops">' +
          '<button data-op="edit" data-id="' + r.id + '">✏️ 编辑</button>' +
          (isDef ? "" : '<button data-op="def" data-id="' + r.id + '">⭐ 设为默认</button>') +
          '<button data-op="export" data-id="' + r.id + '">⬇️ 导出txt</button>' +
          '<button data-op="del" data-id="' + r.id + '">🗑 删除</button>' +
        "</div></article>";
    }).join("");
    $all("[data-op]", grid).forEach(function (b) {
      b.onclick = function () { handleOp(b.getAttribute("data-op"), b.getAttribute("data-id")); };
    });
  }

  function handleOp(op, id) {
    var list = getResumes();
    var r = list.find(function (x) { return x.id === id; });
    if (!r) return;
    if (op === "edit") openEditor(r);
    if (op === "def") {
      LS.set(K.defaultResume, id);
      toast("已设为默认简历，AI网申助手将使用这份", true);
      render();
    }
    if (op === "export") downloadTxt(r);
    if (op === "del") {
      if (!confirm("确定删除简历「" + r.title + "」？删除后无法恢复。")) return;
      setResumes(list.filter(function (x) { return x.id !== id; }));
      if (defaultId() === id) LS.del(K.defaultResume);
      toast("已删除");
      render();
    }
  }

  function downloadTxt(r) {
    var text = resumeToText(r);
    var blob = new Blob(["\ufeff" + text], { type: "text/plain;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = r.title.replace(/[\\/:*?"<>|]/g, "_") + ".txt";
    a.click();
    URL.revokeObjectURL(a.href);
  }
  function resumeToText(r) {
    var L = [];
    L.push("════════════════════════════════");
    L.push("  " + r.title);
    L.push("════════════════════════════════", "");
    L.push("【基本信息】");
    L.push("姓名：" + (r.basic.name || "-"));
    L.push("电话：" + (r.basic.phone || "-"));
    L.push("邮箱：" + (r.basic.email || "-"));
    L.push("求职意向：" + (r.basic.intent || "-"), "");
    L.push("【教育背景】");
    if (r.edu.length) r.edu.forEach(function (e) {
      L.push("· " + e.school + " | " + e.major + " | " + e.degree + " | " + e.time);
    }); else L.push("（待补充）");
    L.push("", "【实习经历】");
    if (r.work.length) r.work.forEach(function (e) {
      L.push("· " + e.company + " | " + e.role + " | " + e.time);
      if (e.desc) e.desc.split("\n").forEach(function (d) { if (d.trim()) L.push("   - " + d.trim()); });
    }); else L.push("（待补充）");
    L.push("", "【项目经历】");
    if (r.proj.length) r.proj.forEach(function (e) {
      L.push("· " + e.name + " | " + e.role + " | " + e.time);
      if (e.desc) e.desc.split("\n").forEach(function (d) { if (d.trim()) L.push("   - " + d.trim()); });
    }); else L.push("（待补充）");
    L.push("", "【技能与证书】", r.skills || "（待补充）");
    L.push("", "【自我评价】", r.summary || "（待补充）");
    if (r.rawText) L.push("", "【上传文件原文】", r.rawText);
    return L.join("\n");
  }

  /* ---------- 上传 ---------- */
  $("#fileUpload").onchange = function () {
    var f = this.files && this.files[0];
    this.value = "";
    if (!f) return;
    var ext = f.name.split(".").pop().toLowerCase();
    if (ext === "txt" || ext === "md") {
      var reader = new FileReader();
      reader.onload = function () {
        var r = blankResume(f.name.replace(/\.(txt|md)$/i, ""));
        r.file = { name: f.name, size: f.size };
        r.rawText = String(reader.result).slice(0, 20000);
        r.summary = "（内容由上传文件导入，可编辑补充）";
        var list = getResumes(); list.push(r); setResumes(list);
        if (!defaultId()) LS.set(K.defaultResume, r.id);
        toast("上传成功，已导入文本内容", true);
        render();
      };
      reader.readAsText(f, "utf-8");
    } else {
      var r2 = blankResume(f.name.replace(/\.[^.]+$/, ""));
      r2.file = { name: f.name, size: f.size };
      var list2 = getResumes(); list2.push(r2); setResumes(list2);
      if (!defaultId()) LS.set(K.defaultResume, r2.id);
      toast("已记录文件「" + f.name + "」（Word/PDF 在线解析将在正式版提供）", true);
      render();
    }
  };

  $("#btnNew").onclick = function () {
    var r = blankResume();
    var list = getResumes(); list.push(r); setResumes(list);
    if (!defaultId()) LS.set(K.defaultResume, r.id);
    openEditor(r);
  };

  /* ---------- 模板编辑器（弹窗） ---------- */
  function entryBlockHTML(type, e, idx) {
    var head = { edu: "教育背景", work: "实习经历", proj: "项目经历" }[type];
    if (type === "edu") {
      return '<div class="entry-block" data-type="' + type + '" data-idx="' + idx + '">' +
        '<div class="entry-head"><b>' + head + " #" + (idx + 1) + '</b><button data-del="' + idx + '">删除本段</button></div>' +
        '<div class="eb-grid">' +
          '<label class="field"><span>学校</span><input type="text" data-f="school" value="' + esc(e.school || "") + '"></label>' +
          '<label class="field"><span>专业</span><input type="text" data-f="major" value="' + esc(e.major || "") + '"></label>' +
          '<label class="field"><span>学历</span><select data-f="degree">' +
            ["本科", "硕士", "博士", "其他"].map(function (d) { return "<option" + (e.degree === d ? " selected" : "") + ">" + d + "</option>"; }).join("") +
          "</select></label>" +
          '<label class="field"><span>时间段</span><input type="text" data-f="time" placeholder="如 2023.09-2027.06" value="' + esc(e.time || "") + '"></label>' +
        "</div></div>";
    }
    var f1 = type === "work" ? "公司名称" : "项目名称";
    var f2 = type === "work" ? "岗位" : "担任角色";
    return '<div class="entry-block" data-type="' + type + '" data-idx="' + idx + '">' +
      '<div class="entry-head"><b>' + head + " #" + (idx + 1) + '</b><button data-del="' + idx + '">删除本段</button></div>' +
      '<div class="eb-grid">' +
        '<label class="field"><span>' + f1 + '</span><input type="text" data-f="a" value="' + esc(e.a || "") + '"></label>' +
        '<label class="field"><span>' + f2 + '</span><input type="text" data-f="b" value="' + esc(e.b || "") + '"></label>' +
        '<label class="field full"><span>时间段</span><input type="text" data-f="time" placeholder="如 2026.06-2026.09" value="' + esc(e.time || "") + '"></label>' +
      '</div>' +
      '<label class="field full"><span>具体内容（每行一条，建议用动词+结果+数据）</span><textarea class="area" data-f="desc">' + esc(e.desc || "") + "</textarea></label>" +
      "</div>";
  }

  function editorHTML(r) {
    return '<div class="modal-mask" id="editMask"><div class="modal-card wide" role="dialog" aria-label="简历编辑">' +
      '<button class="modal-close" id="editClose">✕</button>' +
      '<h3 class="modal-title">✏️ 编辑简历</h3>' +
      '<label class="field full"><span>简历标题</span><input type="text" id="rTitle" value="' + esc(r.title) + '"></label>' +
      '<div class="editor-grid">' +
        '<label class="field"><span>姓名</span><input type="text" id="rName" value="' + esc(r.basic.name) + '"></label>' +
        '<label class="field"><span>电话</span><input type="text" id="rPhone" value="' + esc(r.basic.phone) + '"></label>' +
        '<label class="field"><span>邮箱</span><input type="text" id="rEmail" value="' + esc(r.basic.email) + '"></label>' +
        '<label class="field"><span>求职意向</span><input type="text" id="rIntent" placeholder="如：后端开发工程师 / 产品经理" value="' + esc(r.basic.intent) + '"></label>' +
      "</div>" +
      '<div class="editor-grid">' +
        '<div class="full"><b style="font-weight:900;">📚 教育背景</b>' +
          '<div id="eduList">' + (r.edu.map(function (e, i) { return entryBlockHTML("edu", e, i); }).join("") || '<p class="muted">还没有，点下方添加。</p>') + "</div>" +
          '<button class="btn btn-ghost btn-sm add-entry" data-add="edu">✚ 添加教育经历</button>' +
        "</div>" +
        '<div class="full"><b style="font-weight:900;">💼 实习经历</b>' +
          '<div id="workList">' + (r.work.map(function (e, i) { return entryBlockHTML("work", e, i); }).join("") || '<p class="muted">还没有，点下方添加。</p>') + "</div>" +
          '<button class="btn btn-ghost btn-sm add-entry" data-add="work">✚ 添加实习经历</button>' +
        "</div>" +
        '<div class="full"><b style="font-weight:900;">🛠 项目经历</b>' +
          '<div id="projList">' + (r.proj.map(function (e, i) { return entryBlockHTML("proj", e, i); }).join("") || '<p class="muted">还没有，点下方添加。</p>') + "</div>" +
          '<button class="btn btn-ghost btn-sm add-entry" data-add="proj">✚ 添加项目经历</button>' +
        "</div>" +
        '<label class="field full"><span>技能与证书</span><textarea class="area" id="rSkills" placeholder="如：Python / SQL / 英语六级 / 计算机二级">' + esc(r.skills) + "</textarea></label>" +
        '<label class="field full"><span>自我评价</span><textarea class="area" id="rSummary" style="min-height:110px;">' + esc(r.summary) + "</textarea></label>" +
        (r.rawText ? '<label class="field full"><span>📎 上传文件原文（可编辑）</span><textarea class="area" id="rRaw" style="min-height:110px;">' + esc(r.rawText) + "</textarea></label>" : "") +
      "</div>" +
      '<div class="modal-actions">' +
        '<button class="btn btn-pink" id="rSave">💾 保存简历</button>' +
        '<button class="btn btn-ghost" id="rCancel">取消</button>' +
      "</div></div></div>";
  }

  function collect() {
    var r = editing;
    if (!r) return;
    r.basic.name = $("#rName").value.trim();
    r.basic.phone = $("#rPhone").value.trim();
    r.basic.email = $("#rEmail").value.trim();
    r.basic.intent = $("#rIntent").value.trim();
    r.title = $("#rTitle").value.trim() || r.title;
    r.skills = $("#rSkills").value;
    r.summary = $("#rSummary").value;
    if ($("#rRaw")) r.rawText = $("#rRaw").value;
    ["edu", "work", "proj"].forEach(function (type) {
      var out = [];
      $all('.entry-block[data-type="' + type + '"]').forEach(function (b) {
        var g = {};
        $all("[data-f]", b).forEach(function (inp) { g[inp.getAttribute("data-f")] = inp.value.trim(); });
        if (type === "edu") out.push({ school: g.school, major: g.major, degree: g.degree, time: g.time });
        else out.push({ a: g.a, b: g.b, time: g.time, desc: g.desc });
      });
      r[type] = out;
    });
  }

  function openEditor(r) {
    editing = r;
    var root = $("#editorRoot");
    root.innerHTML = editorHTML(r);
    /* 增删段 */
    function bindEntryOps() {
      $all("[data-del]").forEach(function (b) {
        b.onclick = function () {
          var type = b.closest(".entry-block").getAttribute("data-type");
          var idx = +b.getAttribute("data-del");
          renderList(type, r[type].filter(function (_, i) { return i !== idx; }));
        };
      });
    }
    function renderList(type, arr) {
      r[type] = arr;
      var box = { edu: "#eduList", work: "#workList", proj: "#projList" }[type];
      $(box).innerHTML = arr.map(function (e, i) { return entryBlockHTML(type, e, i); }).join("") ||
        '<p class="muted">还没有，点下方添加。</p>';
      bindEntryOps();
    }
    $all(".add-entry").forEach(function (b) {
      b.onclick = function () {
        var type = b.getAttribute("data-add");
        var blank = type === "edu"
          ? { school: "", major: "", degree: "本科", time: "" }
          : { a: "", b: "", time: "", desc: "" };
        r[type] = r[type].concat([blank]);
        renderList(type, r[type]);
      };
    });
    bindEntryOps();
    /* 保存 / 取消 */
    $("#rSave").onclick = function () {
      collect();
      r.updatedAt = nowDateTime();
      var list = getResumes();
      var i = list.findIndex(function (x) { return x.id === r.id; });
      if (i >= 0) list[i] = r; else list.push(r);
      setResumes(list);
      if (!defaultId()) LS.set(K.defaultResume, r.id);
      closeEditor();
      toast("简历已保存", true);
      render();
    };
    $("#rCancel").onclick = closeEditor;
    $("#editClose").onclick = closeEditor;
  }
  function closeEditor() { $("#editorRoot").innerHTML = ""; editing = null; }

  render();
})();
