/* =========================================================
 * assistant.js — AI 网申助手模块
 * 本地模板引擎：拼装网申开放问题回答 + 简历优化建议
 * （不联网、不调用在线大模型，输出为可编辑初稿）
 * ========================================================= */

renderNav("assistant");

(function () {
  function getResumes() { return LS.get(K.resumes, []); }
  function defaultId() { return LS.get(K.defaultResume, ""); }

  /* ---------- Tab 切换 ---------- */
  $all(".tab-btn").forEach(function (b) {
    b.onclick = function () {
      $all(".tab-btn").forEach(function (x) { x.classList.remove("on"); });
      b.classList.add("on");
      var t = b.getAttribute("data-tab");
      $("#tabQa").hidden = t !== "qa";
      $("#tabResume").hidden = t !== "resume";
    };
  });

  /* ---------- 简历下拉 ---------- */
  function fillResumeSelect(sel) {
    var list = getResumes();
    var def = defaultId();
    sel.innerHTML = list.length
      ? list.map(function (r) {
          return '<option value="' + r.id + '"' + (r.id === def ? " selected" : "") + ">" + esc(r.title) + "</option>";
        }).join("")
      : '<option value="">（还没有简历，去「简历管理」创建）</option>';
  }
  fillResumeSelect($("#qaResume"));
  fillResumeSelect($("#rsResume"));
  window.addEventListener("storage", function () { fillResumeSelect($("#qaResume")); fillResumeSelect($("#rsResume")); });

  function getResume(id) { return getResumes().find(function (r) { return r.id === id; }) || null; }

  $("#qaType").onchange = function () {
    $("#customQBox").hidden = this.value !== "custom";
  };

  /* ---------- 简历素材提取 ---------- */
  function material(r) {
    if (!r) {
      return {
        name: "【你的姓名】", school: "【学校】", major: "【专业】", degree: "本科",
        eduLine: "教育背景待补充（请先在简历管理中填写）",
        workLines: [], projLines: [], skills: "", summary: "", hasResume: false
      };
    }
    var topEdu = (r.edu && r.edu[0]) || {};
    return {
      name: r.basic.name || "【你的姓名】",
      school: topEdu.school || "【学校】",
      major: topEdu.major || "【专业】",
      degree: topEdu.degree || "本科",
      eduLine: r.edu.length
        ? r.edu.map(function (e) { return e.school + "·" + e.major + "·" + e.degree + "（" + e.time + "）"; }).join("；")
        : "教育背景待补充",
      workLines: (r.work || []).map(function (w) {
        return (w.a || "某公司") + "·" + (w.b || "实习生") + "（" + (w.time || "") + "）" + (w.desc ? "：" + w.desc.replace(/\n+/g, "；") : "");
      }),
      projLines: (r.proj || []).map(function (p) {
        return (p.a || "某项目") + "·" + (p.b || "成员") + "（" + (p.time || "") + "）" + (p.desc ? "：" + p.desc.replace(/\n+/g, "；") : "");
      }),
      skills: r.skills || "", summary: r.summary || "", hasResume: true
    };
  }

  /* ---------- 回答生成（模板） ---------- */
  var extraVerbs = ["负责", "主导", "搭建", "优化", "推动", "完成", "分析", "设计"];

  function genIntro(m, co, pos) {
    return "面试官您好，我是" + m.name + "，来自" + m.school + m.major + "专业的" + m.degree + "应届生。\n\n" +
      "在校期间，我系统学习了" + (m.major || "专业核心课程") + "方向的课程，" +
      (m.workLines.length ? "并在" + m.workLines[0].split("（")[0] + "有过实习经历，" : "") +
      "积累了与" + pos + "岗位相关的实践基础。\n\n" +
      (m.workLines.length ? "在实习中，我" + m.workLines[0].substring(m.workLines[0].indexOf("）") + 1).replace(/^：/, "") + "\n\n" : "") +
      "我关注到" + co + "在行业内的业务发展，因此应聘" + pos + "岗位，希望能在实际业务中持续学习、快速成长，用扎实的执行力和学习能力为团队创造价值。";
  }
  function genWhy(m, co, pos) {
    return "我选择" + co + "的" + pos + "岗位，主要基于三点考虑：\n\n" +
      "第一，平台与业务吸引我。" + co + "在本行业内具有领先的业务规模和成熟的人才培养体系，能为应届生提供完整的成长通道，这与我希望「在真实业务中打磨专业能力」的目标高度契合。\n\n" +
      "第二，能力与岗位匹配。我是" + m.school + m.major + "专业" + m.degree + "应届生" +
      (m.workLines.length ? "，曾在" + m.workLines[0].split("（")[0] + "实习" : "") +
      (m.skills ? "，掌握" + m.skills.split(/[,，、;；\n]/).filter(Boolean).slice(0, 3).join("、") + "等技能" : "") +
      "，这些储备能支撑我较快上手" + pos + "的工作内容。\n\n" +
      "第三，长期发展一致。我希望在" + pos + "方向上深耕，" + co + "的业务版图与培养机制，能让我在3-5年内从执行者成长为能独当一面的专业人才，因此我认真地选择并投递了这个岗位。";
  }
  function genPlan(m, co, pos) {
    return "关于职业规划，我给自己设定了三个阶段：\n\n" +
      "第一阶段（入职1年内）：快速上手。全面熟悉" + co + "的业务流程与团队协作方式，把" + pos + "岗位的基础工作做扎实，争取尽早独立负责模块。\n\n" +
      "第二阶段（1-3年）：成为业务骨干。在专业方向上形成自己的方法论，主动承担跨部门项目，锻炼项目推动能力。\n\n" +
      "第三阶段（3-5年）：走向专业纵深或带小团队。根据公司发展需要与个人积累，选择专业专家路线或管理路线，为团队创造更大的价值。\n\n" +
      "总体而言，我希望在" + co + "长期发展，与公司共同成长。";
  }
  function genStrength(m, co, pos) {
    return "我的优势主要有三点：\n\n" +
      "1. 学习能力强：" + (m.workLines.length || m.projLines.length ? "在校期间我通过实习和项目快速掌握了岗位所需技能，" : "") + "面对新领域能够快速建立认知框架。\n\n" +
      "2. 执行力扎实：" + (m.workLines.length ? "在" + m.workLines[0].split("（")[0] + "的实习中，我按期高质量完成了交付任务；" : "无论课业任务还是团队工作，我习惯拆解目标、按时交付；") + "\n\n" +
      "3. 沟通协作好：" + (m.projLines.length ? "在" + m.projLines[0].split("（")[0] + "项目中承担了较多协调沟通工作。" : "多次担任课程项目/学生工作中的协调角色。") + "\n\n" +
      "我的不足是：行业实战经验还不算丰富，对部分业务细节的理解需要在实际工作中补齐。对此我已有清晰认知，计划通过入职后主动请教、复盘和快速试错来补足，把「应届生视角新」的特点转化为提出新想法的优势。";
  }
  function genTeam(m, co, pos) {
    var story = m.projLines.length ? m.projLines[0] : (m.workLines.length ? m.workLines[0] : "");
    return "【情境S】在校期间" + (m.projLines.length ? "我参与了" + m.projLines[0].split("（")[0] + "项目" : "我参与了一项课程团队项目") + "，团队成员背景不同、目标需要迅速对齐。\n\n" +
      "【任务T】我承担" + (story ? story.split("·")[1] || "成员" : "成员") + "的角色，需要在规定时间内与队友共同完成交付。\n\n" +
      "【行动A】一开始团队出现分工不清、进度不一致的问题。我主动牵头梳理了任务清单，按成员擅长领域重新划分模块，并建立了每两天同步一次进度的机制；遇到争议时，我倾向于先用数据和小范围验证达成共识，而不是陷入观点争论。\n\n" +
      "【结果R】项目按期完成并获得了较高评价（建议补充：如获奖／获得导师好评／量化成果）。\n\n" +
      "这段经历让我体会到：好的协作=清晰的目标拆解+顺畅的信息同步+对事不对人的讨论方式，这也是我在" + co + pos + "岗位团队协作中会坚持的原则。";
  }
  function genStory(m, q) {
    return "（以下为 STAR 框架，请替换为你的真实经历）\n\n" +
      "【问题】" + (q || "请描述一次你克服困难的经历") + "\n\n" +
      "【情境S】" + (m.projLines.length ? "在" + m.projLines[0].split("（")[0] + "项目中，" : "在一次团队任务中，") + "我们遇到了……（描述背景与困难）\n\n" +
      "【任务T】作为" + (m.projLines.length ? (m.projLines[0].split("·")[1] || "成员") : "成员") + "，我需要……（明确你的目标与职责）\n\n" +
      "【行动A】我首先……，然后……，过程中还……（重点写你主动做了什么，尽量用量化数据，如「效率提升30%」）\n\n" +
      "【结果R】最终……（成果+收获+反思）";
  }

  $("#qaGen").onclick = function () {
    var co = $("#qaCompany").value.trim();
    var pos = $("#qaPosition").value.trim();
    if (!co || !pos) { toast("请先填写目标企业和目标岗位", false); return; }
    var type = $("#qaType").value;
    var customQ = $("#qaCustom").value.trim();
    if (type === "custom" && !customQ) { toast("请填写自定义问题", false); return; }
    var r = getResume($("#qaResume").value);
    var m = material(r);
    var extra = $("#qaExtra").value.trim();

    var out;
    try {
      if (type === "intro") out = genIntro(m, co, pos);
      else if (type === "why") out = genWhy(m, co, pos);
      else if (type === "plan") out = genPlan(m, co, pos);
      else if (type === "strength") out = genStrength(m, co, pos);
      else if (type === "team") out = genTeam(m, co, pos);
      else out = genStory(m, customQ);
    } catch (e) {
      out = "";
    }
    var head = "【" + co + " · " + pos + " · " + { intro: "自我介绍", why: "求职动机", plan: "职业规划", strength: "优势与不足", team: "团队合作", story: "经历挖掘", custom: customQ }[type] + "】\n\n";
    var tail = extra ? "\n\n---\n（已按补充要求预留，请检查是否满足：" + extra + "）" : "";
    $("#qaOut").value = head + out + tail;
    $("#qaOut").focus();
    toast(r ? "已结合你的简历生成初稿，记得替换占位内容" : "未找到简历，已生成通用框架（建议先去简历管理填写）", true);
  };
  $("#qaCopy").onclick = function () {
    var v = $("#qaOut").value;
    if (!v) { toast("先点「生成回答初稿」", false); return; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(v).then(function () { toast("已复制到剪贴板", true); });
    } else {
      $("#qaOut").select();
      document.execCommand("copy");
      toast("已复制到剪贴板", true);
    }
  };
  $("#qaClear").onclick = function () { $("#qaOut").value = ""; };

  /* ---------- 简历优化建议 ---------- */
  $("#rsGen").onclick = function () {
    var r = getResume($("#rsResume").value);
    var out = $("#rsOut");
    if (!r) {
      out.innerHTML = '<div class="empty-box"><div class="big">📄</div><h4>还没有可选的简历</h4><p>请先到「简历管理」新建或上传一份简历。</p></div>';
      return;
    }
    var warns = [], oks = [], tips = [];

    /* 完整性 */
    if (!r.basic.name) warns.push("基本信息缺少【姓名】");
    if (!r.basic.phone) warns.push("基本信息缺少【电话】");
    if (!r.basic.email) warns.push("基本信息缺少【邮箱】");
    if (!r.basic.intent) warns.push("缺少【求职意向】，HR 第一眼找不到投递方向");
    if (!r.edu.length) warns.push("缺少【教育背景】");
    if (!r.work.length && !r.proj.length) warns.push("实习与项目经历均为空，这是简历的核心部分");
    if (r.work.length) oks.push("已有 " + r.work.length + " 段实习经历");
    if (r.proj.length) oks.push("已有 " + r.proj.length + " 段项目经历");
    if (r.skills) oks.push("技能证书已填写");
    else tips.push("补充「技能与证书」：列出硬技能（语言/工具/证书），按岗位 JD 的关键词组织");

    /* 量化表达 */
    var allDesc = r.work.concat(r.proj).map(function (e) { return e.desc || ""; }).join("\n");
    var hasNum = /\d+(?:\.\d+)?\s*(%|％|万|k|人|次|天|小时|分)|\d{2,}/.test(allDesc);
    if (allDesc && !hasNum) tips.push("经历描述中缺少量化数据：建议把「提升了效率」改成「效率提升约30%」「服务用户2000+」这类可验证表达");
    else if (hasNum) oks.push("经历描述中有量化数据，继续保持");

    /* 动词 */
    var weakStarts = (allDesc.match(/^(我|负责干|做了|参与了)/gm) || []).length;
    if (weakStarts) tips.push("部分条目以「我/做了」开头，建议改为「主导 / 搭建 / 优化」等强动词开头");

    /* 篇幅 */
    var len = allDesc.replace(/\s/g, "").length;
    if (len > 900) tips.push("经历总篇幅偏长（约" + len + "字），校招简历建议控制在1页，可精简每段至3-4条要点");
    if (len && len < 100) tips.push("经历描述偏少（约" + len + "字），每段建议写3-4条「动词+做了什么+结果数据」");

    /* 自我评价 */
    if (!r.summary) tips.push("「自我评价」为空：写2-3句话，聚焦岗位最看重的特质，避免空话");
    else if (/努力|认真|吃苦/.test(r.summary) && !/\d|技能|项目/.test(r.summary)) tips.push("自我评价偏口号化，建议加入具体佐证（技能、成果、数据）");

    tips.push("投递不同岗位时，把与岗位 JD 关键词最匹配的经历放在最前面（岗位关键词可到首页岗位表「招聘岗位」列查看）");

    var html = "";
    if (warns.length) {
      html += '<h4 style="font-weight:900;color:#fb5607;margin:12px 0 10px;">❗ 需要补齐（' + warns.length + "）</h4><ul class='suggest-list'>" +
        warns.map(function (w) { return '<li class="warn">' + esc(w) + "</li>"; }).join("") + "</ul>";
    }
    if (oks.length) {
      html += '<h4 style="font-weight:900;color:#04795c;margin:16px 0 10px;">✅ 做得不错（' + oks.length + "）</h4><ul class='suggest-list'>" +
        oks.map(function (w) { return '<li class="ok">' + esc(w) + "</li>"; }).join("") + "</ul>";
    }
    html += '<h4 style="font-weight:900;color:#8338ec;margin:16px 0 10px;">💡 优化建议（' + tips.length + "）</h4><ul class='suggest-list'>" +
      tips.map(function (w) { return "<li>💡 " + esc(w) + "</li>"; }).join("") + "</ul>";
    if (!warns.length && !oks.length && !tips.length) html = '<div class="empty-box"><div class="big">🎉</div><h4>这份简历已经不错</h4><p>结构完整、有量化表达，可以投递了！</p></div>';
    out.innerHTML = html;
  };
})();
