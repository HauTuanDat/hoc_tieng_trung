import { type Attempt, mockQuestions, questionKey } from './examEngine';
import { type ExamLog, slot } from './examLog';

export type Row = Pick<Attempt, 'started'|'level'|'paper'|'elapsed'|'answers'|'written'> & {
  order: number[]; mode: 'free'|'timed'|'simulation';
};

// Never use a new answer key to grade an earlier revision of a paper.
export function packResults(log: ExamLog): Row[] {
  return log.history.flatMap(a => {
    if (typeof a === 'string' || !a.mock || a.retry || a.paper < 2 || a.elapsed === undefined) return [];
    const paper = mockQuestions(a.level, a.paper, a.started);
    if (!paper || paper.length !== a.questions.length) return [];
    const ids = new Map(paper.map((q,i)=>[questionKey(q.text),i]));
    const order = a.questions.map(q=>ids.get(questionKey(q.text)) ?? -1);
    if (order.some((id,i)=>id<0 || JSON.stringify(paper[id])!==JSON.stringify(a.questions[i]))) return [];
    return [{started:a.started,level:a.level,paper:a.paper,elapsed:a.elapsed,order,answers:a.answers,
      written:a.written,mode:a.simulation?'simulation' as const:(a.deadlines||a.syncedTimed)?'timed' as const:'free' as const}];
  });
}
export function unpackResults(rows: Row[]): Attempt[] {
  if (!Array.isArray(rows) || rows.length>100) throw new Error('Dữ liệu đồng bộ không hợp lệ.');
  return rows.map(row=>{
    const {level,paper,elapsed,started,order,answers,written,mode}=row;
    const source=paper >= 2 ? mockQuestions(level, paper, started) : undefined;
    if (!source || !Number.isInteger(level) || !Number.isInteger(paper) ||
        !Number.isSafeInteger(started) || started<=0 || !Number.isInteger(elapsed) || elapsed===undefined || elapsed<0 ||
        !Array.isArray(order) || order.length!==source.length || new Set(order).size!==source.length ||
        order.some(i=>!Number.isInteger(i)||!source[i]) || !Array.isArray(answers) || answers.length!==order.length)
      throw new Error('Không khớp phiên bản đề.');
    const questions=order.map(i=>source[i]);
    if (answers.some((v,i)=>!Number.isInteger(v) || v < -1 ||
        (questions[i].character ? v>1 || (v>=0 && typeof written?.[i]!=='string') : v>=questions[i].choices.length)) ||
        (written && Object.values(written).some(s=>typeof s!=='string'||s.length>3000)))
      throw new Error('Đáp án đồng bộ không hợp lệ.');
    return {level,paper,started,elapsed,questions,answers,written:written??undefined,mock:true,index:0,
      simulation:mode==='simulation', syncedTimed:mode!=='free', submitted:started+elapsed*1000};
  });
}

export function mergeResults(local: ExamLog, remote: Attempt[]): ExamLog {
  const keys=new Set([...local.history,...local.drafts].flatMap(a=>typeof a==='string'?[]:[slot(a)+'/'+a.started]));
  const extra=remote.filter(a=>{
    const id=slot(a)+'/'+a.started;
    if (keys.has(id)) return false;
    keys.add(id);
    return true;
  });
  const date=(a:Attempt|string)=>typeof a==='string'?0:a.submitted??a.started;
  return {...local,history:[...local.history,...extra].sort((a,b)=>date(b)-date(a)).slice(0,100)};
}
