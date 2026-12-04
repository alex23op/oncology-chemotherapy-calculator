import { describe, expect, it } from "vitest";
import { bmi, bmiWarning } from "../patient";

describe("IMC și avertismentul M8", () => {
  it("calculează IMC", () => {
    expect(bmi(80, 178)).toBe(25.2);
    expect(bmi(100, 170)).toBe(34.6);
    expect(bmi(220, 70, "lbs", "inches")).toBe(31.6);
    expect(bmi(0, 170)).toBe(0);
    expect(bmi(80, 0)).toBe(0);
    expect(bmi(NaN, 170)).toBe(0);
  });
  it("avertizează doar peste 30", () => {
    expect(bmiWarning(80, 178)).toBeNull();
    expect(bmiWarning(86.7, 170)).toBeNull(); // IMC 30,0: nu e peste 30
    expect(bmiWarning(86.73, 170)).toBe("IMC 30,0 kg/m² (peste 30). Dozele se calculează cu greutatea reală."); // 30,01
    expect(bmiWarning(87, 170)).toBe("IMC 30,1 kg/m² (peste 30). Dozele se calculează cu greutatea reală.");
    expect(bmiWarning(100, 170)).toBe("IMC 34,6 kg/m² (peste 30). Dozele se calculează cu greutatea reală.");
  });
});
