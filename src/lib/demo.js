// 체험 모드용 가상 데이터 (실제 학생 아님)
import {
  uid, newExamData, addParticipants, autoAssignPiano, todayISO, addDays, parseDate, defaultTitle,
  DEFAULT_SETTINGS,
} from './model.js';
import { autoArrange } from './seating.js';

const PEOPLE = [
  ['김하늘', '고3', '여', ['고급'], '연대'], ['이도윤', '고3', '남', ['고급'], '연대'],
  ['박서아', '고2', '여', ['중급'], '이대'], ['최준서', '고2', '남', ['중급'], '한양대'],
  ['정유나', '고3', '여', ['고급', '숙대'], '숙대'], ['강민재', '고1', '남', ['초급'], '경희대'],
  ['윤지우', '고2', '여', ['고급'], ['이대', '연대']], ['임시우', '고1', '남', ['초급'], '중앙대'],
  ['한예린', '고3', '여', ['고급', '숙대'], '숙대'], ['오태윤', '고2', '남', ['중급'], '경희대'],
  ['서다인', '고1', '여', ['초급'], '한양대'], ['신우진', '고3', '남', ['고급'], '서울대'],
  ['문채원', 'N수', '여', ['고급'], '연대'],
];

export function demoSeed() {
  const students = PEOPLE.map(([name, grade, gender, listeningGroups, piano]) => ({
    id: uid(), name, grade, gender, school: '', phone: '', listeningGroups, pianoGroups: [piano].flat(), memo: '',
  }));
  const today = parseDate(todayISO());
  const sunday = addDays(todayISO(), (7 - today.getDay()) % 7 || 7);

  let data = addParticipants(newExamData(DEFAULT_SETTINGS), students);
  data.listening = [
    { id: uid(), group: '초급', time: '5:00', room: 'B', note: '' },
    { id: uid(), group: '중급', time: '6:00', room: 'B', note: '' },
    { id: uid(), group: '고급', time: '6:00', room: 'B', note: '단성+2성' },
    { id: uid(), group: '숙대', time: '6:50', room: 'B', note: '' },
  ];
  data = autoAssignPiano(data, { perSlot: 4, start: '7:40', interval: 20 });
  data.participants = autoArrange(data, DEFAULT_SETTINGS, () => 0.42).participants;

  return {
    students,
    settings: { ...DEFAULT_SETTINGS, listeningGroups: ['초급', '중급', '고급', '숙대'] },
    exams: [{
      id: uid(), title: defaultTitle(sunday), exam_date: sunday, data, version: 1,
      updated_at: new Date().toISOString(),
    }],
  };
}
