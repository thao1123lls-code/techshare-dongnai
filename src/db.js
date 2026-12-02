const fs = require('fs');
const path = require('path');
const { generateNistHash } = require('./classifier');
const { calculatePriorityScore } = require('./matching');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function createSeedData() {
  const now = new Date().toISOString();

  const d1Nist = {
    standard: 'NIST SP 800-88 Rev.1',
    method: 'Purge (NVMe Cryptographic Erase + Overwrite Verify)',
    mode: 'LAN_PXE',
    wipedAt: '2026-09-02T09:15:00.000Z',
    technician: 'CLB AI & Robotic - DNTU',
    failsafePassed: true,
    protectedVolumes: ['X:\\ (WinPE RAM)', 'USB_TOOLS'],
    targetDisk: 'Samsung NVMe SSD 256GB (Fixed Internal)'
  };
  d1Nist.sha256 = generateNistHash({ id: 'TS-DN-2026-001', ...d1Nist });

  const d2Nist = {
    standard: 'NIST SP 800-88 Rev.1',
    method: 'Clear (0x00 Full Pass + Verify)',
    mode: 'USB_AUTO',
    wipedAt: '2026-09-10T14:20:00.000Z',
    technician: 'Trạm USB Tự hành #02 - DNTU',
    failsafePassed: true,
    protectedVolumes: ['X:\\ (WinPE RAM)', 'TECHSHARE_LOGS (NTFS)'],
    targetDisk: 'Kingston SATA SSD 256GB (Fixed Internal)'
  };
  d2Nist.sha256 = generateNistHash({ id: 'TS-DN-2026-002', ...d2Nist });

  const d3Nist = {
    standard: 'NIST SP 800-88 Rev.1',
    method: 'Clear (0x00 Full Pass)',
    mode: 'LAN_PXE',
    wipedAt: '2026-10-05T10:30:00.000Z',
    technician: 'Lab Kỹ thuật DNTU',
    failsafePassed: true,
    protectedVolumes: ['X:\\ (WinPE RAM)'],
    targetDisk: 'WD Blue HDD 500GB (Fixed Internal)'
  };
  d3Nist.sha256 = generateNistHash({ id: 'TS-DN-2026-003', ...d3Nist });

  const d4Nist = {
    standard: 'NIST SP 800-88 Rev.1',
    method: 'Purge (ATA Secure Erase)',
    mode: 'LAN_PXE',
    wipedAt: '2026-10-12T16:00:00.000Z',
    technician: 'Lab Kỹ thuật DNTU',
    failsafePassed: true,
    protectedVolumes: ['X:\\ (WinPE RAM)'],
    targetDisk: 'Crucial SSD 256GB (Fixed Internal)'
  };
  d4Nist.sha256 = generateNistHash({ id: 'TS-DN-2026-004', ...d4Nist });

  const students = [
    {
      id: 'HS-DN-001',
      fullName: 'Nguyễn Minh Khang',
      school: 'Trường THCS Lộc Tấn',
      district: 'Lộc Ninh',
      gradeLevel: 'THCS',
      category: 'Hộ nghèo',
      hasDevice: false,
      verifiedBy: 'Tỉnh đoàn Đồng Nai & UB MTTQ',
      status: 'delivered',
      matchedDeviceId: 'TS-DN-2026-001',
      createdAt: '2026-09-01T08:00:00.000Z'
    },
    {
      id: 'HS-DN-002',
      fullName: 'Điểu Thị Bảo Ngọc',
      school: 'Trường THCS Xuân Đông',
      district: 'Cẩm Mỹ',
      gradeLevel: 'THCS',
      category: 'Dân tộc thiểu số',
      hasDevice: false,
      verifiedBy: 'Sở GD&ĐT Đồng Nai',
      status: 'approved',
      matchedDeviceId: null,
      createdAt: '2026-10-01T08:30:00.000Z'
    },
    {
      id: 'HS-DN-003',
      fullName: 'Trần Gia Huy',
      school: 'Trường THPT Định Quán',
      district: 'Định Quán',
      gradeLevel: 'THPT',
      category: 'Mồ côi',
      hasDevice: false,
      verifiedBy: 'Tỉnh đoàn Đồng Nai',
      status: 'approved',
      matchedDeviceId: null,
      createdAt: '2026-10-03T09:15:00.000Z'
    },
    {
      id: 'HS-DN-004',
      fullName: 'Lê Ngọc Anh Thư',
      school: 'Trường Tiểu học Phú Lập',
      district: 'Tân Phú',
      gradeLevel: 'Tiểu học',
      category: 'Con em công nhân KCN',
      hasDevice: false,
      verifiedBy: 'CLB Thanh niên Khởi nghiệp',
      status: 'pending',
      matchedDeviceId: null,
      createdAt: '2026-10-14T11:00:00.000Z'
    }
  ].map((s) => ({ ...s, priorityScore: calculatePriorityScore(s).score }));

  const devices = [
    {
      id: 'TS-DN-2026-001',
      type: 'Laptop',
      brand: 'Dell',
      model: 'Latitude 5400',
      serialNumber: 'DL-5400-AMATA-01',
      donorName: 'Công ty TNHH Điện tử Amata Việt Nam',
      donorType: 'Doanh nghiệp KCN',
      donorZone: 'KCN Amata, Biên Hòa',
      donorContact: 'esg@amata-vn.example.com',
      weightKg: 2.1,
      status: 'delivered',
      grade: 'A',
      badge: 'TEM XANH',
      hardware: {
        cpu: 'Intel Core i5-8365U',
        cpuPass: true,
        ramGb: 8,
        storageType: 'SSD',
        storageGb: 256,
        diskHealth: 'Good',
        batteryWear: 18,
        mainboardOk: true,
        screenOk: true
      },
      nist: d1Nist,
      refurbishment: {
        upgraded: false,
        notes: 'Vệ sinh công nghiệp, đạt chuẩn Hạng A ngay sau kiểm định.',
        updatedAt: '2026-09-03T10:00:00.000Z'
      },
      softwareQa: {
        osInstalled: true,
        onlineLearningApps: true,
        safeBrowser: true,
        openOffice: true,
        antivirus: true,
        stressTest12h: true,
        completedAt: '2026-09-04T09:00:00.000Z'
      },
      handover: {
        handoverId: 'BB-DN-2026-001',
        studentId: 'HS-DN-001',
        studentName: 'Nguyễn Minh Khang',
        school: 'Trường THCS Lộc Tấn',
        district: 'Lộc Ninh',
        deliveredAt: '2026-09-05T08:30:00.000Z',
        verifiedBy: 'Trường ĐH Công nghệ Đồng Nai (DNTU) & UB MTTQ'
      },
      history: [
        { step: 1, title: 'Tiếp nhận & Cấp mã QR', time: '2026-09-01T08:00:00.000Z', detail: 'Tiếp nhận từ KCN Amata, Biên Hòa.' },
        { step: 2, title: 'Kiểm tra & Xóa dữ liệu NIST SP 800-88', time: '2026-09-02T09:15:00.000Z', detail: `Xóa cấp độ Purge qua LAN PXE. SHA-256: ${d1Nist.sha256.slice(0, 16)}... Phân hạng A (Tem Xanh).` },
        { step: 3, title: 'Phục hồi & Vệ sinh phần cứng', time: '2026-09-03T10:00:00.000Z', detail: 'Đạt chuẩn RAM 8GB, SSD 256GB, pin chai 18%.' },
        { step: 4, title: 'Cài đặt phần mềm giáo dục & Test 12h', time: '2026-09-04T09:00:00.000Z', detail: 'Hoàn tất bộ học trực tuyến, trình duyệt an toàn, diệt virus & test tải 12 giờ.' },
        { step: 5, title: 'Khớp nối hồ sơ học sinh', time: '2026-09-04T15:00:00.000Z', detail: 'Khớp nối tự động với em Nguyễn Minh Khang (THCS Lộc Tấn).' },
        { step: 6, title: 'Bàn giao & Ghi nhận Cổng Minh bạch', time: '2026-09-05T08:30:00.000Z', detail: 'Đã bàn giao trực tiếp ngày 05/09/2026. Chống thương mại hóa.' }
      ],
      createdAt: '2026-09-01T08:00:00.000Z'
    },
    {
      id: 'TS-DN-2026-002',
      type: 'Laptop',
      brand: 'HP',
      model: 'ProBook 440 G6',
      serialNumber: 'HP-440G6-BH2-09',
      donorName: 'Công ty CP Công nghiệp Biên Hòa 2',
      donorType: 'Doanh nghiệp KCN',
      donorZone: 'KCN Biên Hòa 2',
      donorContact: 'csr@bh2-ind.example.com',
      weightKg: 2.0,
      status: 'ready_to_donate',
      grade: 'A',
      badge: 'TEM XANH',
      hardware: {
        cpu: 'Intel Core i5-8265U',
        cpuPass: true,
        ramGb: 8,
        storageType: 'SSD',
        storageGb: 256,
        diskHealth: 'Good',
        batteryWear: 24,
        mainboardOk: true,
        screenOk: true
      },
      nist: d2Nist,
      refurbishment: {
        upgraded: true,
        notes: 'Nâng cấp từ 4GB lên 8GB RAM DDR4 và vệ sinh keo tản nhiệt.',
        updatedAt: '2026-09-12T11:00:00.000Z'
      },
      softwareQa: {
        osInstalled: true,
        onlineLearningApps: true,
        safeBrowser: true,
        openOffice: true,
        antivirus: true,
        stressTest12h: true,
        completedAt: '2026-09-13T10:00:00.000Z'
      },
      handover: null,
      history: [
        { step: 1, title: 'Tiếp nhận & Cấp mã QR', time: '2026-09-09T09:00:00.000Z', detail: 'Tiếp nhận từ KCN Biên Hòa 2.' },
        { step: 2, title: 'Kiểm tra & Xóa dữ liệu NIST SP 800-88', time: '2026-09-10T14:20:00.000Z', detail: 'Đồng bộ từ USB Tự hành TECHSHARE_LOGS. Đạt chuẩn NIST Clear.' },
        { step: 3, title: 'Phục hồi & Nâng cấp phần cứng', time: '2026-09-12T11:00:00.000Z', detail: 'Nâng cấp RAM lên 8GB, chuyển từ Hạng B lên Hạng A.' },
        { step: 4, title: 'Cài đặt phần mềm giáo dục & Test 12h', time: '2026-09-13T10:00:00.000Z', detail: 'Sẵn sàng khớp nối trao tặng học sinh.' }
      ],
      createdAt: '2026-09-09T09:00:00.000Z'
    },
    {
      id: 'TS-DN-2026-003',
      type: 'Desktop',
      brand: 'Lenovo',
      model: 'ThinkCentre M720s',
      serialNumber: 'LN-M720-LT-14',
      donorName: 'Công ty TNHH Logistics Long Thành',
      donorType: 'Doanh nghiệp KCN',
      donorZone: 'KCN Long Thành',
      donorContact: 'it@lt-logistics.example.com',
      weightKg: 5.2,
      status: 'lab_upgrade',
      grade: 'B',
      badge: 'TEM VÀNG',
      hardware: {
        cpu: 'Intel Core i3-8100',
        cpuPass: true,
        ramGb: 4,
        storageType: 'HDD',
        storageGb: 500,
        diskHealth: 'Good',
        batteryWear: 0,
        mainboardOk: true,
        screenOk: true
      },
      nist: d3Nist,
      refurbishment: {
        upgraded: false,
        notes: 'Cần nâng cấp RAM lên 8GB và thay HDD 500GB sang SSD >= 128GB.',
        updatedAt: null
      },
      softwareQa: {
        osInstalled: false,
        onlineLearningApps: false,
        safeBrowser: false,
        openOffice: false,
        antivirus: false,
        stressTest12h: false,
        completedAt: null
      },
      handover: null,
      history: [
        { step: 1, title: 'Tiếp nhận & Cấp mã QR', time: '2026-10-04T08:15:00.000Z', detail: 'Tiếp nhận từ KCN Long Thành.' },
        { step: 2, title: 'Kiểm tra & Xóa dữ liệu NIST SP 800-88', time: '2026-10-05T10:30:00.000Z', detail: 'Phân loại Hạng B (Tem Vàng) -> Chuyển phòng Lab nâng cấp RAM/SSD.' }
      ],
      createdAt: '2026-10-04T08:15:00.000Z'
    },
    {
      id: 'TS-DN-2026-004',
      type: 'Laptop',
      brand: 'Dell',
      model: 'Inspiron 3501',
      serialNumber: 'DL-3501-DNTU-04',
      donorName: 'Trường Đại học Công nghệ Đồng Nai (DNTU)',
      donorType: 'Trường học / Tổ chức',
      donorZone: 'TP. Biên Hòa',
      donorContact: 'clb.ai@dntu.edu.vn',
      weightKg: 1.9,
      status: 'ready_to_donate',
      grade: 'A',
      badge: 'TEM XANH',
      hardware: {
        cpu: 'Intel Core i7-1065G7',
        cpuPass: true,
        ramGb: 16,
        storageType: 'SSD',
        storageGb: 512,
        diskHealth: 'Good',
        batteryWear: 15,
        mainboardOk: true,
        screenOk: true
      },
      nist: d4Nist,
      refurbishment: {
        upgraded: false,
        notes: 'Cấu hình mạnh, đạt chuẩn Hạng A.',
        updatedAt: '2026-10-12T17:00:00.000Z'
      },
      softwareQa: {
        osInstalled: true,
        onlineLearningApps: true,
        safeBrowser: true,
        openOffice: true,
        antivirus: true,
        stressTest12h: true,
        completedAt: '2026-10-13T08:00:00.000Z'
      },
      handover: null,
      history: [
        { step: 1, title: 'Tiếp nhận & Cấp mã QR', time: '2026-10-11T08:00:00.000Z', detail: 'Tiếp nhận từ Trường ĐH Công nghệ Đồng Nai (DNTU).' },
        { step: 2, title: 'Kiểm tra & Xóa dữ liệu NIST SP 800-88', time: '2026-10-12T16:00:00.000Z', detail: 'Xóa cấp độ Purge hoàn tất. Phân hạng A (Tem Xanh).' },
        { step: 4, title: 'Cài đặt phần mềm giáo dục & Test 12h', time: '2026-10-13T08:00:00.000Z', detail: 'Sẵn sàng trao tặng.' }
      ],
      createdAt: '2026-10-11T08:00:00.000Z'
    },
    {
      id: 'TS-DN-2026-005',
      type: 'Laptop',
      brand: 'Asus',
      model: 'VivoBook A512',
      serialNumber: 'AS-A512-CN-05',
      donorName: 'Nguyễn Văn Minh (Cá nhân)',
      donorType: 'Cá nhân',
      donorZone: 'Huyện Trảng Bom',
      donorContact: '0909123456',
      weightKg: 1.8,
      status: 'received',
      grade: null,
      badge: null,
      hardware: null,
      nist: null,
      refurbishment: null,
      softwareQa: null,
      handover: null,
      history: [
        { step: 1, title: 'Tiếp nhận & Cấp mã QR', time: now, detail: 'Chờ kết nối Trạm Master LAN PXE hoặc USB Tự hành để kiểm định & xóa NIST.' }
      ],
      createdAt: now
    }
  ];

  return {
    meta: {
      siteId: process.env.SITE_ID || 'DN',
      nextDeviceSeq: 6,
      nextStudentSeq: 5,
      nextHandoverSeq: 2
    },
    devices,
    students
  };
}

let cache = null;

function loadDb() {
  if (cache) return cache;
  ensureDir();
  if (!fs.existsSync(DB_PATH)) {
    cache = createSeedData();
    saveDb(cache);
    return cache;
  }
  const raw = fs.readFileSync(DB_PATH, 'utf-8');
  cache = JSON.parse(raw);
  return cache;
}

function saveDb(data) {
  ensureDir();
  cache = data;
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpPath, DB_PATH);
}

module.exports = {
  loadDb,
  saveDb,
  DB_PATH
};
