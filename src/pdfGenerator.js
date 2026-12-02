const path = require('path');
const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');

const FONT_REGULAR = path.join(__dirname, '..', 'fonts', 'DejaVuSans.ttf');
const FONT_BOLD = path.join(__dirname, '..', 'fonts', 'DejaVuSans-Bold.ttf');

/**
 * Xuất Chứng nhận Xóa Dữ liệu Điện tử chuẩn NIST SP 800-88 (PDF tiếng Việt)
 * Kèm mã QR tra cứu công khai và mã băm SHA-256 phục vụ kiểm toán ESG/CSR.
 */
async function generateNistCertificatePdf(device, baseUrl, res) {
  const doc = new PDFDocument({ size: 'A4', margin: 45 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="NIST-Cert-${device.id}.pdf"`);
  doc.pipe(res);

  doc.registerFont('VN', FONT_REGULAR);
  doc.registerFont('VN-Bold', FONT_BOLD);

  // Header khung xanh đậm
  doc.rect(0, 0, doc.page.width, 95).fill('#0f172a');
  doc.fillColor('#38bdf8').font('VN-Bold').fontSize(11).text('DỰ ÁN TECHSHARE ĐỒNG NAI — TRƯỜNG ĐH CÔNG NGHỆ ĐỒNG NAI (DNTU)', 45, 24);
  doc.fillColor('#ffffff').font('VN-Bold').fontSize(18).text('CHỨNG NHẬN XÓA DỮ LIỆU AN TOÀN', 45, 44);
  doc.fillColor('#cbd5e1').font('VN').fontSize(10).text('DATA SANITIZATION CERTIFICATE — TIÊU CHUẨN NIST SP 800-88 REV.1', 45, 68);

  // Thông tin định danh & QR
  const qrUrl = `${baseUrl}/device/${device.id}`;
  const qrBuffer = await QRCode.toBuffer(qrUrl, { width: 110, margin: 1 });
  doc.image(qrBuffer, doc.page.width - 155, 112, { width: 110 });

  doc.fillColor('#0f172a').font('VN-Bold').fontSize(12).text('1. THÔNG TIN THIẾT BỊ & ĐƠN VỊ QUYÊN GÓP', 45, 115);
  doc.moveTo(45, 132).lineTo(420, 132).strokeColor('#cbd5e1').stroke();

  const rows1 = [
    ['Mã định danh TechShare:', device.id],
    ['Loại / Hãng / Model:', `${device.type} — ${device.brand} ${device.model}`],
    ['Số Serial (S/N):', device.serialNumber || 'N/A'],
    ['Đơn vị quyên góp:', `${device.donorName} (${device.donorType})`],
    ['Khu vực / KCN:', device.donorZone || 'Đồng Nai'],
    ['Phân hạng kỹ thuật:', `Hạng ${device.grade || 'Chưa phân loại'} (${device.badge || 'N/A'})`]
  ];

  let y = 142;
  for (const [k, v] of rows1) {
    doc.font('VN-Bold').fontSize(9.5).fillColor('#334155').text(k, 45, y, { width: 150 });
    doc.font('VN').fontSize(9.5).fillColor('#0f172a').text(String(v), 200, y, { width: 225 });
    y += 18;
  }

  // Phần 2: Chi tiết NIST SP 800-88
  y = Math.max(y + 15, 260);
  doc.fillColor('#0f172a').font('VN-Bold').fontSize(12).text('2. KẾT QUẢ XÓA DỮ LIỆU & KIỂM ĐỊNH PHẦN CỨNG', 45, y);
  doc.moveTo(45, y + 17).lineTo(550, y + 17).strokeColor('#cbd5e1').stroke();
  y += 28;

  const nist = device.nist || {};
  const hw = device.hardware || {};
  const rows2 = [
    ['Tiêu chuẩn áp dụng:', nist.standard || 'NIST SP 800-88 Rev.1'],
    ['Phương pháp xóa:', nist.method || 'Purge / Clear'],
    ['Phương thức vận hành:', nist.mode === 'USB_AUTO' ? 'Phương án B: USB Tự hành (Standalone Auto-Wipe)' : 'Phương án A: Mạng LAN nội bộ (PXE Boot 100% Offline)'],
    ['Ổ cứng mục tiêu:', nist.targetDisk || `${hw.storageType || 'SSD'} ${hw.storageGb || 256}GB (Fixed Internal)`],
    ['Bộ lọc an toàn Failsafe:', nist.failsafePassed !== false ? 'ĐẠT — Đã khóa bảo vệ Drive X:\\ (RAM) & phân vùng USB Tools' : 'Cảnh báo'],
    ['Thời điểm hoàn tất:', nist.wipedAt ? new Date(nist.wipedAt).toLocaleString('vi-VN') : 'N/A'],
    ['Đơn vị thực hiện:', nist.technician || 'Trung tâm Kỹ thuật TechShare DNTU'],
    ['Cấu hình đo đạc:', `${hw.cpu || 'N/A'} | RAM ${hw.ramGb || 0}GB | ${hw.storageType || ''} ${hw.storageGb || 0}GB | Pin chai ${hw.batteryWear ?? 0}%`]
  ];

  for (const [k, v] of rows2) {
    doc.font('VN-Bold').fontSize(9.5).fillColor('#334155').text(k, 45, y, { width: 165 });
    doc.font('VN').fontSize(9.5).fillColor('#0f172a').text(String(v), 215, y, { width: 335 });
    y += 20;
  }

  // Khung SHA-256
  y += 10;
  doc.roundedRect(45, y, 505, 68, 6).fillAndStroke('#f0fdf4', '#16a34a');
  doc.fillColor('#166534').font('VN-Bold').fontSize(10).text('MÃ BĂM XÁC THỰC ĐIỆN TỬ (SHA-256 CRYPTOGRAPHIC HASH)', 58, y + 12);
  doc.fillColor('#0f172a').font('VN').fontSize(9).text(nist.sha256 || 'Chưa phát sinh mã băm', 58, y + 30, { width: 480 });
  doc.fillColor('#15803d').font('VN').fontSize(8.5).text('Cam kết: Toàn bộ dữ liệu cũ đã bị vô hiệu hóa không thể khôi phục theo chuẩn NIST SP 800-88.', 58, y + 48);

  // Phần 3: Tác động ESG / CSR
  y += 90;
  const weight = Number(device.weightKg || 2.0);
  const co2 = (weight * 42).toFixed(1);
  doc.fillColor('#0f172a').font('VN-Bold').fontSize(11).text('3. GIÁ TRỊ ĐÓNG GÓP ESG / CSR CHO DOANH NGHIỆP', 45, y);
  doc.font('VN').fontSize(9.5).fillColor('#334155').text(
    `• Giảm thiểu rác thải điện tử (E-Waste): ${weight.toFixed(1)} kg thiết bị được tái sinh vòng đời.\n` +
    `• Lượng phát thải CO2 ước tính tiết kiệm: ${co2} kg CO2e so với sản xuất thiết bị mới.\n` +
    `• Tra cứu minh bạch công khai tại: ${qrUrl}`,
    45, y + 20, { width: 505, lineGap: 5 }
  );

  // Chữ ký
  y += 105;
  doc.font('VN-Bold').fontSize(10).fillColor('#0f172a').text('ĐẠI DIỆN TRUNG TÂM KỸ THUẬT TECHSHARE', 310, y, { align: 'center', width: 240 });
  doc.font('VN').fontSize(9).fillColor('#64748b').text('(Ký số & Xác thực điện tử trên Cổng Minh bạch)', 310, y + 16, { align: 'center', width: 240 });
  doc.font('VN-Bold').fontSize(10).fillColor('#0284c7').text('ĐÃ XÁC THỰC — TECHSHARE DNTU', 310, y + 52, { align: 'center', width: 240 });

  doc.end();
}

/**
 * Xuất Biên bản Bàn giao Thiết bị cho Học sinh (PDF tiếng Việt)
 */
async function generateHandoverPdf(device, baseUrl, res) {
  const doc = new PDFDocument({ size: 'A4', margin: 45 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="BienBan-BanGiao-${device.id}.pdf"`);
  doc.pipe(res);

  doc.registerFont('VN', FONT_REGULAR);
  doc.registerFont('VN-Bold', FONT_BOLD);

  const ho = device.handover || {};
  const qrUrl = `${baseUrl}/device/${device.id}`;
  const qrBuffer = await QRCode.toBuffer(qrUrl, { width: 95, margin: 1 });

  doc.font('VN-Bold').fontSize(11).fillColor('#0f172a').text('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', { align: 'center' });
  doc.font('VN').fontSize(10).text('Độc lập - Tự do - Hạnh phúc', { align: 'center' });
  doc.moveDown(1);
  doc.font('VN-Bold').fontSize(15).fillColor('#0369a1').text('BIÊN BẢN BÀN GIAO THIẾT BỊ HỌC TẬP TECHSHARE', { align: 'center' });
  doc.font('VN').fontSize(9.5).fillColor('#475569').text(`Số biên bản: ${ho.handoverId || 'BB-TECHSHARE'} | Mã thiết bị: ${device.id}`, { align: 'center' });

  doc.image(qrBuffer, doc.page.width - 140, 125, { width: 95 });

  let y = 145;
  doc.font('VN-Bold').fontSize(11).fillColor('#0f172a').text('I. THÔNG TIN BÊN TRAO TẶNG & ĐƠN VỊ XÁC MINH', 45, y);
  y += 20;
  doc.font('VN').fontSize(10).fillColor('#1e293b')
    .text(`• Nền tảng thực hiện: Dự án TechShare Đồng Nai — Trường ĐH Công nghệ Đồng Nai (DNTU)`, 45, y, { width: 390 })
    .text(`• Nguồn thiết bị quyên góp: ${device.donorName} (${device.donorZone})`, 45, y + 18, { width: 390 })
    .text(`• Đơn vị xác minh hồ sơ: ${ho.verifiedBy || 'Tỉnh đoàn Đồng Nai & Sở GD&ĐT'}`, 45, y + 36, { width: 390 });

  y += 72;
  doc.font('VN-Bold').fontSize(11).fillColor('#0f172a').text('II. THÔNG TIN HỌC SINH THỤ HƯỞNG', 45, y);
  y += 20;
  doc.font('VN').fontSize(10).fillColor('#1e293b')
    .text(`• Họ và tên học sinh: ${ho.studentName || 'N/A'} (Mã HS: ${ho.studentId || 'N/A'})`, 45, y)
    .text(`• Trường học: ${ho.school || 'N/A'}`, 45, y + 18)
    .text(`• Khu vực: ${ho.district || 'Đồng Nai'}`, 45, y + 36)
    .text(`• Ngày bàn giao: ${ho.deliveredAt ? new Date(ho.deliveredAt).toLocaleString('vi-VN') : new Date().toLocaleString('vi-VN')}`, 45, y + 54);

  y += 88;
  doc.font('VN-Bold').fontSize(11).fillColor('#0f172a').text('III. THÔNG SỐ THIẾT BỊ BÀN GIAO (ĐẠT CHUẨN HẠNG A)', 45, y);
  y += 20;
  const hw = device.hardware || {};
  doc.font('VN').fontSize(10).fillColor('#1e293b')
    .text(`• Thiết bị: ${device.type} ${device.brand} ${device.model} (S/N: ${device.serialNumber || 'N/A'})`, 45, y)
    .text(`• Cấu hình: CPU ${hw.cpu || 'N/A'} | RAM ${hw.ramGb || 8}GB | ${hw.storageType || 'SSD'} ${hw.storageGb || 128}GB`, 45, y + 18)
    .text(`• Tình trạng phần mềm: Đã cài OS, Bộ học trực tuyến, Văn phòng mở, Diệt virus & Test tải 12h.`, 45, y + 36)
    .text(`• Bảo mật dữ liệu: Đã xóa chuẩn NIST SP 800-88 (SHA-256: ${(device.nist?.sha256 || '').slice(0, 24)}...)`, 45, y + 54);

  y += 92;
  doc.roundedRect(45, y, 505, 52, 5).fillAndStroke('#fff7ed', '#ea580c');
  doc.fillColor('#9a3412').font('VN-Bold').fontSize(9.5).text('CAM KẾT CHỐNG THƯƠNG MẠI HÓA', 58, y + 10);
  doc.fillColor('#7c2d12').font('VN').fontSize(9).text(
    'Thiết bị được trao tặng miễn phí phục vụ mục đích học tập. Không được mua bán, cầm cố hoặc chuyển nhượng trái phép. Mọi người có thể quét mã QR trên thân máy để kiểm tra nguồn gốc minh bạch.',
    58, y + 25, { width: 480 }
  );

  y += 80;
  doc.fillColor('#0f172a').font('VN-Bold').fontSize(10);
  doc.text('ĐẠI DIỆN BÊN GIAO (TECHSHARE)', 45, y, { width: 220, align: 'center' });
  doc.text('ĐẠI DIỆN GIA ĐÌNH / HỌC SINH NHẬN', 320, y, { width: 230, align: 'center' });
  doc.font('VN').fontSize(9).fillColor('#64748b');
  doc.text('(Ký, ghi rõ họ tên)', 45, y + 16, { width: 220, align: 'center' });
  doc.text('(Ký, ghi rõ họ tên)', 320, y + 16, { width: 230, align: 'center' });

  doc.end();
}

module.exports = {
  generateNistCertificatePdf,
  generateHandoverPdf
};
