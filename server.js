const http = require('http');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const { Server } = require('socket.io');
const QRCode = require('qrcode');
const multer = require('multer');

const { loadDb, saveDb } = require('./src/db');
const { validateFailsafe, classifyHardware, generateNistHash } = require('./src/classifier');
const { calculatePriorityScore, runAutoMatching } = require('./src/matching');
const { generateNistCertificatePdf, generateHandoverPdf } = require('./src/pdfGenerator');

const PORT = Number(process.env.PORT || 3000);
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'techshare123';
const AGENT_KEY = process.env.AGENT_KEY || 'techshare-agent-2026';

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

app.use(express.json({ limit: '2mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Token quản trị đơn giản trong RAM (mặc định có thể bật/tắt tùy môi trường)
const validTokens = new Set();

function requireAdmin(req, res, next) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  if (!token || !validTokens.has(token)) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập Quản trị viên / Kỹ thuật viên để thực hiện thao tác này.' });
  }
  next();
}

function getBaseUrl(req) {
  return `${req.protocol}://${req.get('host')}`;
}

function nextDeviceId(db) {
  const seq = db.meta.nextDeviceSeq++;
  const site = db.meta.siteId || 'DN';
  return `TS-${site}-2026-${String(seq).padStart(3, '0')}`;
}

function nextStudentId(db) {
  const seq = db.meta.nextStudentSeq++;
  return `HS-DN-${String(seq).padStart(3, '0')}`;
}

function nextHandoverId(db) {
  const seq = db.meta.nextHandoverSeq++;
  return `BB-DN-2026-${String(seq).padStart(3, '0')}`;
}

// Trang tra cứu công khai khi quét mã QR trên thân máy
app.get('/device/:id', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'device.html'));
});

// ==================== AUTH ====================
app.post('/api/auth/login', (req, res) => {
  const { password } = req.body || {};
  if (password !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Mật khẩu không chính xác.' });
  }
  const token = crypto.randomBytes(24).toString('hex');
  validTokens.add(token);
  res.json({ token, role: 'admin', message: 'Đăng nhập thành công' });
});

app.get('/api/auth/status', (req, res) => {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  res.json({ authenticated: Boolean(token && validTokens.has(token)) });
});

// ==================== PUBLIC TRANSPARENCY ====================
app.get('/api/public/summary', (req, res) => {
  const db = loadDb();
  const devices = db.devices;
  const students = db.students;

  const gradeCounts = { A: 0, B: 0, C: 0, pending: 0 };
  const districtCounts = {};
  let totalWeightKg = 0;
  let deliveredCount = 0;
  let readyCount = 0;
  let nistCertifiedCount = 0;

  for (const d of devices) {
    if (d.grade === 'A') gradeCounts.A++;
    else if (d.grade === 'B') gradeCounts.B++;
    else if (d.grade === 'C') gradeCounts.C++;
    else gradeCounts.pending++;

    if (d.grade !== 'C') totalWeightKg += Number(d.weightKg || 2.0);
    if (d.status === 'delivered') deliveredCount++;
    if (d.status === 'ready_to_donate') readyCount++;
    if (d.nist && d.nist.sha256) nistCertifiedCount++;

    if (d.handover && d.handover.district) {
      districtCounts[d.handover.district] = (districtCounts[d.handover.district] || 0) + 1;
    }
  }

  for (const s of students) {
    if (!districtCounts[s.district]) districtCounts[s.district] = 0;
    if (s.status !== 'delivered') {
      districtCounts[s.district] += 1;
    }
  }

  res.json({
    kpis: {
      totalDevices: devices.length,
      deliveredCount,
      readyCount,
      nistCertifiedCount,
      totalStudents: students.length,
      ewasteSavedKg: Number(totalWeightKg.toFixed(1)),
      co2SavedKg: Number((totalWeightKg * 42).toFixed(1))
    },
    gradeCounts,
    districtCounts
  });
});

// ==================== DEVICES & DONOR PORTAL ====================
app.get('/api/devices', (req, res) => {
  const db = loadDb();
  res.json(db.devices);
});

app.get('/api/devices/:id', (req, res) => {
  const db = loadDb();
  const device = db.devices.find((d) => d.id.toLowerCase() === req.params.id.toLowerCase());
  if (!device) return res.status(404).json({ error: 'Không tìm thấy thiết bị.' });
  res.json(device);
});

app.get('/api/devices/:id/qr', async (req, res) => {
  try {
    const qrUrl = `${getBaseUrl(req)}/device/${encodeURIComponent(req.params.id)}`;
    const pngBuffer = await QRCode.toBuffer(qrUrl, { width: 320, margin: 2 });
    res.setHeader('Content-Type', 'image/png');
    res.send(pngBuffer);
  } catch (err) {
    res.status(500).json({ error: 'Không thể tạo mã QR.' });
  }
});

// Bước 1: Tiếp nhận & Cấp mã QR (Công khai cho doanh nghiệp / cá nhân đăng ký)
app.post('/api/devices', async (req, res) => {
  const db = loadDb();
  const body = req.body || {};
  if (!body.brand || !body.model || !body.donorName) {
    return res.status(400).json({ error: 'Vui lòng nhập đầy đủ Hãng, Model và Tên đơn vị/cá nhân quyên góp.' });
  }

  const id = nextDeviceId(db);
  const now = new Date().toISOString();
  const device = {
    id,
    type: body.type || 'Laptop',
    brand: String(body.brand).trim(),
    model: String(body.model).trim(),
    serialNumber: String(body.serialNumber || `SN-${id}`).trim(),
    donorName: String(body.donorName).trim(),
    donorType: body.donorType || 'Doanh nghiệp KCN',
    donorZone: String(body.donorZone || 'KCN Biên Hòa, Đồng Nai').trim(),
    donorContact: String(body.donorContact || '').trim(),
    weightKg: Number(body.weightKg || (body.type === 'Desktop' ? 5.0 : 2.0)),
    status: 'received',
    grade: null,
    badge: null,
    hardware: null,
    nist: null,
    refurbishment: null,
    softwareQa: null,
    handover: null,
    history: [
      {
        step: 1,
        title: 'Tiếp nhận & Cấp mã QR',
        time: now,
        detail: `Đăng ký quyên góp từ ${body.donorName} (${body.donorZone || 'Đồng Nai'}). Đã cấp mã định danh ${id}.`
      }
    ],
    createdAt: now
  };

  db.devices.unshift(device);
  saveDb(db);

  const qrUrl = `${getBaseUrl(req)}/device/${id}`;
  const qrDataUrl = await QRCode.toDataURL(qrUrl, { width: 260, margin: 2 });

  io.emit('db:updated', { type: 'device_created', deviceId: id });
  res.status(201).json({ device, qrUrl, qrDataUrl });
});

// ==================== BƯỚC 2B: ĐỒNG BỘ LOG USB TỰ HÀNH ====================
app.get('/api/usb/sample', (req, res) => {
  const sample = {
    source: 'TECHSHARE_USB_AUTO_WIPE_V2',
    volumeLabel: 'TECHSHARE_LOGS',
    exportedAt: new Date().toISOString(),
    records: [
      {
        deviceId: 'TS-DN-2026-005',
        mode: 'USB_AUTO',
        method: 'Purge (NVMe Cryptographic Erase)',
        technician: 'USB Tự hành #01 - Đội Lưu động DNTU',
        disks: [
          { mount: 'X:', type: 'RAMDISK', label: 'WinPE_RAM' },
          { mount: 'E:', type: 'USB', label: 'TECHSHARE_LOGS' },
          { mount: 'C:', type: 'FIXED_NVME', label: 'Internal_SSD_256GB' }
        ],
        nistSuccess: true,
        hardware: {
          cpu: 'Intel Core i5-1035G1',
          cpuPass: true,
          ramGb: 8,
          storageType: 'SSD',
          storageGb: 256,
          diskHealth: 'Good',
          batteryWear: 22,
          mainboardOk: true,
          screenOk: true
        }
      }
    ]
  };
  res.setHeader('Content-Disposition', 'attachment; filename="TECHSHARE_LOGS_sample.json"');
  res.json(sample);
});

app.post('/api/usb/import', requireAdmin, upload.array('logs', 20), (req, res) => {
  const db = loadDb();
  const results = [];

  const files = req.files || [];
  if (files.length === 0) {
    return res.status(400).json({ error: 'Vui lòng chọn ít nhất 1 file JSON từ thư mục TECHSHARE_LOGS trên USB.' });
  }

  for (const file of files) {
    try {
      const parsed = JSON.parse(file.buffer.toString('utf-8'));
      const records = Array.isArray(parsed.records) ? parsed.records : [parsed];

      for (const rec of records) {
        const failsafe = validateFailsafe(rec.disks || [{ mount: 'C:', type: 'FIXED_SSD', label: 'Internal' }]);
        const nistSuccess = Boolean(rec.nistSuccess !== false && failsafe.passed);
        const cls = classifyHardware(rec.hardware || {}, nistSuccess);
        const now = new Date().toISOString();

        let device = db.devices.find((d) => d.id === rec.deviceId);
        if (!device) {
          const newId = rec.deviceId || nextDeviceId(db);
          device = {
            id: newId,
            type: rec.type || 'Laptop',
            brand: rec.brand || 'Thiết bị USB',
            model: rec.model || 'Đồng bộ ngoại tuyến',
            serialNumber: rec.serialNumber || `SN-${newId}`,
            donorName: rec.donorName || 'Tiếp nhận lưu động (USB)',
            donorType: 'Cá nhân / Điểm lẻ',
            donorZone: 'Đồng Nai',
            weightKg: 2.0,
            status: 'received',
            history: [{ step: 1, title: 'Tiếp nhận lưu động', time: now, detail: 'Đồng bộ từ phân vùng TECHSHARE_LOGS.' }],
            createdAt: now
          };
          db.devices.unshift(device);
        }

        const nistPayload = {
          deviceId: device.id,
          standard: 'NIST SP 800-88 Rev.1',
          method: rec.method || 'Clear (0x00 Full Pass)',
          mode: 'USB_AUTO',
          wipedAt: rec.wipedAt || now,
          technician: rec.technician || 'Trạm USB Tự hành TechShare',
          failsafePassed: failsafe.passed,
          protectedVolumes: failsafe.protectedDisks.map((d) => `${d.mount} (${d.label})`),
          targetDisk: failsafe.targetDisks.map((d) => `${d.mount} ${d.label}`).join(', ')
        };
        nistPayload.sha256 = generateNistHash(nistPayload);

        device.hardware = rec.hardware || {};
        device.nist = nistPayload;
        device.grade = cls.grade;
        device.badge = cls.badge;
        device.status = cls.nextStatus;
        device.refurbishment = device.refurbishment || { upgraded: false, notes: cls.upgradeNotes.join('; ') || cls.action };
        device.history.push({
          step: 2,
          title: 'Đồng bộ USB Tự hành & Xóa NIST SP 800-88',
          time: now,
          detail: `Failsafe: Đạt. SHA-256: ${nistPayload.sha256.slice(0, 16)}... Kết quả: Hạng ${cls.grade} (${cls.badge}) — ${cls.action}.`
        });

        results.push({ deviceId: device.id, grade: cls.grade, badge: cls.badge, sha256: nistPayload.sha256 });
      }
    } catch (e) {
      results.push({ file: file.originalname, error: 'File JSON không đúng định dạng.' });
    }
  }

  saveDb(db);
  io.emit('db:updated', { type: 'usb_imported' });
  res.json({ imported: results.length, results });
});

// ==================== BƯỚC 3 & 4: LAB NÂNG CẤP & QA 12H ====================
app.post('/api/devices/:id/upgrade', requireAdmin, (req, res) => {
  const db = loadDb();
  const device = db.devices.find((d) => d.id === req.params.id);
  if (!device) return res.status(404).json({ error: 'Không tìm thấy thiết bị.' });

  const { ramGb, storageType, storageGb, batteryWear, notes } = req.body || {};
  device.hardware = {
    ...(device.hardware || { cpu: 'Intel Core i5', cpuPass: true, mainboardOk: true, screenOk: true, diskHealth: 'Good' }),
    ramGb: Number(ramGb || 8),
    storageType: storageType || 'SSD',
    storageGb: Number(storageGb || 256),
    batteryWear: Number(batteryWear ?? 15)
  };

  const cls = classifyHardware(device.hardware, true);
  const now = new Date().toISOString();
  device.grade = cls.grade;
  device.badge = cls.badge;
  device.status = cls.grade === 'A' ? 'software_qa' : cls.nextStatus;
  device.refurbishment = {
    upgraded: true,
    notes: notes || `Đã nâng cấp RAM ${device.hardware.ramGb}GB, ${device.hardware.storageType} ${device.hardware.storageGb}GB, Pin chai ${device.hardware.batteryWear}%.`,
    updatedAt: now
  };
  device.history.push({
    step: 3,
    title: 'Phục hồi & Nâng cấp phần cứng (Phòng Lab)',
    time: now,
    detail: `${device.refurbishment.notes} -> Đánh giá lại: Hạng ${cls.grade} (${cls.badge}).`
  });

  saveDb(db);
  io.emit('db:updated', { type: 'device_upgraded', deviceId: device.id });
  res.json({ device, classification: cls });
});

app.post('/api/devices/:id/qa', requireAdmin, (req, res) => {
  const db = loadDb();
  const device = db.devices.find((d) => d.id === req.params.id);
  if (!device) return res.status(404).json({ error: 'Không tìm thấy thiết bị.' });

  const qa = req.body || {};
  const allPassed = Boolean(
    qa.osInstalled &&
    qa.onlineLearningApps &&
    qa.safeBrowser &&
    qa.openOffice &&
    qa.antivirus &&
    qa.stressTest12h
  );
  const now = new Date().toISOString();

  device.softwareQa = {
    osInstalled: Boolean(qa.osInstalled),
    onlineLearningApps: Boolean(qa.onlineLearningApps),
    safeBrowser: Boolean(qa.safeBrowser),
    openOffice: Boolean(qa.openOffice),
    antivirus: Boolean(qa.antivirus),
    stressTest12h: Boolean(qa.stressTest12h),
    completedAt: allPassed ? now : null
  };

  if (allPassed && device.grade === 'A') {
    device.status = 'ready_to_donate';
    device.history.push({
      step: 4,
      title: 'Cài đặt phần mềm giáo dục & Kiểm thử tải 12h',
      time: now,
      detail: 'Hoàn tất 6/6 hạng mục cài đặt & stress-test 12 giờ liên tục. Thiết bị sẵn sàng khớp nối trao tặng.'
    });
  }

  saveDb(db);
  io.emit('db:updated', { type: 'device_qa', deviceId: device.id });
  res.json({ device, allPassed });
});

// ==================== BƯỚC 5 & 6: STUDENTS, MATCHING & HANDOVER ====================
app.get('/api/students', (req, res) => {
  const db = loadDb();
  res.json(db.students);
});

app.post('/api/students', requireAdmin, (req, res) => {
  const db = loadDb();
  const b = req.body || {};
  if (!b.fullName || !b.school || !b.district) {
    return res.status(400).json({ error: 'Vui lòng nhập Họ tên, Trường học và Huyện/TP.' });
  }
  const student = {
    id: nextStudentId(db),
    fullName: String(b.fullName).trim(),
    school: String(b.school).trim(),
    district: String(b.district).trim(),
    gradeLevel: b.gradeLevel || 'THCS',
    category: b.category || 'Hộ nghèo',
    hasDevice: Boolean(b.hasDevice === true),
    verifiedBy: b.verifiedBy || 'Tỉnh đoàn Đồng Nai & Sở GD&ĐT',
    status: 'pending',
    matchedDeviceId: null,
    createdAt: new Date().toISOString()
  };
  student.priorityScore = calculatePriorityScore(student).score;
  db.students.unshift(student);
  saveDb(db);
  io.emit('db:updated', { type: 'student_created' });
  res.status(201).json(student);
});

app.post('/api/students/:id/approve', requireAdmin, (req, res) => {
  const db = loadDb();
  const student = db.students.find((s) => s.id === req.params.id);
  if (!student) return res.status(404).json({ error: 'Không tìm thấy hồ sơ học sinh.' });
  student.status = 'approved';
  saveDb(db);
  io.emit('db:updated', { type: 'student_approved' });
  res.json(student);
});

app.post('/api/matching/run', requireAdmin, (req, res) => {
  const db = loadDb();
  const proposals = runAutoMatching(db.devices, db.students);
  res.json({ proposals });
});

app.post('/api/matching/confirm', requireAdmin, (req, res) => {
  const db = loadDb();
  const { studentId, deviceId, verifiedBy } = req.body || {};
  const student = db.students.find((s) => s.id === studentId);
  const device = db.devices.find((d) => d.id === deviceId);

  if (!student || !device) {
    return res.status(404).json({ error: 'Không tìm thấy học sinh hoặc thiết bị.' });
  }
  if (device.status !== 'ready_to_donate') {
    return res.status(400).json({ error: 'Thiết bị chưa ở trạng thái Sẵn sàng trao tặng (Hạng A + QA 12h).' });
  }

  const now = new Date().toISOString();
  const handoverId = nextHandoverId(db);

  student.status = 'delivered';
  student.matchedDeviceId = device.id;

  device.status = 'delivered';
  device.handover = {
    handoverId,
    studentId: student.id,
    studentName: student.fullName,
    school: student.school,
    district: student.district,
    deliveredAt: now,
    verifiedBy: verifiedBy || student.verifiedBy || 'Tỉnh đoàn Đồng Nai & DNTU'
  };

  device.history.push(
    {
      step: 5,
      title: 'Khớp nối hồ sơ học sinh (Matching Engine)',
      time: now,
      detail: `Ghép nối với em ${student.fullName} (${student.school}, ${student.district}) — Điểm ưu tiên ${student.priorityScore}/100.`
    },
    {
      step: 6,
      title: 'Bàn giao & Ghi nhận Cổng Minh bạch',
      time: now,
      detail: `Lập biên bản ${handoverId}. Thiết bị đã được bàn giao và gắn dấu xác thực chống thương mại hóa.`
    }
  );

  saveDb(db);
  io.emit('db:updated', { type: 'handover_confirmed', deviceId: device.id });
  res.json({ device, student, handoverId });
});

// ==================== ESG / CSR & PDF EXPORTS ====================
app.get('/api/esg/report', (req, res) => {
  const db = loadDb();
  const byDonor = {};

  for (const d of db.devices) {
    const key = d.donorName;
    if (!byDonor[key]) {
      byDonor[key] = {
        donorName: d.donorName,
        donorType: d.donorType,
        donorZone: d.donorZone,
        totalDevices: 0,
        nistCertified: 0,
        delivered: 0,
        ewasteKg: 0,
        co2Kg: 0,
        devices: []
      };
    }
    const g = byDonor[key];
    g.totalDevices++;
    if (d.nist && d.nist.sha256) g.nistCertified++;
    if (d.status === 'delivered') g.delivered++;
    if (d.grade !== 'C') {
      const w = Number(d.weightKg || 2.0);
      g.ewasteKg = Number((g.ewasteKg + w).toFixed(1));
      g.co2Kg = Number((g.co2Kg + w * 42).toFixed(1));
    }
    g.devices.push({
      id: d.id,
      name: `${d.brand} ${d.model}`,
      grade: d.grade,
      status: d.status,
      hasCert: Boolean(d.nist && d.nist.sha256),
      sha256: d.nist?.sha256 || null
    });
  }

  res.json(Object.values(byDonor));
});

app.get('/api/devices/:id/certificate.pdf', async (req, res) => {
  const db = loadDb();
  const device = db.devices.find((d) => d.id === req.params.id);
  if (!device || !device.nist) {
    return res.status(404).send('Thiết bị chưa có Chứng nhận xóa dữ liệu NIST SP 800-88.');
  }
  await generateNistCertificatePdf(device, getBaseUrl(req), res);
});

app.get('/api/devices/:id/handover.pdf', async (req, res) => {
  const db = loadDb();
  const device = db.devices.find((d) => d.id === req.params.id);
  if (!device || !device.handover) {
    return res.status(404).send('Thiết bị chưa được bàn giao cho học sinh.');
  }
  await generateHandoverPdf(device, getBaseUrl(req), res);
});

// ==================== SOCKET.IO: PHƯƠNG ÁN A (LAN PXE MASTER HUB) ====================
const onlineAgents = new Map();

function broadcastAgents() {
  io.emit('master:agents', Array.from(onlineAgents.values()));
}

io.on('connection', (socket) => {
  socket.emit('master:agents', Array.from(onlineAgents.values()));

  // Agent WinPE kết nối vào trạm Master
  socket.on('agent:register', (payload = {}) => {
    if (payload.agentKey && payload.agentKey !== AGENT_KEY) {
      socket.emit('agent:error', { message: 'Sai AGENT_KEY xác thực Trạm Master.' });
      return;
    }
    const pin = String(Math.floor(100000 + Math.random() * 900000));
    const agentInfo = {
      socketId: socket.id,
      pin,
      hostname: payload.hostname || `WINPE-PXE-${pin.slice(-3)}`,
      ip: payload.ip || `192.168.10.${Math.floor(10 + Math.random() * 200)}`,
      mode: 'LAN_PXE',
      status: 'ONLINE_WAITING',
      progress: 0,
      stage: 'Chờ lệnh 1-Click từ Trạm Master',
      assignedDeviceId: null,
      connectedAt: new Date().toISOString()
    };
    onlineAgents.set(socket.id, agentInfo);
    socket.emit('agent:registered', agentInfo);
    broadcastAgents();
  });

  // Trạm Master gửi lệnh 1-Click Chẩn đoán & Xóa NIST
  socket.on('master:start-wipe', ({ socketId, deviceId, method, token }) => {
    if (!token || !validTokens.has(token)) {
      socket.emit('master:error', { message: 'Cần đăng nhập quản trị để phát lệnh 1-Click.' });
      return;
    }
    const agent = onlineAgents.get(socketId);
    if (!agent) return;
    agent.assignedDeviceId = deviceId;
    agent.status = 'WIPING';
    agent.progress = 5;
    agent.stage = 'Đang kích hoạt Bộ lọc Failsafe & Xóa NIST SP 800-88...';
    broadcastAgents();

    io.to(socketId).emit('agent:command', {
      command: 'START_DIAGNOSTIC_AND_WIPE',
      deviceId,
      method: method || 'Purge (NVMe Cryptographic Erase)'
    });
  });

  // Agent truyền tiến độ % thời gian thực về Master
  socket.on('agent:progress', ({ progress, stage, log }) => {
    const agent = onlineAgents.get(socket.id);
    if (!agent) return;
    agent.progress = progress;
    agent.stage = stage;
    broadcastAgents();
    io.emit('master:progress', { socketId: socket.id, pin: agent.pin, deviceId: agent.assignedDeviceId, progress, stage, log });
  });

  // Agent hoàn tất và gửi kết quả chẩn đoán + xóa NIST
  socket.on('agent:complete', (report = {}) => {
    const agent = onlineAgents.get(socket.id);
    if (!agent) return;

    const db = loadDb();
    const device = db.devices.find((d) => d.id === (report.deviceId || agent.assignedDeviceId));
    const failsafe = validateFailsafe(report.disks || []);
    const nistSuccess = Boolean(report.nistSuccess !== false && failsafe.passed);
    const cls = classifyHardware(report.hardware || {}, nistSuccess);
    const now = new Date().toISOString();

    const nistPayload = {
      deviceId: device ? device.id : 'UNASSIGNED',
      standard: 'NIST SP 800-88 Rev.1',
      method: report.method || 'Purge (NVMe Cryptographic Erase)',
      mode: 'LAN_PXE',
      wipedAt: now,
      technician: `Master LAN PXE (${agent.hostname})`,
      failsafePassed: failsafe.passed,
      protectedVolumes: failsafe.protectedDisks.map((d) => `${d.mount} (${d.label})`),
      targetDisk: failsafe.targetDisks.map((d) => `${d.mount} ${d.label}`).join(', ')
    };
    nistPayload.sha256 = generateNistHash(nistPayload);

    if (device) {
      device.hardware = report.hardware || {};
      device.nist = nistPayload;
      device.grade = cls.grade;
      device.badge = cls.badge;
      device.status = cls.nextStatus;
      device.refurbishment = device.refurbishment || { upgraded: false, notes: cls.upgradeNotes.join('; ') || cls.action };
      device.history.push({
        step: 2,
        title: 'Kiểm tra & Xóa dữ liệu NIST SP 800-88 (LAN PXE)',
        time: now,
        detail: `Failsafe: Đạt. SHA-256: ${nistPayload.sha256.slice(0, 16)}... Phân hạng ${cls.grade} (${cls.badge}) — ${cls.action}.`
      });
      saveDb(db);
    }

    agent.status = `COMPLETED_GRADE_${cls.grade}`;
    agent.progress = 100;
    agent.stage = `Hoàn tất: Hạng ${cls.grade} (${cls.badge})`;
    agent.lastResult = { grade: cls.grade, badge: cls.badge, sha256: nistPayload.sha256, action: cls.action };
    broadcastAgents();

    socket.emit('agent:result', agent.lastResult);
    io.emit('master:completed', { socketId: socket.id, deviceId: device?.id, result: agent.lastResult });
    io.emit('db:updated', { type: 'pxe_completed', deviceId: device?.id });
  });

  socket.on('disconnect', () => {
    if (onlineAgents.has(socket.id)) {
      onlineAgents.delete(socket.id);
      broadcastAgents();
    }
  });
});

server.listen(PORT, () => {
  console.log(`\n=============================================================`);
  console.log(`  TECHSHARE ĐỒNG NAI — NODE.JS SAAS SERVER ĐANG CHẠY`);
  console.log(`  • Nền tảng chính:       http://localhost:${PORT}`);
  console.log(`  • Giả lập Agent WinPE:  http://localhost:${PORT}/agent.html`);
  console.log(`  • Mật khẩu Quản trị:    ${ADMIN_PASSWORD}`);
  console.log(`=============================================================\n`);
});
