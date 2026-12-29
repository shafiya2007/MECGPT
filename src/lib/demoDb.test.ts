import { describe, expect, it } from "vitest";
import {
  calcAttendancePct,
  calcInclusiveDays,
  demoData,
  getAttendanceStatus,
  getVisibleFeeLedger,
  maskIdentifier,
} from "./demoDb";

describe("demoDb business rules & RLS helpers", () => {
  it("calculates Arun OS (CS502) attendance as 78.3% (verify.mjs check)", () => {
    const arunOs = demoData.attendance_records.find(
      (r) => r.reg_no === "DIT23CS001" && r.subject_code === "CS502",
    );
    expect(arunOs).toBeDefined();
    expect(calcAttendancePct(Number(arunOs!.attended), Number(arunOs!.conducted))).toBe(78.3);
  });

  it("classifies attendance status according to BR-01 & BR-02", () => {
    expect(getAttendanceStatus(78.3)).toBe("ok");
    expect(getAttendanceStatus(68.8)).toBe("condonation");
    expect(getAttendanceStatus(62.0)).toBe("critical");
  });

  it("reconciles Priya Dharshini S total due as Rs 141,000 and Sathish balance as Rs 69,500", () => {
    const priya = demoData.fee_ledger.find((f) => f.reg_no === "DIT23CS002");
    expect(priya?.total_due_inr).toBe("141000");

    const sathish = demoData.fee_ledger.find((f) => f.reg_no === "DIT23CS005");
    expect(sathish?.balance_inr).toBe("69500");
  });

  it("denies fee ledger visibility to faculty (FR-FAC-06)", () => {
    const res = getVisibleFeeLedger(
      {
        id: "fac",
        email: "karthik.raman@dit.example.edu",
        role: "faculty",
        full_name: "Prof. Karthik Raman",
        linked_id: "FAC002",
        dept_code: "CSE",
        is_demo: true,
      },
      demoData.fee_ledger,
      demoData.students,
    );
    expect(res).toHaveLength(0);
  });

  it("computes inclusive leave days accurately", () => {
    expect(calcInclusiveDays("2027-01-04", "2027-01-06")).toBe(3);
  });

  it("masks identifiers and emails for logs (NFR-PRV-04)", () => {
    expect(maskIdentifier("DIT23CS001")).toBe("DIT***01");
    expect(maskIdentifier("arun.kumar@student.dit.example.edu")).toBe(
      "ar***@student.dit.example.edu",
    );
  });
});
