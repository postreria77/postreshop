import { describe, it, expect } from "vitest";
import { getRoscaTimeWindow, checkRoscaAvailability } from "../src/lib/specialOrderConditions";
const r=[{categoria:"roscas"}] as any;
describe("roscas",()=>{
 it("ventanas",()=>{
  expect(getRoscaTimeWindow("2027-01-03","43")).toEqual({startHour:13,endHour:20});
  expect(getRoscaTimeWindow("2027-01-04","50")).toEqual({startHour:14,endHour:20});
  expect(getRoscaTimeWindow("2027-01-05","43")).toEqual({startHour:15,endHour:20});
  expect(getRoscaTimeWindow("2027-01-05","109")).toEqual({startHour:14,endHour:20});
  expect(getRoscaTimeWindow("2027-01-06","520")).toEqual({startHour:14,endHour:20});
  expect(getRoscaTimeWindow("2027-01-06","44")).toEqual({startHour:13,endHour:20});
  expect(getRoscaTimeWindow("2027-01-02","44")).toBeNull();
  expect(getRoscaTimeWindow("2027-01-07","44")).toBeNull();
 });
 it("server",()=>{
  expect(checkRoscaAvailability(r,"2027-01-03","13:00:00","43").available).toBe(true);
  expect(checkRoscaAvailability(r,"2027-01-03","12:59:00","43").available).toBe(false);
  expect(checkRoscaAvailability(r,"2027-01-04","13:30:00","50").available).toBe(false);
  expect(checkRoscaAvailability(r,"2027-01-04","14:00:00","50").available).toBe(true);
  expect(checkRoscaAvailability(r,"2027-01-05","14:00:00","44").available).toBe(false);
  expect(checkRoscaAvailability(r,"2027-01-06","20:00:00","44").available).toBe(true);
  expect(checkRoscaAvailability(r,"2027-01-06","20:30:00","44").available).toBe(false);
  expect(checkRoscaAvailability(r,"2027-01-02","15:00:00","44").available).toBe(false);
  expect(checkRoscaAvailability([{categoria:"pasteles"}] as any,"2027-01-02","15:00:00","44").available).toBe(true);
 });
});
