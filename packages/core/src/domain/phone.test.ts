import { describe, expect, it } from "vitest";
import { phone } from "../form";
import { toAuthPhone } from "./phone";

describe("toAuthPhone", () => {
  it.each([
    ["0912345678", "84912345678"],
    ["0900000000", "84900000000"],
    ["02812345678", "842812345678"],
    ["0414578383", "61414578383"],
  ])("%s -> %s", (local, e164) => expect(toAuthPhone(local)).toBe(e164));

  it("takes whatever the phone schema stores", () => {
    expect(toAuthPhone(phone.parse("+61 414 578 383"))).toBe("61414578383");
    expect(toAuthPhone(phone.parse("+84 912 345 678"))).toBe("84912345678");
    expect(toAuthPhone(phone.parse("091.234.5678"))).toBe("84912345678");
  });
});
