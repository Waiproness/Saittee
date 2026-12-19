import type { BoardTheme, PropertyZone, TileData } from '../types/game.ts';
import { BOARD_SIZE, START_INDEX, START_REWARD, TILES_PER_SIDE } from './boardLayout.ts';
import { shuffle } from './shuffle.ts';

export const THEME_NAMES: Record<BoardTheme, readonly string[]> = {
  campus: [
    'หอสมุด', 'โรงอาหาร', 'ลานกีฬา', 'สวนกลาง', 'ชมรมนักศึกษา', 'ตึกวิทย์',
    'ห้องแล็บ', 'หอพัก', 'โรงยิม', 'หอประชุม', 'ศูนย์ภาษา', 'อาคารศิลปะ',
    'ตลาดนัด', 'ร้านถ่ายเอกสาร', 'สนามบาส', 'เรือนกระจก',
    'ลานดนตรี', 'คณะวิศวะ', 'โรงละคร', 'สระว่ายน้ำ',
  ],
  gamer: [
    'ร้านเกม', 'สนามประลอง', 'สถานีฮีล', 'ด่านลาวา', 'ถ้ำคริสตัล', 'หอคอยบอส',
    'ตลาดไอเทม', 'ป่าเห็ด', 'ฐานหุ่นยนต์', 'เมืองบิต', 'ห้องลับ', 'ลานแข่งรถ',
    'เกาะพิกเซล', 'โรงตีดาบ', 'ร้านสกิน', 'สถานีเซฟ',
    'ป้อมเวทมนตร์', 'ทุ่งสไลม์', 'รังมังกร', 'กิลด์นักล่า',
  ],
  city: [
    'สถานีรถไฟ', 'ร้านกาแฟ', 'สวนสาธารณะ', 'ตลาดเช้า', 'หอศิลป์', 'ท่าเรือ',
    'โรงหนัง', 'ศูนย์การค้า', 'ย่านเมืองเก่า', 'ลานน้ำพุ', 'โรงแรม', 'ศาลากลาง',
    'ริมคลอง', 'ถนนคนเดิน', 'พิพิธภัณฑ์', 'หอชมเมือง',
    'สนามบิน', 'สวนสนุก', 'หาดทราย', 'ย่านธุรกิจ',
  ],
};

const ZONES = [
  { zone: 'green', color: '#44B878', price: 600 },
  { zone: 'teal', color: '#18BFC4', price: 750 },
  { zone: 'blue', color: '#439FE0', price: 900 },
  { zone: 'purple', color: '#8954DE', price: 1050 },
  { zone: 'pink', color: '#E95AA9', price: 1200 },
  { zone: 'yellow', color: '#F4CE33', price: 1350 },
  { zone: 'orange', color: '#F29B42', price: 1500 },
  { zone: 'red', color: '#E16160', price: 1650 },
] as const satisfies readonly { zone: PropertyZone; color: string; price: number }[];

export function generateBoard(theme: BoardTheme, random: () => number = Math.random): TileData[] {
  const names = shuffle(THEME_NAMES[theme], random);
  return Array.from({ length: BOARD_SIZE }, (_, index): TileData => {
    switch (index) {
      case START_INDEX:
        return {
          index,
          kind: 'START',
          name: 'START',
          color: '#F7CE55',
          reward: START_REWARD,
          description: 'ผ่านรับโบนัส ฿2,000 • ตกช่องนี้พอดีเลือกอัปเกรดเมืองของตัวเองได้ทันที 1 ขั้น',
        };
      case 8:
        return {
          index,
          kind: 'ISLAND',
          name: 'เกาะร้าง',
          color: '#B58761',
          skipTurns: 1,
          releaseFee: 500,
          description: 'ติดเกาะร้าง 3 เทิร์น • ลุ้นทอยเบิ้ลหนีเกาะฟรี หรือจ่าย ฿500 ออกจากเกาะทันที',
        };
      case 16:
        return {
          index,
          kind: 'FESTIVAL',
          name: 'เทศกาล X2',
          color: '#F85A77',
          description: 'เลือกเมืองของตัวเองจัดเทศกาลคูณค่าเช่า X2 (จัดซ้ำเมืองเดิมสะสมสูงสุด X4!)',
        };
      case 24:
        return {
          index,
          kind: 'WARP',
          name: 'ประตูวาร์ป',
          color: '#A080E8',
          description: 'ประตูมิติข้ามกระดาน เลือกวาร์ปไปยังช่องใดก็ได้ทันที',
        };
      case 4: case 12: case 20: case 28:
        return {
          index,
          kind: 'CHANCE',
          name: 'เสี่ยงดวง ?',
          color: '#6646CE',
          description: 'สุ่มเปิดการ์ดดวง 10 แบบ ทั้งรางวัลใหญ่ การ์ดนางฟ้า ภาษี และเหตุการณ์พลิกเกม',
        };
      case 2: case 18:
        return {
          index,
          kind: 'MINIGAME',
          name: 'มินิเกม',
          color: '#52BFEB',
          description: 'มินิเกมทายเหรียญหัว/ก้อยสูงสุด 3 รอบ ชิงแจ็กพอต ฿3,200',
        };
      case 10: case 26:
        return {
          index,
          kind: 'EVENT',
          name: 'จุดพัก',
          color: '#53BAAA',
          description: 'จุดพักเติมพลัง รับสิทธิ์ฟรีค่าเช่า 1 ครั้งสำหรับเมืองคนอื่นถัดไป',
        };
      default: {
        // แบ่งแต่ละด้านที่ช่องเสี่ยงดวง ได้โซนละ 2 และ 3 แปลง
        const zone = ZONES[Math.floor(index / (TILES_PER_SIDE / 2))];
        const name = names.shift();
        if (!zone || !name) throw new Error('Board theme has incomplete property data.');
        return { ...zone, index, name, kind: 'PROPERTY', ownerId: null, level: 0, rentMultiplier: 1 };
      }
    }
  });
}
