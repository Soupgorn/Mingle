import type { Topic } from './deck';

const fallbackByInterest: Record<string, Topic> = {
  music: {
    text: 'ช่วงนี้ฟังเพลงไหนบ่อย?',
    followUps: ['ชอบเพลงไหนที่สุด?', 'ฟังตอนทำอะไร?', 'มีเพลงโปรดไหม?', 'ชอบแนวเพลงไหน?', 'อยากฟังกับใคร?'],
  },
  movies: {
    text: 'มีเรื่องไหนดูซ้ำได้?',
    followUps: ['ชอบฉากไหนที่สุด?', 'ดูแนวไหนบ่อย?', 'มีตัวละครโปรดไหม?', 'เรื่องไหนทำให้ขำ?', 'อยากดูเรื่องไหนต่อ?'],
  },
  games: {
    text: 'ช่วงนี้เล่นเกมอะไร?',
    followUps: ['ชอบเกมแนวไหน?', 'เล่นตอนไหนบ่อย?', 'ชอบด่านไหนที่สุด?', 'มีเกมที่อยากลองไหม?', 'เล่นกับใครบ่อย?'],
  },
  sports: {
    text: 'ชอบดูกีฬาอะไร?',
    followUps: ['ชอบทีมไหนที่สุด?', 'ดูกีฬาเวลาไหน?', 'เคยเล่นกีฬาอะไร?', 'ชอบนักกีฬาแบบไหน?', 'อยากลองกีฬาอะไร?'],
  },
  food: {
    text: 'เมนูไหนกินบ่อยสุด?',
    followUps: ['ชอบรสชาติแบบไหน?', 'กินกับอะไรบ่อย?', 'มีเมนูโปรดไหม?', 'อยากลองเมนูไหน?', 'ชอบกินมื้อไหน?'],
  },
  travel: {
    text: 'อยากเที่ยวที่ไหนที่สุด?',
    followUps: ['อยากไปช่วงไหน?', 'ชอบเที่ยวแบบไหน?', 'มีที่โปรดไหม?', 'อยากไปกับใคร?', 'อยากทำอะไรที่นั่น?'],
  },
  tech: {
    text: 'ช่วงนี้สนใจอะไรใหม่?',
    followUps: ['ชอบใช้แอปไหน?', 'ชอบอุปกรณ์แบบไหน?', 'มีอะไรอยากลองไหม?', 'เทคโนโลยีไหนน่าสนใจ?', 'อยากสร้างอะไรเล่น?'],
  },
  art: {
    text: 'ชอบงานศิลป์แบบไหน?',
    followUps: ['ชอบดูงานของใคร?', 'ชอบวาดอะไรบ่อย?', 'ใช้สีไหนบ่อยสุด?', 'มีงานโปรดไหม?', 'อยากลองทำอะไร?'],
  },
};

const defaults: Topic[] = [
  {
    text: 'วันนี้อยากเล่าอะไรไหม?',
    followUps: ['วันนี้เป็นยังไงบ้าง?', 'มีเรื่องไหนน่าสนใจ?', 'ช่วงนี้ชอบทำอะไร?', 'อยากลองอะไรใหม่?', 'มีอะไรที่รออยู่ไหม?'],
  },
  {
    text: 'วันหยุดชอบทำอะไร?',
    followUps: ['ชอบอยู่บ้านไหม?', 'อยากไปที่ไหนบ้าง?', 'มีงานอดิเรกอะไร?', 'ชอบเริ่มวันกี่โมง?', 'อยากพักแบบไหน?'],
  },
];

const contextualPresets: { pattern: RegExp; questions: [string, string] }[] = [
  { pattern: /ขนมปัง|ซาวร์โด/u, questions: ['ชอบขนมปังเปลือกกรอบแค่ไหน?', 'รอบหน้าอยากลองอบขนมปังแบบไหน?'] },
  { pattern: /ถ่ายดาว|ชัตเตอร์|เส้นดาว/u, questions: ['อยากลองถ่ายดาวแบบไหนอีก?', 'ตอนถ่ายดาว ชอบภาพดาวเป็นจุดหรือเป็นเส้น?'] },
  { pattern: /กินไร|กินอะไร|หิว|มื้อเย็น|มื้อเที่ยง/u, questions: ['มื้อนี้อยากกินอะไร?', 'มีเมนูไหนที่กินแล้วนึกถึงบ้านไหม?'] },
];

export function contextualFallback(
  messages: readonly { text: string }[],
  interests: string[],
  history: string[],
): Topic[] {
  for (const { text } of [...messages].reverse()) {
    const preset = contextualPresets.find(({ pattern }) => pattern.test(text));
    if (preset) {
      const fresh = preset.questions.filter(question => !history.includes(question));
      if (fresh.length === 2) return fresh.map(question => ({ text: question, followUps: [] }));
      const remaining = fallbackTopics(interests, [...history, ...fresh]);
      return [...fresh.map(question => ({ text: question, followUps: [] })), ...remaining].slice(0, 2);
    }
  }
  return fallbackTopics(interests, history);
}

export function fallbackTopics(interests: string[], history: string[] = []): Topic[] {
  const ordered = [
    ...interests.flatMap(interest => fallbackByInterest[interest] ? [fallbackByInterest[interest]] : []),
    ...defaults,
  ];
  const unique = [...new Map(ordered.map(topic => [topic.text, topic])).values()];
  const unused = unique.filter(topic => !history.includes(topic.text));
  const reused = unique.filter(topic => history.includes(topic.text));
  return [...unused, ...reused].slice(0, 2).map(topic => ({ ...topic, followUps: [...topic.followUps] }));
}
