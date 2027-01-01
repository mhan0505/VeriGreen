// Match the entire message. A greeting followed by a task is still a task.
export function isGreeting(value: string) {
  const text = value.normalize('NFKC').toLowerCase()
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
    .replace(/\s+/g, ' ');
  return /^(?:h+e+l+o+|hi+|he+y+|hi+ya+)(?:[ ,]+(?:there|verigreen|agent|ai|bạn))?$/.test(text)
    || /^(?:(?:xin )?ch[aà]o+(?: (?:bạn|ban|verigreen|trợ lý|anh|chị|em))?|a+l+o+)$/.test(text)
    || /^(?:你好|您好|哈囉|哈啰|嗨|早晨|早安)[啊呀嗎嘛]*$/.test(text);
}

export function validObjective(value: string) {
  const length = value.trim().length;
  return length >= 8 && length <= 500 && !isGreeting(value);
}
