/**
 * Recipient Matching Engine
 * Tính điểm ưu tiên học sinh khó khăn tại Đồng Nai và ghép nối với thiết bị Hạng A sẵn sàng.
 */
function calculatePriorityScore(student) {
  let score = 0;
  const factors = [];

  if (student.category === 'Hộ nghèo') {
    score += 40;
    factors.push('Hộ nghèo (+40)');
  } else if (student.category === 'Mồ côi') {
    score += 38;
    factors.push('Mồ côi (+38)');
  } else if (student.category === 'Dân tộc thiểu số') {
    score += 35;
    factors.push('Dân tộc thiểu số (+35)');
  } else if (student.category === 'Hộ cận nghèo') {
    score += 30;
    factors.push('Hộ cận nghèo (+30)');
  } else if (student.category === 'Con em công nhân KCN') {
    score += 28;
    factors.push('Con em công nhân KCN (+28)');
  } else {
    score += 20;
    factors.push('Hoàn cảnh khó khăn (+20)');
  }

  // Ưu tiên vùng xa / biên giới Đồng Nai
  const remoteDistricts = ['Cẩm Mỹ', 'Định Quán', 'Tân Phú', 'Bù Đốp', 'Lộc Ninh', 'Vĩnh Cửu', 'Xuân Lộc'];
  if (remoteDistricts.some((d) => String(student.district || '').includes(d))) {
    score += 20;
    factors.push('Khu vực vùng xa/biên giới (+20)');
  } else {
    score += 10;
    factors.push('Khu vực khác tại Đồng Nai (+10)');
  }

  // Cấp học
  if (student.gradeLevel === 'THPT') {
    score += 20;
    factors.push('Cấp THPT - nhu cầu tin học cao (+20)');
  } else if (student.gradeLevel === 'THCS') {
    score += 15;
    factors.push('Cấp THCS (+15)');
  } else {
    score += 10;
    factors.push('Cấp Tiểu học (+10)');
  }

  // Chưa có thiết bị học tập độc lập
  if (student.hasDevice === false) {
    score += 20;
    factors.push('Chưa có thiết bị học tập (+20)');
  }

  return { score, factors };
}

function getDevicePowerScore(device) {
  const hw = device.hardware || {};
  let power = (Number(hw.ramGb) || 8) * 5 + (Number(hw.storageGb) || 128) / 32;
  const cpu = String(hw.cpu || '').toLowerCase();
  if (cpu.includes('i7') || cpu.includes('ryzen 7')) power += 30;
  else if (cpu.includes('i5') || cpu.includes('ryzen 5')) power += 20;
  else power += 10;
  if (device.type === 'Laptop') power += 10;
  return power;
}

/**
 * Chạy thuật toán khớp nối tự động:
 * - Học sinh đã được duyệt (approved) và chưa nhận máy
 * - Thiết bị ở trạng thái ready_to_donate (Hạng A đã qua QA 12h)
 * - Học sinh THPT ưu tiên máy cấu hình cao hơn; Tiểu học/THCS ưu tiên máy ổn định.
 */
function runAutoMatching(devices, students) {
  const eligibleStudents = students
    .filter((s) => s.status === 'approved' && !s.matchedDeviceId)
    .map((s) => ({
      ...s,
      priorityScore: s.priorityScore || calculatePriorityScore(s).score
    }))
    .sort((a, b) => b.priorityScore - a.priorityScore);

  const readyDevices = devices
    .filter((d) => d.status === 'ready_to_donate' && d.grade === 'A')
    .sort((a, b) => getDevicePowerScore(b) - getDevicePowerScore(a));

  const proposals = [];
  const usedDeviceIds = new Set();

  for (const student of eligibleStudents) {
    const available = readyDevices.filter((d) => !usedDeviceIds.has(d.id));
    if (available.length === 0) break;

    // THPT ưu tiên máy mạnh nhất (đầu mảng), Tiểu học lấy máy phù hợp (cuối mảng)
    const chosen =
      student.gradeLevel === 'THPT'
        ? available[0]
        : student.gradeLevel === 'Tiểu học'
          ? available[available.length - 1]
          : available[Math.floor(available.length / 2)];

    usedDeviceIds.add(chosen.id);
    proposals.push({
      studentId: student.id,
      studentName: student.fullName,
      school: student.school,
      district: student.district,
      gradeLevel: student.gradeLevel,
      priorityScore: student.priorityScore,
      deviceId: chosen.id,
      deviceName: `${chosen.brand} ${chosen.model}`,
      deviceSpec: `${chosen.hardware?.cpu || 'Core i5'} / ${chosen.hardware?.ramGb || 8}GB RAM / ${chosen.hardware?.storageGb || 256}GB SSD`,
      reason: `Khớp điểm ưu tiên ${student.priorityScore}/100 với thiết bị Hạng A phù hợp cấp ${student.gradeLevel}`
    });
  }

  return proposals;
}

module.exports = {
  calculatePriorityScore,
  runAutoMatching
};
