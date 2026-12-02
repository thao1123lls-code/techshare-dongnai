const crypto = require('crypto');

/**
 * Bộ lọc an toàn Failsafe (Theo Quy chuẩn kỹ thuật TechShare Đồng Nai)
 * Cấm can thiệp Drive X:\ (RAM Disk WinPE) và phân vùng USB Tools (TECHSHARE_LOGS)
 * Chỉ cho phép thực thi xóa NIST trên Fixed Internal Storage.
 */
function validateFailsafe(disks = []) {
  const protectedDisks = [];
  const targetDisks = [];

  for (const d of disks) {
    const label = String(d.label || '').toUpperCase();
    const mount = String(d.mount || '').toUpperCase();
    const type = String(d.type || '').toUpperCase();

    if (
      mount.startsWith('X:') ||
      type === 'RAMDISK' ||
      type === 'USB' ||
      label.includes('TECHSHARE_LOGS') ||
      label.includes('WINPE')
    ) {
      protectedDisks.push({ ...d, status: 'PROTECTED_LOCKED' });
    } else {
      targetDisks.push({ ...d, status: 'TARGET_INTERNAL_STORAGE' });
    }
  }

  return {
    passed: targetDisks.length > 0,
    protectedDisks,
    targetDisks
  };
}

/**
 * Đánh giá và phân loại Hạng A / B / C theo đúng sơ đồ kỹ thuật TechShare Đồng Nai:
 * - HẠNG A (Tem Xanh): CPU >= i3 Gen 4 / Ryzen 3, RAM >= 8GB, SSD >= 128GB (Good), Pin chai <= 40%, NIST OK -> ĐẠT CHUẨN TRAO TẶNG NGAY
 * - HẠNG B (Tem Vàng): Đạt chuẩn CPU, NIST OK, nhưng RAM < 8GB hoặc dùng HDD hoặc Pin chai > 40% -> CHUYỂN PHÒNG LAB NÂNG CẤP
 * - HẠNG C (Tem Đỏ): CPU quá cũ / Mainboard lỗi / Bad sector nặng / Màn hình vỡ / Không thể xóa NIST an toàn -> RÃ XÁC LẤY LINH KIỆN (E-WASTE)
 */
function classifyHardware(hw = {}, nistSuccess = true) {
  const issues = [];
  const upgradeNotes = [];

  const cpuPass = hw.cpuPass !== undefined ? Boolean(hw.cpuPass) : true;
  const mainboardOk = hw.mainboardOk !== undefined ? Boolean(hw.mainboardOk) : true;
  const screenOk = hw.screenOk !== undefined ? Boolean(hw.screenOk) : true;
  const diskHealth = String(hw.diskHealth || 'Good').toLowerCase();
  const ramGb = Number(hw.ramGb || 0);
  const storageType = String(hw.storageType || 'SSD').toUpperCase();
  const storageGb = Number(hw.storageGb || 0);
  const batteryWear = Number(hw.batteryWear ?? 25);

  if (!nistSuccess) {
    issues.push('Không thể xóa dữ liệu chuẩn NIST SP 800-88 an toàn');
  }
  if (!cpuPass) {
    issues.push('CPU quá cũ (dưới Intel Core i3 Gen 4 / AMD Ryzen 3)');
  }
  if (!mainboardOk) {
    issues.push('Mainboard lỗi phần cứng nghiêm trọng');
  }
  if (!screenOk) {
    issues.push('Màn hình sọc / vỡ không thể sử dụng');
  }
  if (diskHealth === 'bad' || diskHealth === 'critical' || diskHealth === 'fail') {
    issues.push('Ổ cứng bị Bad Sector nặng không thể phục hồi');
  }

  if (issues.length > 0) {
    return {
      grade: 'C',
      badge: 'TEM ĐỎ',
      action: 'Rã xác lấy linh kiện (E-Waste)',
      nextStatus: 'ewaste',
      issues,
      upgradeNotes
    };
  }

  // Kiểm tra điều kiện Hạng A vs Hạng B
  if (ramGb < 8) upgradeNotes.push(`RAM hiện tại ${ramGb}GB (< 8GB): Cần nâng cấp tối thiểu 8GB`);
  if (storageType !== 'SSD' || storageGb < 128) {
    upgradeNotes.push(`Ổ cứng ${storageType} ${storageGb}GB: Cần thay SSD tối thiểu 128GB`);
  }
  if (batteryWear > 40) {
    upgradeNotes.push(`Pin chai ${batteryWear}% (> 40%): Cần thay pin hoặc cấp sạc mới`);
  }

  if (upgradeNotes.length > 0) {
    return {
      grade: 'B',
      badge: 'TEM VÀNG',
      action: 'Chuyển Phòng Lab nâng cấp phần cứng',
      nextStatus: 'lab_upgrade',
      issues: [],
      upgradeNotes
    };
  }

  return {
    grade: 'A',
    badge: 'TEM XANH',
    action: 'Đạt chuẩn trao tặng ngay',
    nextStatus: 'software_qa',
    issues: [],
    upgradeNotes: []
  };
}

/**
 * Tạo mã băm SHA-256 thật cho Chứng nhận xóa dữ liệu chuẩn NIST SP 800-88
 */
function generateNistHash(payload) {
  const canonical = JSON.stringify(payload);
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

module.exports = {
  validateFailsafe,
  classifyHardware,
  generateNistHash
};
