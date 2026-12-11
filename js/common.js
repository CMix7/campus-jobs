/* =========================================================
 * common.js — 全站共享逻辑
 * 导航渲染 / 本地演示登录 / 投递进展存取 / 通用工具函数
 * 说明：本站为纯静态本地网站，所有个人数据（账号、简历、投递
 * 进展）均保存在浏览器 localStorage，不上传服务器。
 * ========================================================= */

/* ---------- 工具函数 ---------- */
function $(sel, root) { return (root || document).querySelector(sel); }
function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function todayStr() {
  var d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function nowDateTime() {
  var d = new Date();
  return todayStr() + " " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
}
/* YYYY-MM-DD -> MMDD */
function fmtMD(dateStr) {
  if (!dateStr) return "";
  var p = dateStr.split("-");
  return p.length === 3 ? (p[1] + p[2]) : dateStr;
}
function parseDate(s) { return new Date(s.replace(/-/g, "/")); }
function addDays(date, n) { var d = new Date(date); d.setDate(d.getDate() + n); return d; }

/* 数据基准日：全部岗位中的最新更新日期（统计口径以此为准） */
function getBaseDate() {
  var max = JOBS[0].updated;
  JOBS.forEach(function (j) { if (j.updated > max) max = j.updated; });
  return max;
}

/* 截止状态判断 */
function deadlineIsDate(j) { return /^\d{4}\/\d{2}\/\d{2}$/.test(j.deadline); }
function isExpired(j) { return deadlineIsDate(j) && parseDate(j.deadline.replace(/\//g, "-")) < parseDate(todayStr()); }
function deadlineSoon(j) {
  if (!deadlineIsDate(j)) return false;
  var ddl = parseDate(j.deadline.replace(/\//g, "-"));
  var today = parseDate(todayStr());
  return ddl >= today && (ddl - today) / 86400000 <= 14;
}

/* ---------- localStorage 封装 ---------- */
var LS = {
  get: function (k, def) {
    try { var v = localStorage.getItem(k); return v == null ? def : JSON.parse(v); }
    catch (e) { return def; }
  },
  set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
};
var K = {
  user: "xzh_user",
  progress: "xzh_progress",
  resumes: "xzh_resumes",
  defaultResume: "xzh_default_resume"
};

/* ---------- 登录（本地演示账号：注册保存在本机浏览器） ---------- */
function getUser() { return LS.get(K.user, null); }
function isLogged() { return !!getUser(); }
function setUser(u) { u ? LS.set(K.user, u) : LS.del(K.user); }

var toastTimer = null;
function toast(msg, ok) {
  var t = $("#globalToast");
  if (!t) {
    t = document.createElement("div");
    t.id = "globalToast";
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.className = "toast show" + (ok === false ? " toast-err" : "");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { t.className = "toast"; }, 2200);
}

/* ---------- 投递进展存取 ---------- */
function getProgress() { return LS.get(K.progress, []); }
function saveProgress(list) { LS.set(K.progress, list); }
function inProgress(jobId) { return getProgress().some(function (p) { return p.jobId === jobId; }); }
/* 将岗位加入个人投递清单；返回 'added' | 'exists' */
function addToProgress(job) {
  var list = getProgress();
  if (list.some(function (p) { return p.jobId === job.id; })) return "exists";
  list.push({
    jobId: job.id,
    company: job.company,
    positions: job.positions,
    batch: job.batch,
    deadline: job.deadline,
    apply: job.apply,
    status: "待投递",
    addedAt: nowDateTime(),
    appliedAt: "",
    note: ""
  });
  saveProgress(list);
  return "added";
}

/* ---------- 导航栏 ---------- */
function renderNav(active) {
  var user = getUser();
  var el = $("#siteNav");
  if (!el) return;
  el.innerHTML =
    '<div class="nav-inner">' +
      '<a class="nav-logo" href="index.html">🌈 <b>' + esc(SITE.name) + '</b></a>' +
      '<button class="nav-toggle" id="navToggle" aria-label="打开菜单">☰</button>' +
      '<nav class="nav-links" id="navLinks">' +
        '<a href="index.html"' + (active === "home" ? ' class="on"' : "") + '>岗位汇总表</a>' +
        '<a href="resume.html"' + (active === "resume" ? ' class="on"' : "") + '>简历管理</a>' +
        '<a href="assistant.html"' + (active === "assistant" ? ' class="on"' : "") + '>AI网申助手</a>' +
        '<a href="progress.html"' + (active === "progress" ? ' class="on"' : "") + '>我的投递进展</a>' +
      '</nav>' +
      '<div class="nav-user">' +
        (user
          ? '<span class="nav-hello">👋 ' + esc(user.name) + '</span><button class="btn btn-ghost btn-sm" id="btnLogout">退出</button>'
          : '<button class="btn btn-pink btn-sm" id="btnLogin">登录 / 注册</button>') +
      '</div>' +
    '</div>';
  var toggle = $("#navToggle");
  var links = $("#navLinks");
  if (toggle) toggle.onclick = function () { links.classList.toggle("open"); };
  var bl = $("#btnLogin");
  if (bl) bl.onclick = function () { openLoginModal(); };
  var bo = $("#btnLogout");
  if (bo) bo.onclick = function () {
    setUser(null);
    toast("已退出登录");
    location.reload();
  };
}

/* ---------- 登录弹窗 ---------- */
function openLoginModal() {
  closeLoginModal();
  var mask = document.createElement("div");
  mask.className = "modal-mask";
  mask.id = "loginMask";
  mask.innerHTML =
    '<div class="modal-card" role="dialog" aria-label="登录或注册">' +
      '<button class="modal-close" data-close>✕</button>' +
      '<div class="badge-emoji">🔑 登录账号</div>' +
      '<h3 class="modal-title">解锁隐藏薪资与部分投递链接</h3>' +
      '<p class="modal-tip">本站为纯静态演示网站，账号仅保存在你自己的浏览器（localStorage）中，不联网、不上传。<br>注册无需邮箱，设置一个用户名和密码（4位以上）即可。</p>' +
      '<label class="field"><span>用户名</span><input type="text" id="loginName" placeholder="给自己起个名字"></label>' +
      '<label class="field"><span>密码</span><input type="password" id="loginPass" placeholder="至少4位"></label>' +
      '<div class="modal-actions"><button class="btn btn-pink" id="doLogin">登录 / 注册</button></div>' +
    '</div>';
  document.body.appendChild(mask);
  mask.addEventListener("click", function (e) { if (e.target === mask || e.target.hasAttribute("data-close")) closeLoginModal(); });
  var name = $("#loginName", mask), pass = $("#loginPass", mask);
  function doIt() {
    var n = name.value.trim(), p = pass.value;
    if (!n) { toast("请输入用户名", false); return; }
    if (p.length < 4) { toast("密码至少4位", false); return; }
    setUser({ name: n, pass: p, regAt: nowDateTime() });
    closeLoginModal();
    toast("欢迎，" + n + "！", true);
    setTimeout(function () { location.reload(); }, 600);
  }
  $("#doLogin", mask).onclick = doIt;
  pass.addEventListener("keydown", function (e) { if (e.key === "Enter") doIt(); });
  name.focus();
}
function closeLoginModal() { var m = $("#loginMask"); if (m) m.remove(); }

/* 未登录时点击「登录后可见」占位 */
function requireLoginTip() {
  toast("登录后即可查看（右上角登录，本地演示账号）", false);
  if (!isLogged()) openLoginModal();
}

/* ---------- 页脚 ---------- */
function renderFooter() {
  var el = $("#siteFooter");
  if (!el) return;
  el.innerHTML =
    '<div class="container footer-inner">' +
      '<div class="footer-brand">🌈 <b>' + esc(SITE.name) + '</b></div>' +
      '<p class="footer-note">' + esc(SITE.desc) + '</p>' +
      '<p class="footer-note">⚠️ 免责声明：本站薪资为网络参考，岗位信息最终以企业官方公告为准；本站仅做信息聚合，不属于招聘方，不对企业招聘行为承担责任。</p>' +
      '<p class="footer-note">💡 当前为功能演示版本，岗位数据为示例数据（每' + SITE.updateCycleDays + '天更新机制已在数据文件中预留），正式数据与视觉样式后续接入。</p>' +
    '</div>';
}

/* ---------- 公共初始化 ---------- */
document.addEventListener("DOMContentLoaded", function () {
  renderFooter();
});
