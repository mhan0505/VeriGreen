import { Button } from '@/components/ui/product';
import type { Locale } from './messages';

const copy = {
  vi: {
    reply: 'Xin chào! Tôi có thể giúp bạn rà soát trái phiếu xanh. Chọn một việc để điền vào ô mục tiêu, rồi kiểm tra lại trước khi chạy.',
    tasks: ['So sánh phân bổ vốn giữa các kỳ', 'Kiểm tra trích dẫn trong báo cáo', 'Soạn câu hỏi cho tổ chức phát hành về mục cần rà soát'],
  },
  en: {
    reply: 'Hello! I can help you review green bonds. Choose a task to fill in the objective, then review it before running.',
    tasks: ['Compare allocations across periods', 'Check report quotations', 'Draft an issuer question about a flagged finding'],
  },
  zh: {
    reply: '你好！我可以協助你覆核綠色債券。選擇以下工作以填寫監察目標，確認後再執行。',
    tasks: ['比較各期的資金分配', '核對報告中的原文引述', '就待覆核事項草擬給發行人的問題'],
  },
};

export function ObjectiveHelp({locale, choose, disabled}: {
  locale: Locale;
  choose: (task: string) => void;
  disabled: boolean;
}) {
  const {reply, tasks} = copy[locale];
  return <div data-objective-help className="mt-3 border-l-2 border-accent pl-3 text-sm">
    <p role="status" id="objective-reply">{reply}</p>
    <div className="mt-2 flex flex-wrap gap-2">
      {tasks.map(task => <Button type="button" key={task} disabled={disabled} className="px-3 py-2 text-left" onClick={() => choose(task)}>{task}</Button>)}
    </div>
  </div>;
}
