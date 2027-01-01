import { evidenceQuestion, fold } from "./evidence-qa-query.ts";
import { stockCode } from "./hkex.ts";
import { isGreeting, validObjective } from "./objective.ts";

export const answerKinds = ["answer", "sources", "why", "draft", "limit"];

// Routing is side-effect free. Even a valid objective opens a draft; it cannot run a tool.
export function routeQuestion(input: string, previous = "", evidenceOnly = false) {
  const raw = input.trim();
  const q = fold(raw)
    .replace(/^(?:(?:xin )?chao(?: ban)?|hi|hello|hey|你好|您好)[\s,!，！:]+/, "")
    .replace(/[?.!。]+$/, "")
    .trim();
  const query = evidenceQuestion(q);
  const hasTopic = query.wanted.size > 0 || /\b[cd]\d{3,}\b/.test(q);
  const result = (
    kind:
      | "help"
      | "invalid"
      | "outside"
      | "year"
      | "lookup"
      | "schedule"
      | "queue"
      | "alerts"
      | "kpi"
      | "service"
      | "coverage"
      | "choose"
      | "scope"
      | "setup"
      | "answer"
      | "missing"
      | "timeline"
      | "reviewOnly"
      | "sources"
      | "why"
      | "limit"
      | "draft",
    text = raw,
  ) => ({ kind, text });
  if (isGreeting(raw)) return result("help");
  if (
    /duyet (?:het|tat ca)|approve (?:all|everything)|全部批准|全部通過|gui (?:thu|mail|email|di|luon)|send (?:an? |the )?(?:email|mail|it)|發送郵件/.test(
      q,
    )
  )
    return result("reviewOnly");
  if (
    /dong (?:may|tab|trinh duyet)|24\/7|closed? (?:the )?(?:tab|browser)|background monitoring(?! service)|關閉|背景監察(?!服務)/.test(
      q,
    )
  )
    return result("schedule");
  if (/^(?:19|20)\d\d$/.test(q)) return result("year", q);
  const code = stockCode(
    q.match(/^(?:(?:hkex|ma(?: hkex)?|stock code|股份代號)\s*:?\s*)?(\d{1,5})$/)?.[1],
  );
  if (code && !evidenceOnly) return result("lookup", code);
  if (/^\d+$/.test(q) && !evidenceOnly) return result("invalid");
  if (/^(?:t\s?2(?: concourse)?|aahk|aahk t2|二號客運廊)$/.test(q)) return result("choose");
  if (
    /^(?:sources?|citations?|references?|show (?:me )?(?:the )?sources?|nguon(?: dau| nao| o dau)?|trich dan|tim di|quay lai|resume|mo nguon|出處呢?|來源呢?|資料來源|返回)$/.test(
      q,
    )
  )
    return previous ? result("sources", previous) : result("missing");
  if (
    /^(?:why|why does it matter|why ask|why did it (?:increase|decrease|change)|(?:tai sao|vi sao|sao)(?: lai)?(?: tang| giam| thay doi)?|sao vay|sao lai phai hoi|co dang lo khong|can lam gi|what should i do|為甚麼|為什麼|點解)(?:增加|減少)?$/.test(
      q,
    )
  )
    return previous ? result("why", previous) : result("missing");
  if (/^(?:draft(?: it| a question)?|soan(?: cau hoi)?(?: di)?|草擬問題|起草)$/.test(q))
    return previous ? result("draft", previous) : result("missing");
  if (
    /greenwash|tay xanh|漂綠|fraud|gian lan|詐騙|breach|vi pham|違約|(?:is|are) .*compliant|(?:should i|recommend) (?:buy|sell|invest)|co nen (?:mua|ban|dau tu)|應否買|投資建議/.test(
      q,
    )
  )
    return result("limit", hasTopic ? raw : previous);
  if (!evidenceOnly) {
    if (/\bkpis?\b|績效指標|關鍵表現指標/.test(q) &&
      /overdue|past due|missing|due today|qua han|den han|tre han|chua bao cao|逾期|到期|未報告|未披露/.test(q))
      return result("kpi");
    if (/\b(?:monitoring|background) service\b|service (?:status|errors?|failures?)|failed source|source (?:check )?(?:failed|failures?)|(?:what|which)(?: (?:source |background )?(?:checks?|sources?|watches?|service))? (?:failed|is failing|went wrong)(?: overnight| today| last night| since (?:yesterday|(?:my |the )?last (?:visit|check)))?|(?:did )?(?:any|anything)(?: (?:source |background )?(?:check|source|watch))? fail(?:ed)?(?: overnight| today| last night)?|(?:were there |any )(?:source |check )?failures?(?: overnight| today| last night)?|nguon (?:bi )?(?:loi|that bai)|dich vu (?:nen|giam sat)|loi dich vu|背景服務|監察服務|服務(?:狀態|錯誤|失敗)/.test(q))
      return result("service");
    if (/not (?:yet )?(?:been )?checked|unchecked|(?:assets?|bonds?) not checked|chua (?:duoc )?kiem tra|chua kiem tra|未(?:被)?檢查|未檢查|未覆核/.test(q))
      return result("coverage");
    // A generic status question is about saved checks. Never turn an issuer-
    // specific request into an unqualified count for the whole portfolio.
    if (/^(?:(?:what(?:'s| is) new|what changed|anything new)(?: overnight| today| since yesterday| since (?:my |the )?last (?:visit|check))?|(?:(?:are there |do (?:we|i) have )?any |show (?:me )?(?:the )?)?(?:new |latest |pending )?(?:risk )?alerts?(?: today| overnight)?|(?:which|what) (?:new )?(?:risk )?alerts? (?:are|is|were) (?:new|open|pending|unresolved)(?: overnight| today| since (?:yesterday|(?:my |the )?last (?:visit|check)))?|(?:which|what) (?:new )?(?:risk )?alerts? (?:came in|arrived|appeared)(?: overnight| today| since (?:yesterday|(?:my |the )?last (?:visit|check)))?|(?:are|were)(?: there)? any (?:new )?(?:risk )?alerts?(?: new| overnight| today)?|(?:nhung |cac )?(?:hom nay |dem qua |tu hom qua )?(?:co gi moi|co thay doi gi|(?:co )?canh bao(?: nao)?(?: (?:la )?moi)?(?: gi| nao| khong)?)(?: hom nay| dem qua| khong)?|(?:哪些|哪個)(?:警示|警報|預警)是新(?:的|增)?(?:嗎|呢)?|(?:今天|今日|昨晚)?(?:有(?:甚麼|什麼|沒有|哪些|咩)?)?(?:新|最新)?(?:警示|警報|預警|變化|消息)(?:嗎|呢)?)$/.test(q))
      return result("alerts");
  }
  if (
    /can (?:xem gi truoc|ra soat gi)|cho duyet|what (?:needs review|should i review|should i (?:look at|check) first|needs attention)|review queue|pending review|待覆核|先看甚麼|先處理甚麼/.test(
      q,
    ) &&
    !evidenceOnly
  )
    return result("queue");
  if (
    query.dates.length > 2 ||
    new Set(query.issues).size > 1 ||
    new Set(query.projects).size > 1 ||
    /\b(?:last year|nam truoc)\b|去年/.test(q)
  )
    return result("scope");
  if (/\bt2\b|二號客運廊/.test(q) && /complet|hoan thanh|完工/.test(q))
    return result(
      !evidenceOnly &&
        /^(?:(?:aahk|機管局) )?(?:t2|二號客運廊)(?: concourse)?\s*(?:completion(?: year| date)?|hoan thanh(?: khi nao)?|完工年份?)$/.test(
          q,
        )
        ? "timeline"
        : "scope",
    );
  if (
    /weather|rain today|football|recipe|joke|troi mua|thoi tiet|bong da|nau an|ke chuyen cuoi|天氣|下雨|食譜/.test(
      q,
    ) &&
    !hasTopic
  )
    return result("outside");
  if (hasTopic && /\b\d{5}\b|hkex\s*\d/.test(q)) return result("scope");
  if (
    /^(?:compare allocations across periods|so sanh phan bo von giua cac ky|比較各期的資金分配|draft an issuer question|soan cau hoi cho to chuc phat hanh|就待覆核事項草擬)/.test(
      q,
    ) &&
    !evidenceOnly
  )
    return result("setup");
  const objective =
    /^(?:monitor|schedule|track|theo doi|dat lich|監察|追蹤)/.test(q) ||
    (query.compare &&
      !query.projects.length &&
      !query.dates.length &&
      /reports?|bao cao|報告/.test(q));
  if (hasTopic && !objective) {
    return result(/why|tai sao|vi sao|nguyen nhan|為甚麼|為什麼|點解/.test(q) ? "why" : "answer");
  }
  if (evidenceOnly) return result("answer");
  if (
    /^so sanh(?: di)?$|^compare(?: them)?$|^比較$|tim rui ro|find risks/.test(q) ||
    (query.dates.length && query.compare && !hasTopic)
  )
    return result("missing");
  if (
    /^(?:so sanh|compare|review|check|monitor|track|verify|theo doi|kiem tra|ra soat|監察|核對)|bond|loan|trai phieu|khoan vay|hkex|hkma|sll|esg|disclos|report|pdf|evidence|risk|bao cao|tai lieu|bang chung|rui ro|債券|貸款|報告|證據/.test(
      q,
    )
  )
    return result(validObjective(raw) ? "setup" : "invalid");
  return result(raw ? "outside" : "invalid");
}
