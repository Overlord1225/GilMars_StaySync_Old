import { describe, expect, it } from "vitest";
import { splitAmenities } from "./amenities";

describe("splitAmenities", () => {
  it("keeps commas inside parentheses", () => {
    expect(splitAmenities("Wi-Fi, TV (YouTube, Netflix), Kettle,")).toEqual([
      "Wi-Fi",
      "TV (YouTube, Netflix)",
      "Kettle",
    ]);
  });
});
