"use strict";
/* 答辩追问舱 · 证据版
 * 纯静态单页应用：BYOK（用户自带 API Key，只存 localStorage），
 * 无 Key 时可用内置脚本的演示模式。
 */

var TOTAL_ROUNDS = 6;
var SETTINGS_KEY = "defense-cabin-settings";

var PROVIDERS = {
  deepseek: { baseUrl: "https://api.deepseek.com/v1", model: "deepseek-chat" },
  qwen: { baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1", model: "qwen-plus" },
  tokenhub: { baseUrl: "https://tokenhub.tencentmaas.com/v1", model: "deepseek-v4.1-flash-1214" },
  openai: { baseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini" },
  custom: { baseUrl: "", model: "" }
};

var JUDGES = {
  tech: {
    name: "技术评委",
    persona: "你是一位技术评委，盯指标、基线、数据集、实现细节和可复现性。对没有出处的数字零容忍。"
  },
  contest: {
    name: "竞赛评委",
    persona: "你是一位竞赛评委，盯创新性、与已有方案的区别、落地证据和团队分工。最烦把意向说成成果。"
  },
  product: {
    name: "产品评委",
    persona: "你是一位产品评委，盯真实用户、获客路径、成本结构和付费意愿。最烦只算收入不算成本。"
  }
};

/* ---------- 预置示例（埋了雷的材料 + 脚本评委） ---------- */

var DEMO_MATERIAL =
  "项目名称：智排——大学生智能排课助手。本项目面向全国大学生，解决选课冲突与课表规划难题。" +
  "系统采用先进的 AI 算法，排课准确率提升 30%，响应速度行业领先。" +
  "我们已与多所高校达成合作意向，预计上线第一年覆盖 10 万用户。" +
  "产品完全免费，后续通过增值服务实现盈利。" +
  "团队由 5 名计算机专业学生组成，技术实力雄厚，项目已完成核心功能开发，具备快速上线条件。";

var DEMO_SCRIPT = [
  {
    question: "你说准确率提升 30%——和谁比的？基线是什么，数据集多大，怎么测的？",
    quote: "排课准确率提升 30%",
    category: "证据缺失",
    verdict: "回避了",
    verdictReason: "没有给出基线和测试方法，只重复了“效果很好”。没有基线的提升百分比，评委无法判断。"
  },
  {
    question: "第一年 10 万用户——这个数字从哪来？获客渠道是什么，每获一个用户花多少钱？",
    quote: "预计上线第一年覆盖 10 万用户",
    category: "证据缺失",
    verdict: "回避了",
    verdictReason: "没有渠道和成本测算，10 万仍然是一个愿望数字，不是计划。"
  },
  {
    question: "“多所高校”具体是几所？有书面意向、邮件还是只是聊过？对方对接人是谁？",
    quote: "已与多所高校达成合作意向",
    category: "可行性未证",
    verdict: "答上了",
    verdictReason: "给出了可核查的对接信息。注意：意向不等于合作，申报材料里要把口径写准。"
  },
  {
    question: "完全免费，又靠增值服务盈利——增值服务具体卖什么？谁付费？服务器和模型调用的成本谁出？",
    quote: "产品完全免费，后续通过增值服务实现盈利",
    category: "逻辑跳跃",
    verdict: "自相矛盾",
    verdictReason: "前面说完全免费，后面又说靠增值盈利，但没说清免费边界和付费点，两句话互相打架。"
  },
  {
    question: "“行业领先”是和哪几个竞品比的？响应时间多少毫秒，什么环境下测的？",
    quote: "响应速度行业领先",
    category: "证据缺失",
    verdict: "回避了",
    verdictReason: "没有竞品名单和实测数据，“领先”只是形容词。"
  },
  {
    question: "核心功能完成了——能现场演示吗？还剩什么没做，上线前最大的风险是什么？",
    quote: "项目已完成核心功能开发，具备快速上线条件",
    category: "可行性未证",
    verdict: "答上了",
    verdictReason: "能说清已完成与未完成的部分，并承认了风险，这比“具备上线条件”可信。"
  }
];

var DEMO_REPORT = {
  score: 46,
  scoreNote: "材料口号多、证据少：三个关键数字都没有出处。这是演示报告，真实评分由你配置的模型生成。",
  summary: "项目方向真实，但申报材料把意向写成了成果、把愿望写成了计划。补齐基线、获客测算和合作证据后，可信度会明显上升。",
  groups: {
    "证据缺失": [
      { issue: "准确率提升 30% 没有基线、数据集和测试方法", evidence: "排课准确率提升 30%", fix: "补一句：与 XX 方案相比，在 N 条真实课表数据上，冲突率从 A 降到 B。" },
      { issue: "10 万用户没有来源和获客成本测算", evidence: "预计上线第一年覆盖 10 万用户", fix: "按渠道拆：每校试点人数 × 推广方式 × 单用户成本，给出保守/乐观两档。" },
      { issue: "“行业领先”没有竞品和实测数据", evidence: "响应速度行业领先", fix: "删掉形容词，换成实测数字：平均响应 X 毫秒（测试环境、样本量）。" }
    ],
    "逻辑跳跃": [
      { issue: "完全免费与增值盈利之间没有付费点设计", evidence: "产品完全免费，后续通过增值服务实现盈利", fix: "写清免费边界、付费功能、目标付费人群，并估算服务器与模型调用成本。" }
    ],
    "可行性未证": [
      { issue: "合作意向的证据等级不清", evidence: "已与多所高校达成合作意向", fix: "注明几所、什么形式的意向（邮件/协议/口头），没有书面的就写“正在对接”。" },
      { issue: "“具备快速上线条件”缺未完成清单和风险", evidence: "项目已完成核心功能开发，具备快速上线条件", fix: "列已完成/未完成/最大风险三栏，评委更信敢写风险的团队。" }
    ]
  }
};

/* ---------- 纯函数（可单测） ---------- */

// 证据锚定硬校验：引用必须逐字出现在材料中（忽略空白差异）
function verifyQuote(material, quote) {
  if (!material || !quote) return false;
  var norm = function (s) { return String(s).replace(/\s+/g, ""); };
  return norm(material).indexOf(norm(quote)) !== -1;
}

// 防御式解析模型返回的 JSON：容忍代码围栏、前后废话
function parseModelJSON(text) {
  if (!text) return null;
  var cleaned = String(text).replace(/```(?:json)?/gi, "").trim();
  try { return JSON.parse(cleaned); } catch (e) { /* 继续尝试截取 */ }
  var start = cleaned.indexOf("{");
  var end = cleaned.lastIndexOf("}");
  if (start !== -1 && end > start) {
    try { return JSON.parse(cleaned.slice(start, end + 1)); } catch (e2) { return null; }
  }
  return null;
}

function verdictClass(verdict) {
  if (verdict === "答上了") return "verdict-ok";
  if (verdict === "自相矛盾") return "verdict-contra";
  return "verdict-evade";
}

/* ---------- 状态 ---------- */

var state = {
  mode: "live", // live | demo
  judge: "tech",
  material: "",
  round: 0, // 已提问轮数
  history: [], // {question, quote, category, answer, verdict, verdictReason}
  pending: null, // 当前待回答的问题 {question, quote, category}
  busy: false,
  report: null
};

function $(id) { return document.getElementById(id); }

function loadSettings() {
  try {
    var raw = localStorage.getItem(SETTINGS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (e) { return {}; }
}
function saveSettings(s) {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch (e) { /* 忽略 */ }
}

var toastTimer = null;
function toast(msg) {
  var el = $("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { el.classList.add("hidden"); }, 4200);
}

function showScreen(name) {
  ["input", "chat", "report"].forEach(function (n) {
    $("screen-" + n).classList.toggle("hidden", n !== name);
  });
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function setBusy(busy, text) {
  state.busy = busy;
  $("chat-loading").classList.toggle("hidden", !busy);
  if (text) $("loading-text").textContent = text;
  $("btn-submit-answer").disabled = busy;
  $("answer").disabled = busy;
}

function updateProgress() {
  $("round-indicator").textContent =
    "第 " + Math.min(state.round, TOTAL_ROUNDS) + " / " + TOTAL_ROUNDS + " 轮";
  $("progress-bar").style.width = (state.round / TOTAL_ROUNDS * 100) + "%";
}

function escapeHtml(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function appendJudgeQuestion(q) {
  var verified = verifyQuote(state.material, q.quote);
  var div = document.createElement("div");
  div.className = "msg msg-judge";
  var html = '<div class="who">' + escapeHtml(JUDGES[state.judge].name) +
    " · 第 " + state.round + " 问" + (q.category ? " · " + escapeHtml(q.category) : "") + "</div>" +
    "<p>" + escapeHtml(q.question) + "</p>";
  if (q.quote) {
    html += '<blockquote class="quote' + (verified ? "" : " quote-unverified") + '">' +
      '<span class="quote-label">锚定原句</span>「' + escapeHtml(q.quote) + "」" +
      (verified ? "" : '<span class="quote-flag">⚠ 引用未在原文中找到，模型可能编造了出处，请谨慎对待这一问。</span>') +
      "</blockquote>";
  }
  div.innerHTML = html;
  $("chat-log").appendChild(div);
  div.scrollIntoView({ behavior: "smooth", block: "end" });
}

function appendUserAnswer(text) {
  var div = document.createElement("div");
  div.className = "msg msg-user";
  div.innerHTML = '<div class="who">你</div><p>' + escapeHtml(text) + "</p>";
  $("chat-log").appendChild(div);
  div.scrollIntoView({ behavior: "smooth", block: "end" });
}

function appendVerdict(verdict, reason) {
  if (!verdict) return;
  var div = document.createElement("div");
  div.className = "verdict " + verdictClass(verdict);
  div.innerHTML = "<b>" + escapeHtml(verdict) + "</b>" + escapeHtml(reason || "");
  $("chat-log").appendChild(div);
  div.scrollIntoView({ behavior: "smooth", block: "end" });
}

/* ---------- 模型调用 ---------- */

function callModel(messages) {
  var s = loadSettings();
  if (!s.baseUrl || !s.apiKey || !s.model) {
    return Promise.reject(new Error("还没配置模型：点右上角「模型设置」填接口地址、Key 和模型名，或先用演示模式。"));
  }
  var url = s.baseUrl.replace(/\/+$/, "") + "/chat/completions";
  return fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": "Bearer " + s.apiKey
    },
    body: JSON.stringify({
      model: s.model,
      messages: messages,
      temperature: 0.4,
      response_format: { type: "json_object" }
    })
  }).then(function (resp) {
    if (!resp.ok) {
      return resp.text().then(function (t) {
        throw new Error("接口返回 " + resp.status + "：" + t.slice(0, 200));
      });
    }
    return resp.json();
  }).then(function (data) {
    var content = data && data.choices && data.choices[0] &&
      data.choices[0].message && data.choices[0].message.content;
    if (!content) throw new Error("模型返回为空，请重试。");
    return content;
  }).catch(function (err) {
    if (err instanceof TypeError) {
      throw new Error("请求发不出去（网络或跨域 CORS 被拦）。请检查接口地址，或换一个支持浏览器直连的服务商。");
    }
    throw err;
  });
}

function judgeSystemPrompt() {
  return JUDGES[state.judge].persona +
    "\n你正在对一份大学生项目材料做答辩追问，共 " + TOTAL_ROUNDS + " 轮。" +
    "\n铁律：" +
    "\n1. 每个问题必须锚定材料中的一句原话，quote 字段逐字复制原文片段，不得改写、不得编造。" +
    "\n2. 问题要具体：盯没有出处的数字、把意向说成成果、只算收入不算成本、形容词代替数据。" +
    "\n3. 若上一轮回答回避了问题，换角度继续追同一漏洞；若与材料或前文矛盾，把矛盾点挑明再问。" +
    "\n4. 不要夸奖，不要给修改建议（那是最后报告的事），只追问。" +
    "\n只输出 JSON，格式：" +
    '{"verdict":"答上了|回避了|自相矛盾|null","verdict_reason":"一句话判定理由，首轮填 null",' +
    '"question":"下一个问题","quote":"锚定的材料原句","category":"证据缺失|逻辑跳跃|可行性未证"}';
}

function historyForPrompt() {
  return state.history.map(function (h, i) {
    return "第" + (i + 1) + "问：" + h.question + "\n锚定原句：「" + (h.quote || "") +
      "」\n选手回答：" + (h.answer || "（未答）") +
      (h.verdict ? "\n判定：" + h.verdict + "（" + (h.verdictReason || "") + "）" : "");
  }).join("\n\n");
}

function askLive(firstRound) {
  var userMsg = "项目材料如下：\n\"\"\"\n" + state.material + "\n\"\"\"\n";
  if (firstRound) {
    userMsg += "\n这是第 1 轮，verdict 和 verdict_reason 填 null，直接给出第一个问题。";
  } else {
    userMsg += "\n已进行的问答：\n" + historyForPrompt() +
      "\n\n请先判定选手上一轮回答（答上了/回避了/自相矛盾），再给出第 " +
      (state.round + 1) + " 个问题。不要重复已经问透的漏洞，除非选手一直在回避。";
  }
  return callModel([
    { role: "system", content: judgeSystemPrompt() },
    { role: "user", content: userMsg }
  ]).then(function (content) {
    var parsed = parseModelJSON(content);
    if (!parsed || !parsed.question) {
      // JSON 解析失败时降级：把原文当问题展示，不假装结构化成功
      return { verdict: null, verdictReason: "", question: content.trim().slice(0, 500), quote: "", category: "" };
    }
    return {
      verdict: parsed.verdict && parsed.verdict !== "null" ? parsed.verdict : null,
      verdictReason: parsed.verdict_reason || "",
      question: parsed.question,
      quote: parsed.quote || "",
      category: parsed.category || ""
    };
  });
}

function reportLive() {
  var sys = "你是一位答辩评审总结者。基于项目材料和整场问答，生成漏洞地图。" +
    "\n只输出 JSON，格式：" +
    '{"score":0到100的整数,"score_note":"一句话说明分数依据",' +
    '"summary":"两三句总评",' +
    '"groups":{"证据缺失":[{"issue":"问题","evidence":"材料原句或问答证据","fix":"具体改法"}],' +
    '"逻辑跳跃":[...],"可行性未证":[...]}}' +
    "\n每个分组 0-4 条，没有就给空数组。evidence 尽量引用材料原句。改法要具体到能直接动手，不要空话。";
  var userMsg = "项目材料：\n\"\"\"\n" + state.material + "\n\"\"\"\n\n整场问答：\n" + historyForPrompt();
  return callModel([
    { role: "system", content: sys },
    { role: "user", content: userMsg }
  ]).then(function (content) {
    var parsed = parseModelJSON(content);
    if (!parsed || !parsed.groups) {
      throw new Error("报告生成失败：模型返回格式异常，可点重试。");
    }
    return parsed;
  });
}

/* ---------- 流程 ---------- */

function startSession(mode) {
  state.mode = mode;
  state.round = 0;
  state.history = [];
  state.pending = null;
  state.report = null;
  $("chat-log").innerHTML = "";
  $("answer").value = "";
  $("demo-badge").classList.toggle("hidden", mode !== "demo");
  $("chat-title").textContent = JUDGES[state.judge].name + "追问中";
  showScreen("chat");
  nextQuestion(true);
}

function nextQuestion(firstRound) {
  $("btn-retry").classList.add("hidden");
  if (state.mode === "demo") {
    var step = DEMO_SCRIPT[state.round];
    state.round += 1;
    state.pending = { question: step.question, quote: step.quote, category: step.category };
    updateProgress();
    appendJudgeQuestion(state.pending);
    $("answer").focus();
    return;
  }
  setBusy(true, firstRound ? "评委正在看你的材料……" : "评委在判定你的回答，并准备下一问……");
  askLive(firstRound).then(function (res) {
    setBusy(false);
    if (!firstRound && state.history.length) {
      var last = state.history[state.history.length - 1];
      last.verdict = res.verdict;
      last.verdictReason = res.verdictReason;
      appendVerdict(res.verdict, res.verdictReason);
    }
    state.round += 1;
    state.pending = { question: res.question, quote: res.quote, category: res.category };
    updateProgress();
    appendJudgeQuestion(state.pending);
    $("answer").focus();
  }).catch(function (err) {
    setBusy(false);
    toast(err.message || "请求失败，请重试。");
    $("btn-retry").classList.remove("hidden");
    state.retryAction = function () { nextQuestion(firstRound); };
  });
}

function submitAnswer() {
  if (state.busy || !state.pending) return;
  var text = $("answer").value.trim();
  if (!text) { toast("先写点回答，回避也得亲口回避。"); return; }
  appendUserAnswer(text);
  $("answer").value = "";
  var record = {
    question: state.pending.question,
    quote: state.pending.quote,
    category: state.pending.category,
    answer: text,
    verdict: null,
    verdictReason: ""
  };
  state.history.push(record);
  state.pending = null;

  if (state.mode === "demo") {
    var step = DEMO_SCRIPT[state.round - 1];
    record.verdict = step.verdict;
    record.verdictReason = step.verdictReason;
    setBusy(true, "评委在判定……");
    setTimeout(function () {
      setBusy(false);
      appendVerdict(step.verdict, step.verdictReason);
      if (state.round >= TOTAL_ROUNDS) finishReport();
      else nextQuestion(false);
    }, 500);
    return;
  }

  if (state.round >= TOTAL_ROUNDS) {
    // 最后一轮：先判定再出报告，合并到报告请求前单独判定
    setBusy(true, "评委在做最后判定……");
    judgeLastAnswer().then(function () { finishReport(); })
      .catch(function (err) {
        setBusy(false);
        toast(err.message || "判定失败，可重试。");
        $("btn-retry").classList.remove("hidden");
        state.retryAction = function () {
          setBusy(true, "评委在做最后判定……");
          judgeLastAnswer().then(finishReport).catch(function (e) {
            setBusy(false); toast(e.message || "判定失败。");
          });
        };
      });
  } else {
    nextQuestion(false);
  }
}

function judgeLastAnswer() {
  var sys = JUDGES[state.judge].persona +
    "\n只判定选手最后一轮回答，只输出 JSON：" +
    '{"verdict":"答上了|回避了|自相矛盾","verdict_reason":"一句话理由"}';
  var userMsg = "项目材料：\n\"\"\"\n" + state.material + "\n\"\"\"\n\n整场问答：\n" + historyForPrompt();
  return callModel([
    { role: "system", content: sys },
    { role: "user", content: userMsg }
  ]).then(function (content) {
    var parsed = parseModelJSON(content);
    var last = state.history[state.history.length - 1];
    if (parsed && parsed.verdict) {
      last.verdict = parsed.verdict;
      last.verdictReason = parsed.verdict_reason || "";
      appendVerdict(last.verdict, last.verdictReason);
    }
    setBusy(false);
  });
}

function finishReport() {
  if (state.mode === "demo") {
    state.report = DEMO_REPORT;
    renderReport();
    showScreen("report");
    return;
  }
  setBusy(true, "正在生成漏洞地图……");
  reportLive().then(function (report) {
    setBusy(false);
    state.report = report;
    renderReport();
    showScreen("report");
  }).catch(function (err) {
    setBusy(false);
    toast(err.message || "报告生成失败。");
    $("btn-retry").classList.remove("hidden");
    state.retryAction = finishReport;
  });
}

function renderReport() {
  var r = state.report;
  $("report-demo-badge").classList.toggle("hidden", state.mode !== "demo");
  var html = "";
  if (typeof r.score === "number") {
    html += '<div class="score-box"><span class="score-num">' + Math.round(r.score) +
      '</span><span class="score-note">/ 100（参考分）<br>' + escapeHtml(r.scoreNote || r.score_note || "") + "</span></div>";
  }
  if (r.summary) html += "<p>" + escapeHtml(r.summary) + "</p>";
  ["证据缺失", "逻辑跳跃", "可行性未证"].forEach(function (g) {
    var items = (r.groups && r.groups[g]) || [];
    html += '<div class="report-group"><h3>' + g + "（" + items.length + "）</h3>";
    if (!items.length) {
      html += '<p class="report-empty">本轮未发现明显问题。</p>';
    } else {
      items.forEach(function (it) {
        html += '<div class="report-item"><p><b>' + escapeHtml(it.issue || "") + "</b></p>" +
          (it.evidence ? '<p class="evidence">证据：「' + escapeHtml(it.evidence) + "」</p>" : "") +
          (it.fix ? '<p class="fix">' + escapeHtml(it.fix) + "</p>" : "") + "</div>";
      });
    }
    html += "</div>";
  });
  $("report-body").innerHTML = html;
}

function reportToMarkdown() {
  var r = state.report || {};
  var lines = ["# 答辩追问舱 · 漏洞地图", ""];
  lines.push("- 评委风格：" + JUDGES[state.judge].name);
  lines.push("- 模式：" + (state.mode === "demo" ? "演示模式（脚本评委）" : "真实模型"));
  if (typeof r.score === "number") lines.push("- 参考分：" + Math.round(r.score) + " / 100（仅供参考）");
  lines.push("", "## 总评", "", r.summary || "（无）", "");
  ["证据缺失", "逻辑跳跃", "可行性未证"].forEach(function (g) {
    var items = (r.groups && r.groups[g]) || [];
    lines.push("## " + g, "");
    if (!items.length) lines.push("本轮未发现明显问题。", "");
    items.forEach(function (it, i) {
      lines.push((i + 1) + ". **" + (it.issue || "") + "**");
      if (it.evidence) lines.push("   - 证据：「" + it.evidence + "」");
      if (it.fix) lines.push("   - 改法：" + it.fix);
    });
    lines.push("");
  });
  lines.push("## 追问记录", "");
  state.history.forEach(function (h, i) {
    lines.push("### 第 " + (i + 1) + " 问" + (h.category ? "（" + h.category + "）" : ""));
    lines.push("", h.question, "");
    if (h.quote) lines.push("> 锚定原句：「" + h.quote + "」", "");
    lines.push("**你的回答：**" + (h.answer || "（未答）"), "");
    if (h.verdict) lines.push("**判定：" + h.verdict + "** " + (h.verdictReason || ""), "");
  });
  lines.push("---", "评分仅供参考，不能替代真评委和导师的判断。");
  return lines.join("\n");
}

/* ---------- 初始化 ---------- */

function init() {
  var s = loadSettings();
  $("set-baseurl").value = s.baseUrl || "";
  $("set-apikey").value = s.apiKey || "";
  $("set-model").value = s.model || "";
  updateModeNote();

  $("btn-settings").addEventListener("click", function () {
    $("settings-panel").classList.toggle("hidden");
  });

  $("provider-row").addEventListener("click", function (e) {
    var btn = e.target.closest("[data-provider]");
    if (!btn) return;
    var p = PROVIDERS[btn.dataset.provider];
    if (p.baseUrl) $("set-baseurl").value = p.baseUrl;
    if (p.model) $("set-model").value = p.model;
    Array.prototype.forEach.call($("provider-row").children, function (c) {
      c.classList.toggle("chip-active", c === btn);
    });
  });

  $("btn-save-settings").addEventListener("click", function () {
    saveSettings({
      baseUrl: $("set-baseurl").value.trim(),
      apiKey: $("set-apikey").value.trim(),
      model: $("set-model").value.trim()
    });
    $("settings-status").textContent = "已保存到本机浏览器。";
    updateModeNote();
    toast("设置已保存。");
  });

  $("btn-clear-settings").addEventListener("click", function () {
    saveSettings({});
    $("set-apikey").value = "";
    $("settings-status").textContent = "Key 已清除。";
    updateModeNote();
  });

  $("judge-row").addEventListener("click", function (e) {
    var btn = e.target.closest("[data-judge]");
    if (!btn) return;
    state.judge = btn.dataset.judge;
    Array.prototype.forEach.call($("judge-row").children, function (c) {
      c.classList.toggle("chip-active", c === btn);
    });
  });

  $("btn-load-example").addEventListener("click", function () {
    $("material").value = DEMO_MATERIAL;
    toast("已填入埋雷示例材料，改成你自己的，或直接开追问。");
  });

  $("btn-start").addEventListener("click", function () {
    var material = $("material").value.trim();
    if (material.length < 30) { toast("材料太短，至少粘贴 30 字，评委才有原句可盯。"); return; }
    var cfg = loadSettings();
    if (!cfg.baseUrl || !cfg.apiKey || !cfg.model) {
      toast("还没配置模型。先点右上角填 Key，或用演示模式。");
      $("settings-panel").classList.remove("hidden");
      return;
    }
    state.material = material;
    startSession("live");
  });

  $("btn-demo").addEventListener("click", function () {
    state.material = DEMO_MATERIAL;
    $("material").value = DEMO_MATERIAL;
    startSession("demo");
  });

  $("btn-submit-answer").addEventListener("click", submitAnswer);
  $("answer").addEventListener("keydown", function (e) {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") submitAnswer();
  });

  $("btn-retry").addEventListener("click", function () {
    if (state.retryAction) state.retryAction();
  });

  $("btn-quit").addEventListener("click", function () {
    if (state.busy) return;
    showScreen("input");
  });

  $("btn-restart").addEventListener("click", function () { showScreen("input"); });

  $("btn-export-md").addEventListener("click", function () {
    var blob = new Blob([reportToMarkdown()], { type: "text/markdown;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "漏洞地图.md";
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  });

  $("btn-copy-md").addEventListener("click", function () {
    var md = reportToMarkdown();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(md).then(
        function () { toast("报告已复制。"); },
        function () { toast("复制失败，请用下载按钮。"); }
      );
    } else {
      toast("当前浏览器不支持一键复制，请用下载按钮。");
    }
  });
}

function updateModeNote() {
  var s = loadSettings();
  $("mode-note").textContent = (s.baseUrl && s.apiKey && s.model)
    ? "已配置模型：" + s.model + "（Key 只存在本机浏览器）"
    : "尚未配置模型：可以先玩演示模式，或点右上角「模型设置」填你自己的 Key。";
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", init);
}

/* 供 Node 单测导出（浏览器中无副作用） */
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    verifyQuote: verifyQuote,
    parseModelJSON: parseModelJSON,
    DEMO_MATERIAL: DEMO_MATERIAL,
    DEMO_SCRIPT: DEMO_SCRIPT,
    DEMO_REPORT: DEMO_REPORT,
    TOTAL_ROUNDS: TOTAL_ROUNDS
  };
}
