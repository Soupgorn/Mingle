import { randomUUID } from 'node:crypto';

export type Card = { id: string; text: string; source: 'mock' | 'ai' | 'more' };
export type Topic = { text: string; followUps: string[] };

const shared = [
  'เรื่องเล็ก ๆ อะไรที่ทำให้วันนี้ดีขึ้น?',
  'ถ้าได้เรียนทักษะใหม่หนึ่งอย่างฟรี ๆ จะเลือกอะไร?',
  'ช่วงนี้มีอะไรที่อยากแนะนำให้คนอื่นลองไหม?',
  'วันหยุดที่ชอบใช้เวลาแบบไหน?',
  'ถ้ามีเวลาเพิ่มวันละชั่วโมง จะเอาไปทำอะไร?',
  'มีเพลงไหนที่ฟังแล้วอารมณ์ดีเสมอ?',
  'อยากนัดเพื่อนไปทำกิจกรรมอะไรสักอย่าง?',
  'มีเมนูไหนที่กินได้บ่อยโดยไม่เบื่อ?',
];

const scenes: Record<string, readonly string[]> = {
  cafe: [
    'เข้าคาเฟ่แล้วสั่งอะไรเป็นอย่างแรก?',
    'คาเฟ่ในฝันของคุณเป็นแบบไหน?',
    'ชอบนั่งมุมเงียบ ๆ หรือโต๊ะติดหน้าต่างมากกว่า?',
    'ถ้าตั้งชื่อเครื่องดื่มใหม่ได้ จะตั้งชื่อว่าอะไร?',
  ],
  library: [
    'มีหนังสือหรือการ์ตูนเล่มไหนที่อยากแนะนำ?',
    'ถ้าเข้าไปอยู่ในเรื่องที่อ่านได้หนึ่งวัน จะเลือกเรื่องอะไร?',
    'ชอบเรื่องที่ทำให้หัวเราะหรือเรื่องที่ทำให้คิดตามมากกว่า?',
    'ปกหนังสือแบบไหนดึงดูดสายตาคุณ?',
  ],
  beach: [
    'เวลาไปทะเลชอบเล่นน้ำหรือเดินเล่นริมฝั่ง?',
    'เสียงอะไรที่ทำให้นึกถึงวันหยุด?',
    'ถ้าจัดทริปไปทะเลหนึ่งวัน อยากทำอะไรที่สุด?',
    'ชอบดูพระอาทิตย์ขึ้นหรือตกริมทะเลมากกว่า?',
  ],
  rooftop: [
    'ชอบมองเมืองจากมุมไหนที่สุด?',
    'ถ้าต้องเปิดเพลงหนึ่งเพลงบนดาดฟ้าตอนกลางคืน จะเปิดเพลงอะไร?',
    'ถ้าเลือกสีให้ท้องฟ้าคืนนี้ได้ จะเลือกสีอะไร?',
    'ถ้าได้ชวนเพื่อนขึ้นมาดูวิว อยากพาไปที่ไหน?',
  ],
  garden: [
    'วันนี้มีเรื่องเล็ก ๆ อะไรที่ดีบ้าง?',
    'ถ้าวันนี้เป็นสภาพอากาศ จะเป็นแบบไหน?',
    'การ์ตูนเรื่องโปรดตอนเด็กคือเรื่องอะไร?',
    'ลองถามอีกคนหนึ่งอย่างเกี่ยวกับของที่ชอบกินดูไหม?',
  ],
  football: [
    'ไก่ทอดกับหมูกระทะ ถ้าแข่งบอลกัน ใครชนะ? ให้เหตุผลมั่ว ๆ ได้เลย',
    'ทายซิ อีกคนเป็นสายตื่นเช้าหรือนอนดึก?',
    'พากย์ตอนตัวเองตื่นสายเช้านี้หนึ่งประโยคให้มันส์เหมือนบอลหน่อย',
    'เรียงความน่ากลัว: แมลงสาบบิน / แบตเหลือ 1% / ไลน์กลุ่มเงียบ',
  ],
  sea: [
    'วันนี้อยากเล่า อยากฟัง หรือแค่นั่งเงียบ ๆ?',
    'คลื่นในใจวันนี้ระดับไหน? 1 นิ่ง ๆ ถึง 5 แรง',
    'ประโยคไหนที่อยากได้ยินวันนี้?',
    'วันนี้แค่นั่งดูคลื่นด้วยกันก็ได้นะ',
  ],
};

export function card(text: string, source: 'mock' | 'ai'): Card {
  return { id: randomUUID(), text, source };
}

export function mockDeck(location: string, history: readonly string[], size = 4): Card[] {
  const preferred = Object.hasOwn(scenes, location) ? scenes[location] : [];
  const candidates = [...preferred, ...shared];
  const unused = candidates.filter(text => !history.includes(text));
  const reused = candidates.filter(text => history.includes(text));
  return [...unused, ...reused].slice(0, size).map(text => card(text, 'mock'));
}

export function followUpDeck(topics: Topic[], history: string[]): Card[] | null {
  const last = history.at(-1);
  const chosen = topics.find(topic => topic.text === last || topic.followUps.includes(last ?? ''));
  const choices = (chosen ? chosen.followUps : topics.flatMap(topic => topic.followUps)).filter(
    text => !history.includes(text),
  );
  const followUps = [...new Set(choices)].slice(0, 3);
  if (followUps.length < 3) return null;
  return [...followUps.map(text => card(text, 'ai')), { id: 'more', text: 'ดูหัวข้อเพิ่ม', source: 'more' }];
}
