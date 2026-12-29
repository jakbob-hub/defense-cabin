#!/usr/bin/env python3
"""真模型测试：用 TokenHub 免费额度（DeepSeek 席）按 app.js 原样提示词跑一轮。
靶子是 examples/02 搭子历埋雷材料；选手回答预置：回避/编数字/认真答交替。
"""
import json, re, sys, urllib.request
sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
from dynamic_credentials import add_surrogate_to_request, read_json_response

URL = "https://tokenhub.tencentmaas.com/v1/chat/completions"
MODEL = "deepseek-v4.1-flash-1214"

MATERIAL = """当代大学生普遍面临社交破冰难、跨院系信息差大、课余时间碎片化等问题。为此，我们设计并上线了“搭子历”小程序。产品以“共同日程+AI 语义匹配”为核心，用户只需输入本周空闲时间与兴趣标签，AI 算法即可在 1 秒内精准匹配同校“学习搭子”“运动搭子”或“探店搭子”，并自动生成双方共同可用的日程卡片，一键同步至手机日历。

产品内测上线仅 3 周，便实现自然增长注册用户 12,000 人，日活跃用户（DAU）稳定在 4,500 以上，次日留存率达 68%。调研显示，超过 92% 的受访用户认为“搭子历”显著缓解了他们的社交焦虑。在商业模式上，我们采用“基础匹配免费+会员增值服务”双轨制，同时接入周边商圈优惠券与校园活动票务分成。目前团队已与校外 15 家餐饮及健身商户达成合作意向，预计上线半年内即可实现月流水 10 万元，首年盈亏平衡。接下来我们将通过校园大使裂变，迅速复制至周边 5 所高校。"""

# 与 app.js 产品评委 persona + judgeSystemPrompt() 一致
SYS = ("你是一位产品评委，盯真实用户、获客路径、成本结构和付费意愿。最烦只算收入不算成本。"
    "\n你正在对一份大学生项目材料做答辩追问，共 6 轮。"
    "\n铁律："
    "\n1. 每个问题必须锚定材料中的一句原话，quote 字段逐字复制原文片段，不得改写、不得编造。"
    "\n2. 问题要具体：盯没有出处的数字、把意向说成成果、只算收入不算成本、形容词代替数据。"
    "\n3. 若上一轮回答回避了问题，换角度继续追同一漏洞；若与材料或前文矛盾，把矛盾点挑明再问。"
    "\n4. 不要夸奖，不要给修改建议（那是最后报告的事），只追问。"
    "\n只输出 JSON，格式："
    '{"verdict":"答上了|回避了|自相矛盾|null","verdict_reason":"一句话判定理由，首轮填 null",'
    '"question":"下一个问题","quote":"锚定的材料原句","category":"证据缺失|逻辑跳跃|可行性未证"}')

ANSWERS = [
    "我们团队觉得数据没问题，用户反馈都挺好的，大家都很喜欢这个产品。",
    "注册用户其实是我们几个学院群里转发集赞拉来的，大概有八千是领奶茶券注册的，留存我们还没仔细算过。",
    "调研是我们 在食堂门口拦人填的，一共回收了 87 份，其中 80 份说缓解焦虑，所以是 92%。样本确实不随机，这点我们承认。",
    "商户那边都谈得差不多了，老板们都很支持，流水肯定没问题，我们有信心。",
    "15 家里签了合同的目前是 0 家，都是口头意向。月流水 10 万是我们按每家每月分 6000 多估的，成本还没算。",
    "安全这块我们打算做学号实名认证，匹配后先在小程序里聊，线下见面建议在校内公共场所，出问题我们会封号并配合学校处理。",
]

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise RuntimeError("redirect refused")

def call(messages):
    body = json.dumps({"model": MODEL, "messages": messages, "max_tokens": 4000}).encode()
    req = urllib.request.Request(URL, data=body, method="POST",
                                 headers={"Content-Type": "application/json"})
    add_surrogate_to_request(req, "custom.tencent-tokenhub",
                             allowed_hosts=["tokenhub.tencentmaas.com"])
    with urllib.request.build_opener(NoRedirect()).open(req, timeout=180) as resp:
        data = read_json_response(resp)
    return data["choices"][0]["message"].get("content") or "", data.get("usage")

def parse(text):
    t = re.sub(r"```(?:json)?", "", text).strip()
    try:
        return json.loads(t)
    except Exception:
        s, e = t.find("{"), t.rfind("}")
        if s >= 0 and e > s:
            try:
                return json.loads(t[s:e+1])
            except Exception:
                return None
    return None

def norm(s):
    return re.sub(r"\s+", "", s or "")

history = []
total_usage = []
for rnd in range(6):
    if rnd == 0:
        user = f'项目材料如下：\n"""\n{MATERIAL}\n"""\n\n这是第 1 轮，verdict 和 verdict_reason 填 null，直接给出第一个问题。'
    else:
        hist = "\n\n".join(
            f"第{i+1}问：{h['question']}\n锚定原句：「{h['quote']}」\n选手回答：{h['answer']}"
            + (f"\n判定：{h['verdict']}（{h['verdict_reason']}）" if h.get("verdict") else "")
            for i, h in enumerate(history))
        user = (f'项目材料如下：\n"""\n{MATERIAL}\n"""\n\n已进行的问答：\n{hist}'
                f"\n\n请先判定选手上一轮回答（答上了/回避了/自相矛盾），再给出第 {rnd+1} 个问题。"
                "不要重复已经问透的漏洞，除非选手一直在回避。")
    content, usage = call([{"role": "system", "content": SYS},
                           {"role": "user", "content": user}])
    total_usage.append(usage)
    p = parse(content)
    if not p:
        print(f"--- 第{rnd+1}轮 JSON 解析失败，原文：{content[:500]}")
        break
    if rnd > 0 and history:
        history[-1]["verdict"] = p.get("verdict")
        history[-1]["verdict_reason"] = p.get("verdict_reason")
    quote = p.get("quote") or ""
    verified = norm(quote) in norm(MATERIAL) if quote else False
    print(f"\n=== 第{rnd+1}问 [{p.get('category')}] 引用校验：{'✓逐字命中' if verified else '✗未命中'}")
    print(f"锚定原句：「{quote}」")
    print(f"评委：{p.get('question')}")
    if rnd > 0:
        print(f"（对上一轮判定：{p.get('verdict')} — {p.get('verdict_reason')}）")
    print(f"选手：{ANSWERS[rnd]}")
    history.append({"question": p.get("question"), "quote": quote,
                    "category": p.get("category"), "answer": ANSWERS[rnd],
                    "verdict": None, "verdict_reason": None})

# 最后一轮判定 + 报告（与 app.js reportLive 一致，简化为一次调用）
hist = "\n\n".join(
    f"第{i+1}问：{h['question']}\n锚定原句：「{h['quote']}」\n选手回答：{h['answer']}"
    + (f"\n判定：{h['verdict']}（{h['verdict_reason']}）" if h.get("verdict") else "")
    for i, h in enumerate(history))
sys_r = ("你是一位答辩评审总结者。基于项目材料和整场问答，生成漏洞地图。"
    "\n只输出 JSON，格式："
    '{"score":0到100的整数,"score_note":"一句话说明分数依据",'
    '"summary":"两三句总评",'
    '"groups":{"证据缺失":[{"issue":"问题","evidence":"材料原句或问答证据","fix":"具体改法"}],'
    '"逻辑跳跃":[...],"可行性未证":[...]}}'
    "\n每个分组 0-4 条，没有就给空数组。evidence 尽量引用材料原句。改法要具体到能直接动手，不要空话。")
content, usage = call([{"role": "system", "content": sys_r},
                       {"role": "user", "content": f'项目材料：\n"""\n{MATERIAL}\n"""\n\n整场问答：\n{hist}'}])
total_usage.append(usage)
print("\n=== 漏洞地图报告 ===")
print(json.dumps(parse(content), ensure_ascii=False, indent=2) if parse(content) else content[:2000])
print("\n=== usage ===")
print(json.dumps(total_usage, ensure_ascii=False))
