import test, { describe, it } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

// Allow Node 24 native TypeScript loader to resolve extensionless relative .ts imports used by bundler tsconfig
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      !path.extname(specifier) &&
      context.parentURL
    ) {
      const parentPath = fileURLToPath(context.parentURL);
      const tsCandidate = path.resolve(path.dirname(parentPath), `${specifier}.ts`);
      if (existsSync(tsCandidate)) {
        return { url: pathToFileURL(tsCandidate).href, shortCircuit: true };
      }
    }
    return nextResolve(specifier, context);
  },
});

const { DEFAULT_THAI_HOLIDAYS, buildHolidayMap, getHolidayFiscalYear } = await import(
  "../lib/thai-holidays.ts"
);
const {
  getEffectiveLeaveDays,
  getWorkingDatesBetween,
  calculateLeavePeriodDetails,
  detectLeaveOverlap,
  countWorkingDaysInRange,
  resolveLeaveAttachmentUrl,
  isDeletableLeaveStatus,
  canUserDeleteInactiveLeave,
  DEFAULT_LEAVE_ORDER_OPERATOR,
} = await import("../lib/leave-utils.ts");

function makeMockLeave(overrides = {}) {
  return {
    id: "leave-1",
    requestNo: "LEAVE-2570-001",
    leaveType: "sick_leave",
    leaveDayPeriod: "full",
    writtenAt: "พมจ.สระบุรี",
    writtenDate: "2026-11-23",
    subject: "ขออนุญาตลาป่วย",
    toRecipient: "ผู้ว่าราชการจังหวัดสระบุรี",
    applicantUserId: "syno_เสกพล",
    applicantName: "นายเสกพล ดิษฐโชติ",
    applicantPosition: "นักพัฒนาสังคมชำนาญการ",
    applicantDivision: "ฝ่ายบริหารทั่วไป",
    reason: "มีไข้",
    startDate: "2026-11-25",
    endDate: "2026-11-26",
    totalWorkingDays: 2,
    cancelledDays: 0,
    cancelTargetLeaveId: null,
    cancelTargetRequestNo: null,
    cancelTargetLeaveType: null,
    cancelTargetStartDate: null,
    cancelTargetEndDate: null,
    cancelTargetDays: null,
    lastLeaveType: null,
    lastLeaveStartDate: null,
    lastLeaveEndDate: null,
    lastLeaveDays: null,
    contactInfo: "สระบุรี",
    contactPhone: "0812345678",
    vacationAccumulatedDays: 10,
    vacationAnnualDays: 10,
    actingPersonUserId: null,
    actingPersonName: "",
    actingPersonPosition: "",
    fiscalYear: 2570,
    prevSickDays: 0,
    prevPersonalDays: 0,
    prevMaternityDays: 0,
    prevVacationDays: 0,
    status: "approved",
    verifierUserId: null,
    verifierName: null,
    verifierPosition: null,
    verifierNote: null,
    verifiedAt: null,
    supervisorUserId: null,
    supervisorName: null,
    supervisorPosition: null,
    supervisorComment: null,
    supervisorReviewedAt: null,
    approverUserId: null,
    approverName: null,
    approverPosition: null,
    orderDecision: "approved",
    orderComment: null,
    orderedAt: null,
    applicantSignature: null,
    actingPersonSignature: null,
    verifierSignature: null,
    supervisorSignature: null,
    approverSignature: null,
    attachmentUrl: null,
    attachmentName: null,
    attachmentStorage: null,
    excludedHolidays: [],
    returnedByName: null,
    returnedNote: null,
    returnedAt: null,
    syncedToAttendance: true,
    syncedAt: null,
    syncNote: null,
    createdAt: "2026-11-23T08:00:00Z",
    updatedAt: "2026-11-23T08:00:00Z",
    ...overrides,
  };
}

describe("Leave System v2 Business Rules & Thai Holiday Calculations", () => {
  it("should exclude weekends and Thai public holidays during Songkran range", () => {
    // 2026-04-10 (Fri) .. 2026-04-17 (Fri):
    // 04-10 (Fri: work), 04-11..12 (Sat/Sun: 2 weekends), 04-13..15 (Mon-Wed: 3 Songkran holidays),
    // 04-16 (Thu: work), 04-17 (Fri: work) => 3 working days
    const res = calculateLeavePeriodDetails({
      startDate: "2026-04-10",
      endDate: "2026-04-17",
      leaveType: "vacation_leave",
      holidayMap: DEFAULT_THAI_HOLIDAYS,
    });

    assert.equal(res.isCalendarCount, false);
    assert.equal(res.allCalendarDays, 8);
    assert.equal(res.skippedWeekends, 2);
    assert.equal(res.skippedHolidays.length, 3);
    assert.deepEqual(res.workingDates, ["2026-04-10", "2026-04-16", "2026-04-17"]);
    assert.equal(res.totalWorkingDays, 3);
  });

  it("should respect custom DB holiday additions and inactive overrides in buildHolidayMap", () => {
    const customMap = buildHolidayMap([
      {
        holidayDate: "2026-11-25",
        name: "วันหยุดกรณีพิเศษทดสอบ",
        fiscalYear: getHolidayFiscalYear("2026-11-25"),
        isActive: true,
      },
      {
        holidayDate: "2026-04-06",
        name: "วันจักรี (ทดลองปิด)",
        fiscalYear: 2569,
        isActive: false,
      },
    ]);

    assert.equal(customMap["2026-11-25"], "วันหยุดกรณีพิเศษทดสอบ");
    assert.equal(customMap["2026-04-06"], undefined);

    const dates = getWorkingDatesBetween("2026-11-24", "2026-11-26", customMap);
    assert.deepEqual(dates, ["2026-11-24", "2026-11-26"]);
  });

  it("should calculate half-day leave as 0.5 on working days and 0 on holidays", () => {
    const morningWork = calculateLeavePeriodDetails({
      startDate: "2026-11-25",
      endDate: "2026-11-25",
      leaveType: "personal_leave",
      leaveDayPeriod: "morning",
    });
    assert.equal(morningWork.totalWorkingDays, 0.5);

    const holidayMorning = calculateLeavePeriodDetails({
      startDate: "2026-04-06", // วันจักรี 2026 (Monday)
      endDate: "2026-04-06",
      leaveType: "sick_leave",
      leaveDayPeriod: "morning",
    });
    assert.equal(holidayMorning.totalWorkingDays, 0);
    assert.equal(holidayMorning.skippedHolidays.length, 1);
  });

  it("should count maternity leave in continuous calendar days including weekends & holidays", () => {
    const maternity = calculateLeavePeriodDetails({
      startDate: "2026-04-10",
      endDate: "2026-04-17",
      leaveType: "maternity_leave",
    });

    assert.equal(maternity.isCalendarCount, true);
    assert.equal(maternity.allCalendarDays, 8);
    assert.equal(maternity.totalWorkingDays, 8);
  });

  it("should detect overlapping leaves accurately and allow morning + afternoon split on same day", () => {
    const existing = [
      makeMockLeave({
        id: "approved-full",
        startDate: "2026-11-25",
        endDate: "2026-11-26",
        leaveDayPeriod: "full",
        status: "approved",
      }),
      makeMockLeave({
        id: "approved-morning-only",
        startDate: "2026-12-01",
        endDate: "2026-12-01",
        leaveDayPeriod: "morning",
        totalWorkingDays: 0.5,
        status: "approved",
      }),
      makeMockLeave({
        id: "cancelled-leave",
        startDate: "2026-12-15",
        endDate: "2026-12-16",
        status: "cancelled",
      }),
      makeMockLeave({
        id: "cancel-form",
        leaveType: "cancel_leave",
        startDate: "2026-11-25",
        endDate: "2026-11-25",
        status: "pending_supervisor",
      }),
    ];

    // Full overlap against active leave -> blocked
    const fullOverlap = detectLeaveOverlap({
      candidateStart: "2026-11-26",
      candidateEnd: "2026-11-27",
      candidatePeriod: "full",
      existingRequests: existing,
    });
    assert.equal(fullOverlap.hasOverlap, true);
    assert.equal(fullOverlap.conflicts[0].id, "approved-full");

    // Same-day morning + afternoon -> allowed
    const splitAllowed = detectLeaveOverlap({
      candidateStart: "2026-12-01",
      candidateEnd: "2026-12-01",
      candidatePeriod: "afternoon",
      existingRequests: existing,
    });
    assert.equal(splitAllowed.hasOverlap, false);

    // Same-day morning + morning -> blocked
    const sameHalfBlocked = detectLeaveOverlap({
      candidateStart: "2026-12-01",
      candidateEnd: "2026-12-01",
      candidatePeriod: "morning",
      existingRequests: existing,
    });
    assert.equal(sameHalfBlocked.hasOverlap, true);

    // Cancelled leave -> allowed
    const againstCancelled = detectLeaveOverlap({
      candidateStart: "2026-12-15",
      candidateEnd: "2026-12-15",
      candidatePeriod: "full",
      existingRequests: existing,
    });
    assert.equal(againstCancelled.hasOverlap, false);
  });

  it("should subtract cancelled days and slice 6-month evaluation boundary accurately", () => {
    const partialCancelled = makeMockLeave({
      startDate: "2026-03-30", // Mon
      endDate: "2026-04-02", // Thu -> 4 working days across 31 Mar / 1 Apr boundary
      totalWorkingDays: 4,
      cancelledDays: 1,
    });

    assert.equal(getEffectiveLeaveDays(partialCancelled), 3);

    // Oct 1 .. Mar 31 half-year period covers 2026-03-30 and 2026-03-31 (2 days)
    const inH1 = countWorkingDaysInRange(partialCancelled, "2025-10-01", "2026-03-31");
    assert.equal(inH1, 2);

    // Apr 1 .. Sep 30 half-year period covers 2026-04-01 and 2026-04-02 (capped at effective=3 -> 2 days)
    const inH2 = countWorkingDaysInRange(partialCancelled, "2026-04-01", "2026-09-30");
    assert.equal(inH2, 2);
  });

  it("should resolve NAS file paths vs HTTP URLs in resolveLeaveAttachmentUrl", () => {
    assert.equal(
      resolveLeaveAttachmentUrl("/SmartMSO/leave/cert.pdf"),
      "/api/nas/download?path=%2FSmartMSO%2Fleave%2Fcert.pdf&mode=open"
    );
    assert.equal(
      resolveLeaveAttachmentUrl("https://cdn.example.com/cert.pdf"),
      "https://cdn.example.com/cert.pdf"
    );
    assert.equal(resolveLeaveAttachmentUrl("  "), null);
  });
});

describe("Vacation Leave Word DOCX Template Alignment", async () => {
  const JSZip = (await import("jszip")).default;
  const { buildLeaveDocumentXml, buildLeaveDocxUint8Array } = await import(
    "../lib/leave-docx-export.ts"
  );

  const templateSampleLeave = makeMockLeave({
    id: "vac-sample-1",
    requestNo: "LEAVE-2570-009",
    leaveType: "vacation_leave",
    leaveDayPeriod: "full",
    writtenAt: "สำนักงานพัฒนาสังคมและความมั่นคงของมนุษย์จังหวัดกำแพงเพชร",
    writtenDate: "2026-11-23",
    subject: "ขอลาพักผ่อน",
    toRecipient: "พัฒนาสังคมและความมั่นคงของมนุษย์จังหวัดกำแพงเพชร",
    applicantUserId: "syno_ธนวัฒน์",
    applicantName: "นายธนวัฒน์ แกมขุนทด",
    applicantPosition: "นักพัฒนาสังคม",
    applicantDivision: "กลุ่มนโยบายและวิชาการ",
    startDate: "2026-11-30",
    endDate: "2026-12-01",
    totalWorkingDays: 2,
    contactInfo: "100/1 ม.13 ต.คลองลานพัฒนา อ.คลองลาน จ.กำแพงเพชร",
    contactPhone: "0888968819",
    vacationAccumulatedDays: 5,
    vacationAnnualDays: 10,
    prevVacationDays: 0,
    actingPersonName: "นางสาวขวัญนภา ศิริสมบัติ",
    verifierName: "นายยุทธนา เจนจบ",
    verifierPosition: "เจ้าพนักงานธุรการปฏิบัติงาน",
    verifiedAt: "2026-11-23T09:00:00Z",
    supervisorName: "นายวรวุฒิ พึ่งพัก",
    supervisorPosition: "นักพัฒนาสังคมชำนาญการพิเศษ",
    supervisorComment: null,
    supervisorReviewedAt: null,
    approverName: "นางสาวมะลิวัน สิทธิโยธี",
    approverPosition: "พัฒนาสังคมและความมั่นคงของมนุษย์จังหวัดกำแพงเพชร",
    orderDecision: null,
    orderedAt: null,
  });

  it("should match uploaded ใบลาพักผ่อน typography, indents, table grid, and bold labels", () => {
    const xml = buildLeaveDocumentXml(templateSampleLeave);

    // Title size 36, body size 32
    assert.match(xml, /<w:sz w:val="36"\/>.*?ใบลาพักผ่อน/s);
    assert.match(xml, /<w:sz w:val="32"\/>/);

    // WrittenAt shortened & indents matching user's template
    assert.ok(xml.includes("สนง.พมจ.กำแพงเพชร"));
    assert.ok(xml.includes('w:left="5540" w:firstLine="220"'));
    assert.ok(xml.includes('w:left="5100" w:firstLine="660"'));

    // Key bold labels present
    for (const boldLabel of [
      "เขียนที่",
      "ข้าพเจ้า",
      "ตำแหน่ง",
      "กลุ่ม/ฝ่าย",
      "สังกัด",
      "มีวันลาพักผ่อนสะสม",
      "ขอลาพักผ่อนตั้งแต่วันที่",
      "มีกำหนด",
      "ในระหว่างลาจะติดต่อข้าพเจ้าได้ที่",
      "(ลงชื่อ)",
      "ผู้ตรวจสอบ",
      "ผู้มอบ",
      "ผู้ปฏิบัติหน้าที่แทน",
      "ความเห็นผู้บังคับบัญชา",
      "คำสั่ง   ",
    ]) {
      assert.ok(
        xml.includes(`<w:b/><w:bCs/><w:color w:val="000000"/></w:rPr><w:t`) ||
          xml.includes(boldLabel),
        `Expected XML to contain ${boldLabel}`
      );
      const escapedLabel = boldLabel.trim();
      const boldPattern = new RegExp(
        `<w:b\\/><w:bCs\\/>(?:(?!<\\/w:rPr>).)*<\\/w:rPr><w:t[^>]*>[^<]*${escapedLabel.replace(
          /[.*+?^${}()|[\]\\]/g,
          "\\$&"
        )}`
      );
      assert.match(xml, boldPattern, `Expected "${boldLabel}" run to be bolded`);
    }

    // Explicit line breaks (<w:br/>) before มีกำหนด and inside approver long position
    assert.match(xml, /<w:br\/>.*?มีกำหนด/s);
    assert.match(xml, /พัฒนาสังคมและความมั่นคงของมนุษย์.*?<w:br\/>.*?จังหวัดกำแพงเพชร/s);

    // Outer table (9582 -> 4712 / 363 / 4507) and stats table (4485 -> 1495 x 3)
    assert.ok(xml.includes('<w:tblW w:w="9582" w:type="dxa"/>'));
    assert.ok(
      xml.includes(
        '<w:tblGrid><w:gridCol w:w="4712"/><w:gridCol w:w="363"/><w:gridCol w:w="4507"/></w:tblGrid>'
      )
    );
    assert.ok(xml.includes('<w:tblW w:w="4485" w:type="dxa"/>'));
    assert.ok(
      xml.includes(
        '<w:tblGrid><w:gridCol w:w="1495"/><w:gridCol w:w="1495"/><w:gridCol w:w="1495"/></w:tblGrid>'
      )
    );

    // Closing salutation matching sick/personal leave form
    assert.ok(xml.includes("ขอแสดงความนับถือ"));

    // Strict A4 single-page dimensions (210mm x 297mm = 11906 x 16838 dxa) without inflated docGrid
    assert.ok(xml.includes('<w:pgSz w:w="11906" w:h="16838"/>'));
    assert.ok(!xml.includes("docGrid"));

    // General leave (sick/personal/maternity) also uses strict A4 single-page layout
    const generalXml = buildLeaveDocumentXml(
      makeMockLeave({
        leaveType: "sick_leave",
        subject: "ขออนุญาตลาป่วย",
        reason: "มีไข้สูง",
      })
    );
    assert.ok(generalXml.includes('<w:pgSz w:w="11906" w:h="16838"/>'));
    assert.ok(generalXml.includes("ขอแสดงความนับถือ"));
    assert.ok(!generalXml.includes("docGrid"));

    // Fix duplicate นาย/นาง/นางสาว before นางสาวขวัญนภา ศิริสมบัติ
    assert.ok(!xml.includes("นาย/นาง/นางสาว นางสาวขวัญนภา"));
    assert.ok(xml.includes("นางสาวขวัญนภา ศิริสมบัติ ปฏิบัติหน้าที่แทน"));

    // Verifier signature line must NOT contain typed นายยุทธนา เจนจบ even when verifiedAt is set
    const verifierLineMatch = xml.match(
      /<w:t[^>]*>\(ลงชื่อ\)<\/w:t>.*?<w:t[^>]*>ผู้ตรวจสอบ<\/w:t>/s
    );
    assert.ok(verifierLineMatch, "Expected verifier signature line paragraph");
    assert.ok(!verifierLineMatch[0].includes("นายยุทธนา เจนจบ"));
  });

  it("should generate a valid .docx ZIP archive containing document.xml and 16pt styles.xml", async () => {
    const bytes = await buildLeaveDocxUint8Array(templateSampleLeave);
    assert.ok(bytes instanceof Uint8Array);
    assert.ok(bytes.byteLength > 500);

    const zip = await JSZip.loadAsync(bytes);
    const docXml = await zip.file("word/document.xml")?.async("string");
    const stylesXml = await zip.file("word/styles.xml")?.async("string");

    assert.ok(docXml && docXml.includes("ใบลาพักผ่อน"));
    assert.ok(docXml && docXml.includes("นายธนวัฒน์ แกมขุนทด"));
    assert.ok(stylesXml && stylesXml.includes('<w:sz w:val="32"/>'));
    assert.ok(stylesXml && stylesXml.includes('<w:lang w:val="th-TH"'));
  });

  it("should enforce sole legal approver (นางสาวมะลิวัน) and proxy operator (นายยุทธนา)", async () => {
    const {
      SOLE_LEAVE_APPROVER,
      DEFAULT_LEAVE_ORDER_OPERATOR,
      LEAVE_STATUS_META,
    } = await import("../lib/leave-utils.ts");

    assert.equal(
      LEAVE_STATUS_META.pending_supervisor.label,
      "รอหัวหน้ากลุ่ม/ฝ่ายลงความเห็น"
    );
    assert.equal(
      LEAVE_STATUS_META.pending_approver.label,
      "รอเสนอแฟ้ม พมจ. / ปรับสถานะ"
    );

    assert.deepEqual(SOLE_LEAVE_APPROVER, {
      userId: "syno_มะลิวัน",
      name: "นางสาวมะลิวัน สิทธิโยธี",
      position: "พัฒนาสังคมและความมั่นคงของมนุษย์จังหวัดกำแพงเพชร",
    });
    assert.deepEqual(DEFAULT_LEAVE_ORDER_OPERATOR, {
      userId: "syno_ยุทธนา",
      name: "นายยุทธนา เจนจบ",
      position: "เจ้าพนักงานธุรการปฏิบัติงาน",
    });

    const proxyRecordedLeave = makeMockLeave({
      ...templateSampleLeave,
      status: "approved",
      orderDecision: "approved",
      orderedAt: "2026-11-23T10:00:00Z",
      approverUserId: SOLE_LEAVE_APPROVER.userId,
      approverName: SOLE_LEAVE_APPROVER.name,
      approverPosition: SOLE_LEAVE_APPROVER.position,
      approverSignature: null,
      syncNote: `ซิงก์ลงรายงานลงเวลาแล้ว 2 วันทำการ (บันทึกคำสั่งในระบบแทนโดย ${DEFAULT_LEAVE_ORDER_OPERATOR.name})`,
    });

    const xml = buildLeaveDocumentXml(proxyRecordedLeave);
    assert.ok(xml.includes(SOLE_LEAVE_APPROVER.name));
    assert.ok(!xml.includes("บันทึกคำสั่งในระบบแทนโดย"));
  });
});

describe("Individual Leave Control Register (ทะเบียนคุมวันลารายบุคคล)", async () => {
  const JSZip = (await import("jszip")).default;
  const { buildLeaveRegisterData, buildLeaveRegisterXlsxUint8Array } = await import(
    "../lib/leave-register.ts"
  );

  it("should compute chronological counts, running totals, and remaining vacation balance accurately", () => {
    const member = {
      userId: "syno_ธนวัฒน์",
      name: "นายธนวัฒน์ แกมขุนทด",
      position: "นักพัฒนาสังคม",
      division: "กลุ่มนโยบายและวิชาการ",
    };

    const balance = {
      userId: "syno_ธนวัฒน์",
      fiscalYear: 2570,
      sickDaysCarried: 1,
      personalDaysCarried: 0,
      maternityDaysCarried: 0,
      vacationAccumulatedDays: 5,
      vacationAnnualDays: 10,
      vacationDaysCarried: 0,
    };

    const requests = [
      // Deliberately out of chronological order to verify sorting
      makeMockLeave({
        id: "r-vac-1",
        requestNo: "LV-2570-003",
        applicantUserId: "syno_ธนวัฒน์",
        leaveType: "vacation_leave",
        startDate: "2026-11-30",
        endDate: "2026-12-01",
        totalWorkingDays: 2,
        status: "approved",
      }),
      makeMockLeave({
        id: "r-sick-1",
        requestNo: "LV-2570-001",
        applicantUserId: "syno_ธนวัฒน์",
        leaveType: "sick_leave",
        leaveDayPeriod: "morning",
        startDate: "2026-10-15",
        endDate: "2026-10-15",
        totalWorkingDays: 0.5,
        status: "approved",
      }),
      makeMockLeave({
        id: "r-per-1",
        requestNo: "LV-2570-002",
        applicantUserId: "syno_ธนวัฒน์",
        leaveType: "personal_leave",
        startDate: "2026-11-05",
        endDate: "2026-11-06",
        totalWorkingDays: 2,
        cancelledDays: 1,
        status: "approved",
      }),
      // Pending leave must be excluded from official register
      makeMockLeave({
        id: "r-pending",
        requestNo: "LV-2570-004",
        applicantUserId: "syno_ธนวัฒน์",
        leaveType: "vacation_leave",
        startDate: "2026-12-15",
        endDate: "2026-12-16",
        totalWorkingDays: 2,
        status: "pending_approver",
      }),
    ];

    const reg = buildLeaveRegisterData({
      member,
      fiscalYear: 2570,
      requests,
      balance,
    });

    assert.equal(reg.openingNote, "สะสม 5 ประจำปี 10");
    assert.equal(reg.vacationEntitledDays, 15);
    assert.equal(reg.rows.length, 3);

    // Row 1: sick leave 0.5 day + carried 1 = total 1.5
    assert.equal(reg.rows[0].sickCount, 1);
    assert.equal(reg.rows[0].sickDays, 0.5);
    assert.equal(reg.rows[0].sickTotal, 1.5);
    assert.ok(reg.rows[0].note.includes("ครึ่งเช้า"));

    // Row 2: personal leave 2 - 1 cancelled = 1 day
    assert.equal(reg.rows[1].personalCount, 1);
    assert.equal(reg.rows[1].personalDays, 1);
    assert.equal(reg.rows[1].personalTotal, 1);
    assert.ok(reg.rows[1].note.includes("ยกเลิกบางส่วน -1 วัน"));

    // Row 3: vacation leave 2 days -> remaining 15 - 2 = 13
    assert.equal(reg.rows[2].vacationCount, 1);
    assert.equal(reg.rows[2].vacationDays, 2);
    assert.equal(reg.rows[2].vacationTotal, 2);
    assert.equal(reg.rows[2].vacationRemaining, 13);

    assert.equal(reg.summary.sickTotal, 1.5);
    assert.equal(reg.summary.personalTotal, 1);
    assert.equal(reg.summary.vacationTotal, 2);
    assert.equal(reg.summary.vacationRemaining, 13);
  });

  it("should export a valid Excel (.xlsx) workbook matching the 12-column A1:L merged register template", async () => {
    const reg = buildLeaveRegisterData({
      member: {
        userId: "syno_ธนวัฒน์",
        name: "นายธนวัฒน์ แกมขุนทด",
        position: "นักพัฒนาสังคม",
      },
      fiscalYear: 2570,
      requests: [
        makeMockLeave({
          id: "r-vac-xlsx",
          requestNo: "LV-2570-009",
          applicantUserId: "syno_ธนวัฒน์",
          leaveType: "vacation_leave",
          startDate: "2026-11-30",
          endDate: "2026-12-01",
          totalWorkingDays: 2,
          status: "approved",
        }),
      ],
      balance: {
        userId: "syno_ธนวัฒน์",
        fiscalYear: 2570,
        sickDaysCarried: 0,
        personalDaysCarried: 0,
        maternityDaysCarried: 0,
        vacationAccumulatedDays: 5,
        vacationAnnualDays: 10,
        vacationDaysCarried: 0,
      },
    });

    const bytes = await buildLeaveRegisterXlsxUint8Array(reg);
    assert.ok(bytes instanceof Uint8Array);
    assert.ok(bytes.byteLength > 500);

    const zip = await JSZip.loadAsync(bytes);
    const sheetXml = await zip.file("xl/worksheets/sheet1.xml")?.async("string");
    assert.ok(sheetXml);
    assert.ok(
      sheetXml.includes("สถิติวันลาของข้าราชการ/พนักงานราชการ/พนักงานกองทุน")
    );
    assert.ok(sheetXml.includes("นายธนวัฒน์ แกมขุนทด"));
    assert.ok(sheetXml.includes("สะสม 5 ประจำปี 10"));
    assert.ok(sheetXml.includes('<mergeCell ref="B5:D5"/>'));
    assert.ok(sheetXml.includes('<mergeCell ref="H5:K5"/>'));
    assert.ok(sheetXml.includes('<mergeCell ref="L5:L6"/>'));
  });
});

describe("Last Leave History Calculation & Validation (ประวัติการลาครั้งสุดท้าย)", async () => {
  const { normalizeAndValidateLastLeave, findLatestApprovedGeneralLeave } =
    await import("../lib/leave-utils.ts");

  it("should return all nulls when last leave fields are blank (never storing 0.0)", () => {
    const res = normalizeAndValidateLastLeave({
      lastLeaveType: "",
      lastLeaveStartDate: "",
      lastLeaveEndDate: "",
      lastLeaveDays: "0",
    });
    assert.equal(res.error, null);
    assert.equal(res.lastLeaveType, null);
    assert.equal(res.lastLeaveStartDate, null);
    assert.equal(res.lastLeaveEndDate, null);
    assert.equal(res.lastLeaveDays, null);
  });

  it("should auto-calculate 1 working day for 2026-10-30..2026-10-30, allow 0.5, and reject 2 days", () => {
    const autoCalc = normalizeAndValidateLastLeave({
      lastLeaveType: "sick_leave",
      lastLeaveStartDate: "2026-10-30",
      lastLeaveEndDate: "2026-10-30",
      lastLeaveDays: "",
    });
    assert.equal(autoCalc.error, null);
    assert.equal(autoCalc.lastLeaveDays, 1);
    assert.equal(autoCalc.calculatedDays, 1);

    const halfDay = normalizeAndValidateLastLeave({
      lastLeaveType: "sick_leave",
      lastLeaveStartDate: "2026-10-30",
      lastLeaveEndDate: "2026-10-30",
      lastLeaveDays: "0.5",
    });
    assert.equal(halfDay.error, null);
    assert.equal(halfDay.lastLeaveDays, 0.5);

    const overDays = normalizeAndValidateLastLeave({
      lastLeaveType: "sick_leave",
      lastLeaveStartDate: "2026-10-30",
      lastLeaveEndDate: "2026-10-30",
      lastLeaveDays: "2",
    });
    assert.ok(overDays.error && overDays.error.includes("มากกว่าจำนวนวันทำการจริง"));
  });

  it("should exclude weekends/holidays for sick/personal last leave and count calendar days for maternity", () => {
    // Songkran range 2026-04-10..2026-04-17: 3 working days for sick/personal, 8 calendar days for maternity
    const personal = normalizeAndValidateLastLeave({
      lastLeaveType: "personal_leave",
      lastLeaveStartDate: "2026-04-10",
      lastLeaveEndDate: "2026-04-17",
      lastLeaveDays: "",
    });
    assert.equal(personal.error, null);
    assert.equal(personal.lastLeaveDays, 3);

    const maternity = normalizeAndValidateLastLeave({
      lastLeaveType: "maternity_leave",
      lastLeaveStartDate: "2026-04-10",
      lastLeaveEndDate: "2026-04-17",
      lastLeaveDays: "",
    });
    assert.equal(maternity.error, null);
    assert.equal(maternity.lastLeaveDays, 8);
  });

  it("should reject endDate < startDate, incomplete date pair, and holiday-only ranges", () => {
    const reversed = normalizeAndValidateLastLeave({
      lastLeaveType: "sick_leave",
      lastLeaveStartDate: "2026-11-10",
      lastLeaveEndDate: "2026-11-05",
      lastLeaveDays: "1",
    });
    assert.ok(reversed.error);

    const incomplete = normalizeAndValidateLastLeave({
      lastLeaveType: "sick_leave",
      lastLeaveStartDate: "2026-11-10",
      lastLeaveEndDate: "",
      lastLeaveDays: "1",
    });
    assert.ok(incomplete.error);

    const holidayOnly = normalizeAndValidateLastLeave({
      lastLeaveType: "sick_leave",
      lastLeaveStartDate: "2026-04-13",
      lastLeaveEndDate: "2026-04-15",
      lastLeaveDays: "",
    });
    assert.ok(holidayOnly.error);
  });

  it("should pick the latest approved general leave by calendar endDate/startDate rather than createdAt", () => {
    const olderLeaveCreatedLater = makeMockLeave({
      id: "older-date-newer-created",
      leaveType: "sick_leave",
      startDate: "2026-10-10",
      endDate: "2026-10-10",
      totalWorkingDays: 1,
      status: "approved",
      createdAt: "2026-11-20T09:00:00Z",
    });
    const newerLeaveCreatedEarlier = makeMockLeave({
      id: "newer-date-older-created",
      leaveType: "personal_leave",
      startDate: "2026-11-15",
      endDate: "2026-11-16",
      totalWorkingDays: 2,
      status: "approved",
      createdAt: "2026-11-01T09:00:00Z",
    });

    const latest = findLatestApprovedGeneralLeave([
      olderLeaveCreatedLater,
      newerLeaveCreatedEarlier,
    ]);
    assert.equal(latest?.id, "newer-date-older-created");
  });

  it("should allow deleting ONLY rejected or cancelled leave requests", () => {
    assert.equal(isDeletableLeaveStatus("rejected"), true);
    assert.equal(isDeletableLeaveStatus("cancelled"), true);

    assert.equal(isDeletableLeaveStatus("approved"), false);
    assert.equal(isDeletableLeaveStatus("pending_verifier"), false);
    assert.equal(isDeletableLeaveStatus("pending_supervisor"), false);
    assert.equal(isDeletableLeaveStatus("pending_approver"), false);
    assert.equal(isDeletableLeaveStatus("returned"), false);
    assert.equal(isDeletableLeaveStatus(null), false);
  });

  it("should restrict inactive leave deletion to Yutthana, Admin, or users granted canApprove role", () => {
    // นายยุทธนา เจนจบ (default operator) -> อนุญาต
    assert.equal(
      canUserDeleteInactiveLeave({
        userId: DEFAULT_LEAVE_ORDER_OPERATOR.userId,
        userRole: "staff",
        canApproveRole: false,
      }),
      true
    );

    // Admin -> อนุญาต
    assert.equal(
      canUserDeleteInactiveLeave({
        userId: "syno_admin",
        userRole: "admin",
        canApproveRole: false,
      }),
      true
    );

    // บุคลากรอื่นที่ได้รับสิทธิ์ canApprove จาก Admin -> อนุญาต
    assert.equal(
      canUserDeleteInactiveLeave({
        userId: "syno_สมชาย",
        userRole: "staff",
        canApproveRole: true,
      }),
      true
    );

    // บุคลากรทั่วไป / manager ที่ไม่ได้รับสิทธิ์ -> ไม่อนุญาต
    assert.equal(
      canUserDeleteInactiveLeave({
        userId: "syno_สมหญิง",
        userRole: "staff",
        canApproveRole: false,
      }),
      false
    );
    assert.equal(
      canUserDeleteInactiveLeave({
        userId: "syno_หัวหน้าฝ่าย",
        userRole: "manager",
        canApproveRole: false,
      }),
      false
    );
  });
});

describe("Leave Digital Signature Sizing & Aspect-Ratio Preservation", () => {
  it("should parse PNG IHDR dimensions and scale without distortion in fitSignatureBox", async () => {
    const {
      readPngDimensions,
      fitSignatureBox,
      findInkBoundingBox,
      stripNearWhiteBackground,
      LEAVE_SIGNATURE_BOXES,
    } = await import("../lib/leave-signature-utils.ts");

    // Construct minimal valid PNG header (24 bytes) with width=400, height=200 (2:1)
    const header = new Uint8Array(24);
    header.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
    const view = new DataView(header.buffer);
    view.setUint32(16, 400, false);
    view.setUint32(20, 200, false);

    assert.deepEqual(readPngDimensions(header), { width: 400, height: 200 });
    assert.equal(readPngDimensions(new Uint8Array([1, 2, 3])), null);

    // 2:1 image inside standard Word box (1,224,000 × 360,000 EMU) -> height-bound: 720,000 × 360,000
    const docxFit = fitSignatureBox(
      400,
      200,
      LEAVE_SIGNATURE_BOXES.docxStandardEmu.width,
      LEAVE_SIGNATURE_BOXES.docxStandardEmu.height
    );
    assert.deepEqual(docxFit, { width: 720000, height: 360000 });

    // Wide 6:1 image -> width-bound: 1,224,000 × 204,000
    const wideFit = fitSignatureBox(
      600,
      100,
      LEAVE_SIGNATURE_BOXES.docxStandardEmu.width,
      LEAVE_SIGNATURE_BOXES.docxStandardEmu.height
    );
    assert.deepEqual(wideFit, { width: 1224000, height: 204000 });

    // Strip white paper background while preserving blue ink & locate tight ink bbox
    // 3x2 RGBA buffer: white pixels except (1,1) dark blue ink
    const rgba = new Uint8ClampedArray(3 * 2 * 4);
    for (let i = 0; i < rgba.length; i += 4) {
      rgba[i] = 250;
      rgba[i + 1] = 250;
      rgba[i + 2] = 250;
      rgba[i + 3] = 255;
    }
    const inkIdx = (1 * 3 + 1) * 4;
    rgba[inkIdx] = 30;
    rgba[inkIdx + 1] = 58;
    rgba[inkIdx + 2] = 138;
    rgba[inkIdx + 3] = 255;

    stripNearWhiteBackground(rgba);
    assert.equal(rgba[3], 0); // white background made transparent
    assert.equal(rgba[inkIdx + 3], 255); // blue ink kept opaque
    assert.deepEqual(findInkBoundingBox(rgba, 3, 2), {
      minX: 1,
      minY: 1,
      maxX: 1,
      maxY: 1,
    });
  });

  it("should embed aspect-ratio-preserved PNG signature dimensions in Word .docx export", async () => {
    const JSZip = (await import("jszip")).default;
    const { buildLeaveDocxUint8Array } = await import("../lib/leave-docx-export.ts");
    const { LEAVE_SIGNATURE_BOXES } = await import("../lib/leave-signature-utils.ts");

    // 2:1 PNG header encoded as base64 data URL (width=400, height=200)
    const pngBytes = new Uint8Array(32);
    pngBytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
    const dv = new DataView(pngBytes.buffer);
    dv.setUint32(16, 400, false);
    dv.setUint32(20, 200, false);
    const dataUrl = `data:image/png;base64,${Buffer.from(pngBytes).toString("base64")}`;

    const docxBytes = await buildLeaveDocxUint8Array(
      makeMockLeave({
        leaveType: "vacation_leave",
        applicantSignature: dataUrl,
        verifierSignature: dataUrl,
      })
    );

    const zip = await JSZip.loadAsync(docxBytes);
    const docXml = await zip.file("word/document.xml").async("string");

    // Strict 1-page A4 size preserved
    assert.match(docXml, /w:pgSz w:w="11906" w:h="16838"/);

    // Applicant standard slot: 2:1 inside 1224000×360000 -> 720000×360000
    assert.match(docXml, /wp:extent cx="720000" cy="360000"/);

    // Verifier / acting compact slot in vacation form: 2:1 inside 1044000×306000 -> 612000×306000
    const compactExpectedW = Math.round(
      (400 / 200) * LEAVE_SIGNATURE_BOXES.docxCompactEmu.height
    );
    assert.match(
      docXml,
      new RegExp(
        `wp:extent cx="${compactExpectedW}" cy="${LEAVE_SIGNATURE_BOXES.docxCompactEmu.height}"`
      )
    );
  });
});

describe("Half-Year 23-Day Rule (เกณฑ์ 23 วัน กิจ+ป่วย)", async () => {
  const {
    getFiscalYearHalfYearRanges,
    getHalfYearRange,
    resolveHalfYearCarriedDays,
    calculateHalfYearSickPersonalStats,
    evaluateCandidateHalfYearImpact,
  } = await import("../lib/leave-utils.ts");

  it("should map Thai fiscal year to H1 (Oct-Mar) and H2 (Apr-Sep) consistently", () => {
    const fy2570 = getFiscalYearHalfYearRanges(2570);
    assert.equal(fy2570.h1.startDate, "2026-10-01");
    assert.equal(fy2570.h1.endDate, "2027-03-31");
    assert.equal(fy2570.h2.startDate, "2027-04-01");
    assert.equal(fy2570.h2.endDate, "2027-09-30");

    assert.equal(getHalfYearRange("2026-12-08").round, 1);
    assert.equal(getHalfYearRange("2027-02-15").round, 1);
    assert.equal(getHalfYearRange("2027-05-01").round, 2);
  });

  it("should include carried days (both split H1/H2 and legacy fallback), pending leaves, and cross-year boundary leaves", () => {
    // Legacy balance (no split columns): defaults carried days to H1
    const legacyCarried = resolveHalfYearCarriedDays({
      userId: "u1",
      fiscalYear: 2570,
      sickDaysCarried: 5,
      personalDaysCarried: 2,
      maternityDaysCarried: 0,
      vacationAccumulatedDays: 0,
      vacationAnnualDays: 10,
      vacationDaysCarried: 0,
    });
    assert.deepEqual(legacyCarried, {
      sickH1: 5,
      sickH2: 0,
      personalH1: 2,
      personalH2: 0,
    });

    // Explicit H1/H2 balance
    const splitBalance = {
      userId: "u1",
      fiscalYear: 2570,
      sickDaysCarried: 7,
      sickDaysCarriedH1: 4,
      sickDaysCarriedH2: 3,
      personalDaysCarried: 2,
      personalDaysCarriedH1: 1,
      personalDaysCarriedH2: 1,
      maternityDaysCarried: 0,
      vacationAccumulatedDays: 0,
      vacationAnnualDays: 10,
      vacationDaysCarried: 0,
    };

    const requests = [
      // Cross fiscal year: 2026-09-29 (Tue) .. 2026-10-02 (Fri) => 2 days in FY 2570 H1 (Oct 1, Oct 2)
      makeMockLeave({
        id: "cross-fy",
        applicantUserId: "u1",
        fiscalYear: 2569,
        leaveType: "sick_leave",
        startDate: "2026-09-29",
        endDate: "2026-10-02",
        totalWorkingDays: 4,
        status: "approved",
      }),
      // Cross half-year boundary: 2027-03-30 (Tue) .. 2027-04-02 (Fri) => 2 in H1, 2 in H2; then 2027-04-02 cancelled!
      makeMockLeave({
        id: "cross-hy",
        applicantUserId: "u1",
        fiscalYear: 2570,
        leaveType: "personal_leave",
        startDate: "2027-03-30",
        endDate: "2027-04-02",
        totalWorkingDays: 4,
        cancelledDays: 1,
        status: "approved",
      }),
      makeMockLeave({
        id: "cross-hy-cancel",
        applicantUserId: "u1",
        fiscalYear: 2570,
        leaveType: "cancel_leave",
        cancelTargetLeaveId: "cross-hy",
        startDate: "2027-04-02",
        endDate: "2027-04-02",
        totalWorkingDays: 1,
        status: "approved",
      }),
      // Pending personal leave in H1: 3 days
      makeMockLeave({
        id: "pending-h1",
        applicantUserId: "u1",
        fiscalYear: 2570,
        leaveType: "personal_leave",
        startDate: "2026-11-10",
        endDate: "2026-11-12",
        totalWorkingDays: 3,
        status: "pending_supervisor",
      }),
      // Vacation leave must NOT be counted in 23-day rule
      makeMockLeave({
        id: "vac-h1",
        applicantUserId: "u1",
        fiscalYear: 2570,
        leaveType: "vacation_leave",
        startDate: "2026-11-16",
        endDate: "2026-11-20",
        totalWorkingDays: 5,
        status: "approved",
      }),
    ];

    const stats = calculateHalfYearSickPersonalStats({
      userId: "u1",
      fiscalYear: 2570,
      requests,
      balance: splitBalance,
    });

    // H1: carried(4+1=5) + cross-fy(2) + cross-hy(2) = 9 approved; pending = 3 => withPending = 12
    assert.equal(stats.h1.approvedSick, 2);
    assert.equal(stats.h1.approvedPersonal, 2);
    assert.equal(stats.h1.approvedTotal, 9);
    assert.equal(stats.h1.pendingTotal, 3);
    assert.equal(stats.h1.withPendingTotal, 12);

    // H2: carried(3+1=4) + cross-hy(2 - 1 cancelled on Apr 2 = 1) = 5 approved
    assert.equal(stats.h2.approvedPersonal, 1);
    assert.equal(stats.h2.approvedTotal, 5);
  });

  it("should evaluate candidate leave split across H1/H2 boundary without false positives and flag pending overages", () => {
    const fyStats = calculateHalfYearSickPersonalStats({
      userId: "u2",
      fiscalYear: 2570,
      requests: [
        makeMockLeave({
          id: "h1-20",
          applicantUserId: "u2",
          fiscalYear: 2570,
          leaveType: "sick_leave",
          startDate: "2026-11-02",
          endDate: "2026-11-27",
          totalWorkingDays: 20,
          status: "approved",
        }),
        makeMockLeave({
          id: "h1-pend-2",
          applicantUserId: "u2",
          fiscalYear: 2570,
          leaveType: "personal_leave",
          startDate: "2026-12-01",
          endDate: "2026-12-02",
          totalWorkingDays: 2,
          status: "pending_verifier",
        }),
      ],
      balance: null,
    });

    // Candidate crosses Mar 30 .. Apr 2, 2027 (2 days in H1, 2 days in H2)
    const impacts = evaluateCandidateHalfYearImpact({
      stats: fyStats,
      startDate: "2027-03-30",
      endDate: "2027-04-02",
      leaveType: "personal_leave",
    });

    assert.equal(impacts.length, 2);
    // H1: 20 approved + 2 candidate = 22 (NOT > 23), but 20+2(pending)+2(candidate) = 24 (> 23!)
    assert.equal(impacts[0].round.round, 1);
    assert.equal(impacts[0].candidateDays, 2);
    assert.equal(impacts[0].projectedApproved, 22);
    assert.equal(impacts[0].exceedsApproved, false);
    assert.equal(impacts[0].projectedWithPending, 24);
    assert.equal(impacts[0].exceedsWithPending, true);

    // H2: 0 + 2 = 2
    assert.equal(impacts[1].round.round, 2);
    assert.equal(impacts[1].candidateDays, 2);
    assert.equal(impacts[1].projectedApproved, 2);
    assert.equal(impacts[1].exceedsApproved, false);
  });
});
