/* =========================================================
 * progress.js — 我的投递进展模块
 * 状态流转：待投递/已投递/笔试/面试/offer/已拒绝
 * 记录投递时间、更新时间、备注；支持筛选与CSV导出
 * 数据来源：首页「+ 进展表」写入 localStorage（K.progress）
 * ========================================================= */

renderNav("progress");

(function () {
  var STATUSES = ["待投递", "已投递", "笔试", "面试", "offer", "已拒绝"];
  var STATUS_COLOR = {
    "待投递": "background:#3a86ff;color:#fff;",
    "已投递": "background:#8338ec;color:#fff;",
    "笔试": "background:#fb5607;color:#fff;",
    "面试": "background:#ff006e;color:#fff;",
    "offer": "background:#06d6a0;color:#fff;",
    "已拒绝": "background:#6d6787;color:#fff;"
  };
  var filter = "全部";

  function list() { return getProgress(); }

  function render() {
    var all = list();
    var shown = filter === "全部" ? all : all.filter(function (p) { return p.status === filter; });

    /* 统计 chips */
    var chips = '<button class="chip' + (filter === "全部" ? " on" : "") + '" data-st="全部">全部 ' + all.length + "</button>";
    STATUSES.forEach(function (s) {
      var n = all.filter(function (p) { return p.status === s; }).length;
      chips += '<button class="chip' + (filter === s ? " on" : "") + '" data-st="' + s + '">' + s + " " + n + "</button>";
    });
    $("#statChips").innerHTML = chips;
    $all("[data-st]").forEach(function (b) {
      b.onclick = function () { filter = b.getAttribute("data-st"); render(); };
    });

    /* 表格 */
    var tbody = $("#pvBody");
    $("#pvEmpty").hidden = shown.length > 0;
    tbody.innerHTML = "";
    shown.forEach(function (p) {
      var tr = document.createElement("tr");
      var deadlineHTML = /^\d{4}\/\d{2}\/\d{2}$/.test(p.deadline)
        ? '<span style="color:#fb5607;font-weight:900;">' + esc(p.deadline) + "</span>"
        : '<span style="color:#06d6a0;font-weight:900;">' + esc(p.deadline || "-") + "</span>";
      tr.innerHTML =
        "<td>" + esc(p.jobId || "-") + "</td>" +
        '<td><b style="font-weight:900;">' + esc(p.company) + "</b></td>" +
        '<td style="max-width:260px;">' + esc((p.positions || []).slice(0, 4).join("、")) +
          ((p.positions || []).length > 4 ? ' <span style="color:#3a86ff;font-weight:900;">+' + (p.positions.length - 4) + "</span>" : "") + "</td>" +
        "<td>" + esc(p.batch || "-") + "</td>" +
        "<td>" + deadlineHTML + "</td>" +
        "<td><select class=\"status-select st-" + p.status + "\" data-status=\"" + p.jobId + "\">" +
          STATUSES.map(function (s) {
            return '<option value="' + s + '"' + (p.status === s ? " selected" : "") + ">" + s + "</option>";
          }).join("") +
        "</select></td>" +
        '<td><input type="text" class="note-input" data-applied="' + p.jobId + '" placeholder="点此记录" value="' + esc(p.appliedAt) + '"></td>' +
        "<td>" + esc(p.addedAt) + "</td>" +
        '<td><input type="text" class="note-input" data-note="' + p.jobId + '" placeholder="如：笔试题目/面试官/结果" value="' + esc(p.note) + '"></td>' +
        "<td>" +
          (p.apply ? '<a class="btn btn-xs" style="background:#3a86ff;color:#fff;" href="' + esc(p.apply) + '" target="_blank" rel="noopener noreferrer">去投递 ↗</a> ' : "") +
          '<button class="btn btn-xs" style="background:#6d6787;color:#fff;" data-del="' + p.jobId + '">删除</button>' +
        "</td>";
      tbody.appendChild(tr);
    });

    /* 状态切换 */
    $all("[data-status]").forEach(function (sel) {
      sel.onchange = function () {
        var id = this.getAttribute("data-status");
        changeStatus(id, this.value);
      };
    });
    /* 备注与投递时间 */
    $all("[data-note]").forEach(function (inp) {
      inp.onchange = function () {
        var all2 = list();
        var it = all2.find(function (x) { return x.jobId === inp.getAttribute("data-note"); });
        if (it) { it.note = inp.value.trim(); saveProgress(all2); toast("备注已保存", true); }
      };
    });
    $all("[data-applied]").forEach(function (inp) {
      inp.onchange = function () {
        var all2 = list();
        var it = all2.find(function (x) { return x.jobId === inp.getAttribute("data-applied"); });
        if (it) { it.appliedAt = inp.value.trim(); saveProgress(all2); toast("投递时间已记录", true); }
      };
    });
    /* 删除 */
    $all("[data-del]").forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute("data-del");
        var all2 = list();
        var it = all2.find(function (x) { return x.jobId === id; });
        if (!it) return;
        if (!confirm("从进展表删除「" + it.company + "」？")) return;
        saveProgress(all2.filter(function (x) { return x.jobId !== id; }));
        toast("已删除");
        render();
      };
    });
  }

  function changeStatus(id, status) {
    var all = list();
    var it = all.find(function (x) { return x.jobId === id; });
    if (!it) return;
    it.status = status;
    /* 首次标记为已投递时自动记录时间 */
    if (status === "已投递" && !it.appliedAt) it.appliedAt = nowDateTime().slice(0, 10);
    saveProgress(all);
    toast("已更新为「" + status + "」" + (status === "offer" ? "，恭喜！🌸" : ""), true);
    render();
  }

  $("#pvFilter").onchange = function () { filter = this.value; render(); };

  /* 快捷手动添加 */
  $("#pvDemoAdd").onclick = function () {
    openAddModal();
  };
  function openAddModal() {
    var root = $("#modalRoot");
    root.innerHTML =
      '<div class="modal-mask" id="addMask"><div class="modal-card">' +
      '<button class="modal-close" data-close>✕</button>' +
      '<h3 class="modal-title">✚ 手动添加岗位到进展表</h3>' +
      '<p class="modal-tip">从首页点「+ 进展表」可自动带全信息；此入口用于补充本站之外的岗位。</p>' +
      '<label class="field"><span>公司名称 *</span><input type="text" id="naCompany" placeholder="如：XX科技股份有限公司"></label>' +
      '<label class="field"><span>岗位（顿号分隔）</span><input type="text" id="naPos" placeholder="如：算法工程师、数据分析师"></label>' +
      '<label class="field"><span>批次/类型</span><input type="text" id="naBatch" placeholder="如：2027届秋招"></label>' +
      '<label class="field"><span>投递入口链接（可选）</span><input type="text" id="naApply" placeholder="https://…"></label>' +
      '<div class="modal-actions"><button class="btn btn-pink" id="naSave">保存</button><button class="btn btn-ghost" data-close>取消</button></div>' +
      "</div></div>";
    var mask = $("#addMask");
    mask.addEventListener("click", function (e) {
      if (e.target === mask || e.target.hasAttribute("data-close")) root.innerHTML = "";
    });
    $("#naSave").onclick = function () {
      var c = $("#naCompany").value.trim();
      if (!c) { toast("请填写公司名称", false); return; }
      var all = list();
      all.push({
        jobId: "manual-" + Date.now(),
        company: c,
        positions: $("#naPos").value.split(/[、,，]/).map(function (s) { return s.trim(); }).filter(Boolean),
        batch: $("#naBatch").value.trim(),
        deadline: "手动记录",
        apply: $("#naApply").value.trim() || null,
        status: "待投递",
        addedAt: nowDateTime(),
        appliedAt: "",
        note: "（手动添加）"
      });
      saveProgress(all);
      root.innerHTML = "";
      toast("已添加到进展表", true);
      render();
    };
  }

  /* CSV 导出 */
  $("#pvExport").onclick = function () {
    var all = list();
    if (!all.length) { toast("进展表为空，先添加岗位", false); return; }
    function cell(v) { v = (v == null ? "" : String(v)); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
    var rows = [["编号", "公司", "招聘岗位", "批次/类型", "截止时间", "状态", "投递时间", "记录时间", "备注"]];
    all.forEach(function (p) {
      rows.push([p.jobId, p.company, (p.positions || []).join("、"), p.batch, p.deadline, p.status, p.appliedAt, p.addedAt, p.note]);
    });
    var csv = rows.map(function (r) { return r.map(cell).join(","); }).join("\n");
    var blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "投递进展表.csv";
    a.click();
    URL.revokeObjectURL(a.href);
    toast("已导出CSV（Excel/WPS可直接打开）", true);
  };

  render();
})();
