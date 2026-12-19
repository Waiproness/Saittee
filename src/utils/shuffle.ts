// Fisher–Yates สับสำเนาเพื่อให้ข้อมูลกองเดิมใช้ตรวจย้อนหลังได้
export function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items];
  for (let end = result.length - 1; end > 0; end--) {
    const value = random();
    if (!(value >= 0 && value < 1)) {
      throw new RangeError('Random source must return a number in [0, 1).');
    }
    const index = Math.floor(value * (end + 1));
    const last = result[end];
    const picked = result[index];
    if (last === undefined || picked === undefined) {
      throw new RangeError('Cannot shuffle an incomplete list.');
    }
    result[index] = last;
    result[end] = picked;
  }
  return result;
}
